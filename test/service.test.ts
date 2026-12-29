import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type AiLevel,
  type DecisionInput,
  decisionInput,
  type FeatureInput,
  featureInput,
  projectInput,
  respondInput,
} from "../src/shared/model";
import { courtOf } from "../src/shared/rules";
import { Dashboard, NotAllowed } from "../src/server/service";

const you = new Dashboard(env.DB, "you");
const claude = new Dashboard(env.DB, "claude");

const project = (aiLevel: AiLevel) =>
  you.createProject(projectInput.parse({ name: "Demo", aiLevel }));
const add = (as: Dashboard, projectId: number, input: Partial<FeatureInput> = {}) =>
  as.createFeature(projectId, featureInput.parse({ title: "Thing", ...input }));
const decide = (input: Partial<DecisionInput> = {}) =>
  decisionInput.parse({ title: "Use SQLite", decidedOn: "2026-01-02", ...input });
const answer = async (id: number, value: "approve" | "send_back", note?: string) => {
  const { updatedAt: seen } = await you.feature(id);
  return you.respond(id, respondInput.parse({ answer: value, note, seen }));
};
const history = async (id: number) =>
  (await you.feature(id)).history.map((e) => `${e.actor} ${e.text}`).toReversed();

let projectId: number;

describe("on Autopilot", () => {
  beforeEach(async () => {
    projectId = (await project("autopilot")).id;
  });

  it("lets Claude take a feature from idea to done and records each step", async () => {
    const f = await add(claude, projectId, { checklist: ["One"] });
    expect(f.suggested).toBe(false);
    await claude.updateFeature(f.id, { noDecisions: true, state: "building" });
    await claude.updateChecklistItem(f.checklist[0]!.id, { done: true });
    const done = await claude.updateFeature(f.id, {
      state: "done",
      prUrl: "https://example.com/1",
    });
    expect(done).toMatchObject({ state: "done", checklistDone: 1, checklistTotal: 1 });
    expect(done.doneAt).not.toBeNull();
    expect(await history(f.id)).toEqual([
      "claude added this as Idea",
      "claude noted there are no significant decisions",
      "claude moved this from Idea to Building",
      'claude checked off "One"',
      "claude linked the pull request",
      "claude moved this from Building to Done",
    ]);
  });

  it("makes Claude account for decisions before leaving planning", async () => {
    const f = await add(claude, projectId, { state: "planning" });
    await expect(claude.updateFeature(f.id, { state: "ready" })).rejects.toThrow(/decisions/);
    expect((await you.feature(f.id)).state).toBe("planning");
    await claude.recordDecision(projectId, decide(), f.id);
    expect((await claude.updateFeature(f.id, { state: "ready" })).state).toBe("ready");
  });

  it("does not let a new ticket skip that step", async () => {
    await expect(add(claude, projectId, { state: "done" })).rejects.toThrow(NotAllowed);
  });

  it("lets Claude ask a question, and your answer hands it back", async () => {
    const f = await add(claude, projectId);
    expect(courtOf(await claude.ask(f.id, "question", "Blue or green?"))).toBe("you");
    await expect(answer(f.id, "approve")).rejects.toThrow(/note/);
    const answered = await answer(f.id, "approve", "Green");
    expect(courtOf(answered)).toBe("claude");
    expect(answered.notes[0]).toMatchObject({ author: "you", body: "Green" });
  });
});

