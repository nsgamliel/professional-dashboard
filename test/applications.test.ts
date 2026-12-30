import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  applicationName,
  companyKey,
  groupApplications,
  linkKey,
} from "../src/shared/applications";
import {
  type ApplicationInput,
  applicationInput,
  type ApplicationSummary,
  CLOSED_STATES,
} from "../src/shared/model";
import { Dashboard, NotAllowed, NotFound } from "../src/server/service";

const you = new Dashboard(env.DB, "you");
const claude = new Dashboard(env.DB, "claude");
const add = (input: ApplicationInput = {}, as = you) =>
  as.createApplication(applicationInput.parse({ company: "Acme", role: "Engineer", ...input }));
const names = (list: ApplicationSummary[]) => list.map(applicationName);
const history = async (id: number) =>
  (await you.application(id)).history.map((e) => e.text).toReversed();

beforeEach(async () => {
  await env.DB.batch(
    [
      "delete from application_notes",
      "delete from events where application_id is not null",
      "delete from applications",
      "delete from job_searches",
    ].map((sql) => env.DB.prepare(sql)),
  );
});

it("goes from new lead to closed and back, recording each step", async () => {
  const { id, state, needsMe } = await add();
  expect({ state, needsMe }).toEqual({ state: "lead", needsMe: false });
  await you.updateApplication(id, { state: "applied", salary: "$1 to $2" });
  await you.updateApplication(id, { state: "in_progress" });
  await you.updateApplication(id, { needsMe: false });
  await you.updateApplication(id, { state: "rejected" });
  await you.updateApplication(id, { state: "in_progress", salary: "" });
  expect(await history(id)).toEqual([
    "added this as New lead",
    'set the salary to "$1 to $2"',
    "moved this from New lead to Applied",
    "moved this from Applied to In progress",
    "marked this as not needing you",
    "moved this from In progress to Rejected",
    "cleared the salary",
    "moved this from Rejected to In progress",
  ]);
});

it("needs you from the start of being in progress, and never in another state", async () => {
  const { id } = await add({ state: "applied" });
  await expect(you.updateApplication(id, { needsMe: true })).rejects.toThrow(/in progress/);
  expect((await you.updateApplication(id, { state: "in_progress" })).needsMe).toBe(true);
  for (const state of CLOSED_STATES) {
    await you.updateApplication(id, { state: "in_progress" });
    expect((await you.updateApplication(id, { state })).needsMe).toBe(false);
  }
  expect((await add({ state: "in_progress" })).needsMe).toBe(true);
});

it("puts what needs you apart, and keeps finished applications out of the way", async () => {
  await add({ company: "Lead" });
  await add({ company: "Applied", state: "applied" });
  await add({ company: "Yours", state: "in_progress" });
  const theirs = await add({ company: "Theirs", state: "in_progress" });
  await you.updateApplication(theirs.id, { needsMe: false });
  await add({ company: "Closed", state: "withdrew" });
  const archived = await add({ company: "Archived" });
  await you.updateApplication(archived.id, { archived: true });

  const groups = groupApplications(await you.openApplications());
  expect(Object.values(groups).map(names)).toEqual([
    ["Engineer at Yours"],
    ["Engineer at Theirs"],
    ["Engineer at Applied"],
    ["Engineer at Lead"],
  ]);
  expect(names(await you.finishedApplications())).toEqual([
    "Engineer at Archived",
    "Engineer at Closed",
  ]);
  await you.updateApplication(archived.id, { archived: false });
  expect(await you.openApplications()).toHaveLength(5);
});

it("lists the newest note, and moves what changed last to the top", async () => {
  const { id } = await add({ company: "First" });
  await add({ company: "Second" });
  await you.addApplicationNote(id, "Older");
  await you.addApplicationNote(id, "Newer");
  expect(await you.openApplications()).toMatchObject([
    { company: "First", latestNote: "Newer" },
    { company: "Second", latestNote: null, latestNoteAt: null },
  ]);
  expect((await you.application(id)).notes.map((n) => n.body)).toEqual(["Newer", "Older"]);
});