describe.each(["learn", "review"] as const)("at the %s level", (level) => {
  beforeEach(async () => {
    projectId = (await project(level)).id;
  });

  it("goes back and forth between you and Claude", async () => {
    const suggestion = await add(claude, projectId);
    expect(suggestion.suggested).toBe(true);
    await expect(claude.updateFeature(suggestion.id, { state: "planning" })).rejects.toThrow(
      NotAllowed,
    );

    const { id } = await answer(suggestion.id, "approve");
    expect((await you.feature(id)).state).toBe("planning");
    await expect(claude.updateFeature(id, { state: "building" })).rejects.toThrow(/approves/);
    await expect(claude.ask(id, "approval", "Here is the plan")).rejects.toThrow(/decisions/);
    await claude.updateFeature(id, { noDecisions: true });
    await claude.ask(id, "approval", "Here is the plan");

    await expect(answer(id, "send_back")).rejects.toThrow(/note/);
    expect(courtOf(await answer(id, "send_back", "Too big"))).toBe("claude");
    await claude.ask(id, "approval", "Smaller plan");
    expect((await answer(id, "approve")).state).toBe("ready");

    await claude.updateFeature(id, { state: "checking" });
    await expect(claude.updateFeature(id, { state: "done" })).rejects.toThrow(NotAllowed);
    expect((await answer(id, "send_back", "Broken")).state).toBe("building");
    await claude.updateFeature(id, { state: "checking" });
    expect((await answer(id, "approve")).state).toBe("done");
  });

  it("archives a dismissed suggestion", async () => {
    const f = await add(claude, projectId);
    expect((await answer(f.id, "send_back")).archivedAt).not.toBeNull();
    expect((await you.project(projectId)).features).toEqual([]);
  });
});

describe("at the Mine level", () => {
  it("lets Claude suggest and write notes, but not change your tickets", async () => {
    projectId = (await project("mine")).id;
    const f = await add(you, projectId);
    await expect(claude.updateFeature(f.id, { title: "Mine now" })).rejects.toThrow(NotAllowed);
    await expect(claude.addChecklistItem(f.id, "Extra")).rejects.toThrow(NotAllowed);
    await expect(claude.updateProject(projectId, { goal: "New" })).rejects.toThrow(NotAllowed);
    await you.recordDecision(projectId, decide());
    await expect(claude.linkDecision(f.id, 1)).rejects.toThrow(NotAllowed);
    await expect(claude.recordDecision(projectId, decide({ supersedes: 1 }), f.id)).rejects.toThrow(
      NotAllowed,
    );
    expect((await claude.addNote(f.id, "An idea")).notes).toHaveLength(1);
    const s = await add(claude, projectId, { title: "Suggestion" });
    expect(await answer(s.id, "approve")).toMatchObject({ suggested: false, state: "idea" });
  });
});

describe("answers", () => {
  it("can't come from Claude", async () => {
    projectId = (await project("review")).id;
    const f = await add(claude, projectId);
    const input = respondInput.parse({ answer: "approve", seen: f.updatedAt });
    await expect(claude.respond(f.id, input)).rejects.toThrow(/Only the user/);
  });

  it("only count for the version you saw", async () => {
    projectId = (await project("review")).id;
    const f = await add(you, projectId, { state: "checking" });
    const { updatedAt: seen } = await claude.ask(f.id, "question", "Blue or green?");
    const input = respondInput.parse({ answer: "approve", note: "Green", seen });
    expect((await you.respond(f.id, input)).ask).toBeNull();
    // Sending it twice must not also approve the work.
    await expect(you.respond(f.id, input)).rejects.toThrow(/changed/);
    expect((await you.feature(f.id)).state).toBe("checking");
  });
});

it("leaves restoring archived features to you", async () => {
  const f = await add(claude, (await project("autopilot")).id);
  await claude.updateFeature(f.id, { archived: true });
  await expect(claude.updateFeature(f.id, { archived: false })).rejects.toThrow(NotAllowed);
  expect((await you.updateFeature(f.id, { archived: false })).archivedAt).toBeNull();
});

describe("AI levels", () => {
  it("can only be raised by you", async () => {
    projectId = (await project("review")).id;
    const f = await add(you, projectId);
    await expect(claude.updateFeature(f.id, { aiLevel: "autopilot" })).rejects.toThrow(/AI level/);
    await expect(claude.updateProject(projectId, { aiLevel: "autopilot" })).rejects.toThrow(
      /AI level/,
    );
    await expect(add(claude, projectId, { aiLevel: "autopilot" })).rejects.toThrow(/AI level/);
    await expect(
      claude.createProject(projectInput.parse({ name: "Sneaky", aiLevel: "autopilot" })),
    ).rejects.toThrow(/Autopilot/);
    expect((await you.updateFeature(f.id, { aiLevel: "autopilot" })).aiLevel).toBe("autopilot");
  });
});

describe("decisions", () => {
  beforeEach(async () => {
    projectId = (await project("autopilot")).id;
  });

  it("are numbered per project, link to features, and supersede each other", async () => {
    const f = await add(you, projectId);
    await you.recordDecision(projectId, decide(), f.id);
    await you.recordDecision(projectId, decide({ title: "Use Postgres", supersedes: 1 }));
    await you.linkDecision(f.id, 2);
    const [second, first] = (await you.project(projectId)).decisions;
    expect(first).toMatchObject({ number: 1, status: "superseded", supersededById: second!.id });
    expect(second!.features).toEqual([{ id: f.id, number: 1, title: "Thing" }]);
    await expect(you.recordDecision(projectId, decide({ supersedes: 1 }))).rejects.toThrow(
      /already/,
    );
  });

  it("cannot be linked across projects", async () => {
    const other = await add(you, (await project("review")).id);
    await expect(you.recordDecision(projectId, decide(), other.id)).rejects.toThrow(/different/);
    expect((await you.project(projectId)).decisions).toEqual([]);
  });
});

it("numbers features within each project", async () => {
  const [a, b] = [await project("review"), await project("review")];
  await add(you, a.id);
  expect((await add(you, a.id)).number).toBe(2);
  expect((await add(you, b.id)).number).toBe(1);
});

it("does not record a change when nothing changed", async () => {
  const f = await add(you, (await project("review")).id);
  await you.updateFeature(f.id, { title: "Thing", priority: "medium" });
  expect(await history(f.id)).toEqual(["you added this as Idea"]);
});

it("won't save Claude's change over one you made at the same moment", async () => {
  const f = await add(you, (await project("review")).id, { state: "checking" });
  // Claude reads the feature, then you approve it before Claude's change is saved.
  const read = claude["summary"].bind(claude);
  claude["summary"] = async (id) => {
    const before = await read(id);
    await you.respond(id, { answer: "approve", note: "", seen: before.updatedAt });
    return before;
  };
  try {
    await expect(claude.updateFeature(f.id, { state: "building" }, "Back to it")).rejects.toThrow(
      /same moment/,
    );
  } finally {
    claude["summary"] = read;
  }
  const after = await you.feature(f.id);
  expect(after.state).toBe("done");
  expect(after.notes).toEqual([]);
});

it("moves the latest change number on for every kind of change", async () => {
  const { id } = await project("review");
  const f = await add(you, id, { checklist: ["One"] });
  const item = f.checklist[0]!.id;
  const second = await add(you, id);
  const changes: [string, () => Promise<unknown>][] = [
    ["create a project", () => project("review")],
    ["edit a project", () => you.updateProject(id, { goal: "New" })],
    ["create a feature", () => add(you, id)],
    ["edit a feature", () => you.updateFeature(f.id, { size: "large" })],
    ["set a branch", () => you.updateFeature(f.id, { branch: "feat/1" })],
    ["archive a feature", () => you.updateFeature(second.id, { archived: true })],
    ["answer", () => answer(f.id, "approve")],
    ["add a note", () => you.addNote(f.id, "Hello")],
    ["add a checklist item", () => you.addChecklistItem(f.id, "Two")],
    ["check an item", () => you.updateChecklistItem(item, { done: true })],
    ["remove an item", () => you.removeChecklistItem(item)],
    ["record a decision", () => you.recordDecision(id, decide())],
    ["link a decision", () => you.linkDecision(f.id, 1)],
    ["ask", () => claude.ask(f.id, "question", "Blue?")],
  ];
  for (const [name, change] of changes) {
    const before = await you.latestChange();
    await change();
    expect(await you.latestChange(), name).toBeGreaterThan(before);
  }
});

it("reads one row to find the latest change", async () => {
  const { id } = await project("review");
  for (let i = 0; i < 5; i++) await add(you, id);
  const query = "select id from events order by id desc limit 1";
  expect((await env.DB.prepare(query).run()).meta.rows_read).toBe(1);
});