describe("the same job", () => {
  const url = "https://jobs.example.com/acme/1";

  it("can't be added twice, even once it's closed or archived", async () => {
    const { id } = await add({ url, state: "not_interested" });
    await expect(add({ url: `${url}/?utm_source=mail` })).rejects.toThrow(
      "You already have an application with that link: Engineer at Acme.",
    );
    await you.updateApplication(id, { archived: true });
    await expect(add({ url })).rejects.toThrow(/archived/);
    const other = await add({ company: "Other" });
    await expect(you.updateApplication(other.id, { url })).rejects.toThrow(NotAllowed);
    expect(await history(other.id)).toEqual(["added this as New lead"]);
    // Taking the link off the first one frees it.
    await you.updateApplication(id, { url: "" });
    expect((await you.updateApplication(other.id, { url })).url).toBe(url);
  });

  it("isn't guessed at without a link", async () => {
    await add();
    await add();
    expect(await you.openApplications()).toHaveLength(2);
  });

  it.each([
    ["https://www.example.com/jobs/1/", "http://EXAMPLE.com/jobs/1#apply"],
    ["https://example.com/j?id=1&b=2", "https://example.com/j?b=2&utm_medium=x&id=1&gh_src=y"],
    [
      "https://www.linkedin.com/jobs/view/12/?refId=a&trackingId=b",
      "https://linkedin.com/jobs/view/12",
    ],
  ])("is recognized from %s and %s", (a, b) => expect(linkKey(a)).toBe(linkKey(b)));

  it.each([
    ["https://example.com/j?id=1", "https://example.com/j?id=2"],
    ["https://example.com/#/jobs/1", "https://example.com/#/jobs/2"],
    ["https://example.com/careers#backend", "https://example.com/careers#designer"],
    ["https://example.com/Jobs/a", "https://example.com/Jobs/A"],
  ])("isn't confused by %s and %s", (a, b) => expect(linkKey(a)).not.toBe(linkKey(b)));
});

it("needs something to go by", async () => {
  await expect(add({ company: " ", role: "" })).rejects.toThrow(/company, a role or a link/);
  const { id } = await add({ role: "" });
  await expect(you.updateApplication(id, { company: "" })).rejects.toThrow(NotAllowed);
  await expect(you.application(99_999)).rejects.toThrow(NotFound);
});

it("doesn't record a change when nothing changed", async () => {
  const { id } = await add();
  await you.updateApplication(id, { company: "Acme", state: "lead", archived: false });
  expect(await history(id)).toEqual(["added this as New lead"]);
});

it("moves the latest change number on for every kind of change", async () => {
  const { id } = await add();
  const changes = [
    () => add(),
    () => you.updateApplication(id, { location: "Remote" }),
    () => you.updateApplication(id, { url: "https://example.com/new" }),
    () => you.updateApplication(id, { state: "in_progress" }),
    () => you.updateApplication(id, { needsMe: false }),
    () => you.updateApplication(id, { archived: true }),
    () => you.addApplicationNote(id, "Hello"),
  ];
  for (const change of changes) {
    const before = await you.latestChange();
    await change();
    expect(await you.latestChange(), String(change)).toBeGreaterThan(before);
  }
});

it("is only yours to change, and stays out of project activity", async () => {
  const { id } = await add();
  await expect(claude.updateApplication(id, { state: "applied" })).rejects.toThrow(NotAllowed);
  await expect(claude.addApplicationNote(id, "Hi")).rejects.toThrow(NotAllowed);
  expect((await you.activity()).some((e) => e.applicationId)).toBe(false);
});

describe("leads from Claude", () => {
  const url = "https://jobs.example.com/acme/9";

  it("join the active search, with a note", async () => {
    const search = await you.startJobSearch("Spring");
    const { id } = await claude.createApplication(applicationInput.parse({ url }), "Close to home");
    const lead = await you.application(id);
    expect(lead).toMatchObject({ state: "lead", needsMe: false, searchId: search.id });
    expect(lead.notes).toMatchObject([{ author: "claude", body: "Close to home" }]);
    expect(lead.history).toMatchObject([{ actor: "claude", text: "added this as New lead" }]);
  });

  it.each([
    ["Acme Robotics", "ACME, Inc."],
    ["ACME, Inc.", "Acme Robotics"],
    ["Acme Inc.", "Acme LLC"],
    ["Acme Robotics Inc", "Acme Robotics GmbH"],
    ["Café Acme", "Cafe Acme Co."],
  ])("can be checked against a job at %s, asked as %s", async (company, asked) => {
    const { id } = await add({ company, state: "rejected" });
    await add({ company: "Zenith" });
    await add({ company: "", role: "Unknown company" });
    expect((await claude.seenJobs([asked, "", "Inc."], [])).map((a) => a.id)).toEqual([id]);
  });

  it("keep a name that is only an ending", () => expect(companyKey("Co")).toBe("co"));

  it("are refused without an active search or a link, in another state, or a second time", async () => {
    await expect(add({ url }, claude)).rejects.toThrow(/No job search is active/);
    const search = await you.startJobSearch("Spring");
    await expect(add({}, claude)).rejects.toThrow(/needs a link/);
    await expect(add({ url, state: "applied" }, claude)).rejects.toThrow(/only adds new leads/);
    const { id } = await add({ url }, claude);
    await you.updateApplication(id, { state: "not_interested", archived: true });
    const again = claude.createApplication(applicationInput.parse({ url }), "Look again");
    await expect(again).rejects.toThrow(/already have/);
    expect((await you.application(id)).notes).toEqual([]);
    await you.updateJobSearch(search.id, { active: false });
    await expect(add({ url: `${url}0` }, claude)).rejects.toThrow(/No job search is active/);
    expect(await you.openApplications()).toEqual([]);
  });
});
