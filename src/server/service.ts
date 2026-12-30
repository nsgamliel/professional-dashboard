/**
 * Everything that reads or changes the data. The interface and Claude both go through here,
 * so the AI-level rules and the history apply to both.
 */
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  max,
  ne,
  not,
  or,
  type SQL,
  sql,
  getTableColumns,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";
import type { z } from "zod";
import { applicationName, linkKey } from "../shared/applications";
import {
  type ActivityEvent,
  type Actor,
  type Application,
  type ApplicationDetail,
  type applicationInput,
  type ApplicationPatch,
  type ApplicationSummary,
  type AskKind,
  type decisionInput,
  type Feature,
  type featureInput,
  type FeatureDetail,
  type FeaturePatch,
  type FeatureSummary,
  type HitList,
  type JobSearch,
  type JobSearchPatch,
  type JobSearchSummary,
  LABELS,
  type ListItem,
  type listItemInput,
  type ListItemPatch,
  type ListOrderInput,
  OPEN_STATES,
  type Project,
  type ProjectDetail,
  type projectInput,
  type ProjectPatch,
  type respondInput,
  type State,
} from "../shared/model";
import {
  courtOf,
  finishesYourPart,
  levelOf,
  passesPlanning,
  whyClaudeCannotAdd,
  whyClaudeCannotEdit,
  whyClaudeCannotMove,
  yourMove,
} from "../shared/rules";
import * as t from "./schema";

export class NotFound extends Error {}
export class NotAllowed extends Error {}

const now = () => new Date().toISOString();
/** Always moves forward, so two quick changes never look like the same version. */
const later = (before: string) =>
  new Date(Math.max(Date.now(), Date.parse(before) + 1)).toISOString();
const quote = (s: string) => `"${s}"`;

const summaryColumns = {
  feature: t.features,
  projectName: t.projects.name,
  projectAiLevel: t.projects.aiLevel,
  projectStatus: t.projects.status,
  checklistDone: sql<number>`(select count(*) from ${t.checklistItems} where ${t.checklistItems.featureId} = ${t.features.id} and ${t.checklistItems.done} = 1)`,
  checklistTotal: sql<number>`(select count(*) from ${t.checklistItems} where ${t.checklistItems.featureId} = ${t.features.id})`,
  decisionCount: sql<number>`(select count(*) from ${t.featureDecisions} where ${t.featureDecisions.featureId} = ${t.features.id})`,
};

export class Dashboard {
  private db: DrizzleD1Database;

  constructor(
    d1: D1Database,
    private actor: Actor,
  ) {
    this.db = drizzle(d1);
  }

  // Reading

  /**
   * The number of the newest history entry. Every change adds one, so if this hasn't moved,
   * nothing has. It reads a single row, however long the history gets.
   */
  async latestChange(): Promise<number> {
    const [row] = await this.db
      .select({ id: t.events.id })
      .from(t.events)
      .orderBy(desc(t.events.id))
      .limit(1);
    return row?.id ?? 0;
  }

  async projects(): Promise<Project[]> {
    return this.db.select().from(t.projects).orderBy(asc(t.projects.name));
  }

  async features(where?: SQL): Promise<FeatureSummary[]> {
    const rows = await this.db
      .select(summaryColumns)
      .from(t.features)
      .innerJoin(t.projects, eq(t.features.projectId, t.projects.id))
      .where(where ?? isNull(t.features.archivedAt))
      .orderBy(asc(t.features.projectId), asc(t.features.number));
    return rows.map(({ feature, ...rest }) => ({ ...feature, ...rest }));
  }

  async project(id: number): Promise<ProjectDetail> {
    const project = await this.projectRow(id);
    const [features, decisions, links] = await Promise.all([
      this.features(eq(t.features.projectId, id)),
      this.db
        .select()
        .from(t.decisions)
        .where(eq(t.decisions.projectId, id))
        .orderBy(desc(t.decisions.number)),
      this.db
        .select({
          decisionId: t.featureDecisions.decisionId,
          id: t.features.id,
          number: t.features.number,
          title: t.features.title,
        })
        .from(t.featureDecisions)
        .innerJoin(t.features, eq(t.featureDecisions.featureId, t.features.id))
        .where(eq(t.features.projectId, id))
        .orderBy(asc(t.features.number)),
    ]);
    return {
      ...project,
      features: features.filter((f) => !f.archivedAt),
      archived: features.filter((f) => f.archivedAt),
      decisions: decisions.map((d) => ({
        ...d,
        features: links
          .filter((l) => l.decisionId === d.id)
          .map(({ decisionId: _, ...feature }) => feature),
      })),
    };
  }

  async feature(id: number): Promise<FeatureDetail> {
    const summary = await this.summary(id);
    const [checklist, notes, history, decisions] = await Promise.all([
      this.db
        .select()
        .from(t.checklistItems)
        .where(eq(t.checklistItems.featureId, id))
        .orderBy(asc(t.checklistItems.id)),
      this.db.select().from(t.notes).where(eq(t.notes.featureId, id)).orderBy(desc(t.notes.id)),
      this.db.select().from(t.events).where(eq(t.events.featureId, id)).orderBy(desc(t.events.id)),
      this.db
        .select({ decision: t.decisions })
        .from(t.featureDecisions)
        .innerJoin(t.decisions, eq(t.featureDecisions.decisionId, t.decisions.id))
        .where(eq(t.featureDecisions.featureId, id))
        .orderBy(asc(t.decisions.number)),
    ]);
    return { ...summary, checklist, notes, history, decisions: decisions.map((d) => d.decision) };
  }

  async activity(options: { projectId?: number; limit?: number } = {}): Promise<ActivityEvent[]> {
    const rows = await this.db
      .select({
        event: t.events,
        projectName: t.projects.name,
        featureNumber: t.features.number,
        featureTitle: t.features.title,
      })
      .from(t.events)
      .innerJoin(t.projects, eq(t.events.projectId, t.projects.id))
      .leftJoin(t.features, eq(t.events.featureId, t.features.id))
      .where(options.projectId ? eq(t.events.projectId, options.projectId) : undefined)
      .orderBy(desc(t.events.id))
      .limit(options.limit ?? 100);
    return rows.map(({ event, ...rest }) => ({ ...event, ...rest }));
  }

  // Projects

  async createProject(input: z.output<typeof projectInput>): Promise<Project> {
    if (this.actor === "claude" && input.aiLevel === "autopilot") {
      throw new NotAllowed("Only the user can put a project on Autopilot.");
    }
    const at = now();
    const [project] = await this.db
      .insert(t.projects)
      .values({ ...input, createdAt: at, updatedAt: at })
      .returning();
    await this.event(
      project!.id,
      null,
      `created the project at the ${LABELS[input.aiLevel]} level`,
    );
    return project!;
  }

  async updateProject(id: number, patch: ProjectPatch): Promise<Project> {
    const before = await this.projectRow(id);
    if (this.actor === "claude") {
      if (patch.aiLevel !== undefined && patch.aiLevel !== before.aiLevel) {
        throw new NotAllowed("Only the user can change an AI level.");
      }
      if (before.aiLevel === "mine") {
        throw new NotAllowed("This project is at the Mine level, so only the user edits it.");
      }
    }
    const changes: string[] = [];
    if (changed(patch.name, before.name))
      changes.push(`renamed the project to ${quote(patch.name)}`);
    if (changed(patch.goal, before.goal)) changes.push("changed the goal");
    if (changed(patch.repoUrl, before.repoUrl)) changes.push("changed the repo link");
    if (changed(patch.status, before.status))
      changes.push(fromTo("status", before.status, patch.status));
    if (changed(patch.aiLevel, before.aiLevel)) {
      changes.push(fromTo("AI level", before.aiLevel, patch.aiLevel));
    }
    if (changes.length > 0) {
      await this.batch([
        this.db
          .update(t.projects)
          .set({ ...patch, updatedAt: now() })
          .where(eq(t.projects.id, id)),
        ...changes.map((text) => this.event(id, null, text)),
      ]);
    }
    return this.projectRow(id);
  }

  // Features

  async createFeature(
    projectId: number,
    { checklist, ...input }: z.output<typeof featureInput>,
  ): Promise<FeatureDetail> {
    const project = await this.projectRow(projectId);
    const claude = this.actor === "claude";
    if (claude && input.aiLevel !== null) {
      throw new NotAllowed("Only the user can set an AI level.");
    }
    // Outside Autopilot, a ticket from Claude is a suggestion until the user accepts it.
    const suggested = claude && project.aiLevel !== "autopilot";
    if (suggested && input.state !== "idea") {
      throw new NotAllowed("In this project a new ticket from Claude starts as an idea to accept.");
    }
    if (claude && passesPlanning("idea", input.state)) {
      throw new NotAllowed("Create the ticket first, then record its decisions before moving it.");
    }
    const at = now();
    const [row] = await this.db
      .insert(t.features)
      .values({
        ...input,
        projectId,
        number: nextNumber(t.features, projectId),
        suggested,
        createdBy: this.actor,
        createdAt: at,
        updatedAt: at,
        doneAt: input.state === "done" ? at : null,
      })
      .returning({ id: t.features.id });
    const id = row!.id;
    await this.batch([
      this.event(
        projectId,
        id,
        suggested ? "suggested this" : `added this as ${LABELS[input.state]}`,
      ),
      ...checklist.map((text) => this.db.insert(t.checklistItems).values({ featureId: id, text })),
    ]);
    return this.feature(id);
  }

  /** Changes a feature. A note, if there is one, is saved together with the change. */
  async updateFeature(id: number, { state, archived, ...fields }: FeaturePatch, note?: string) {
    const before = await this.summary(id);
    const editing = Object.keys(fields).length > 0;
    if (this.actor === "claude") {
      if (fields.aiLevel !== undefined && fields.aiLevel !== before.aiLevel) {
        throw new NotAllowed("Only the user can change an AI level.");
      }
      const reason = editing ? whyClaudeCannotEdit(before) : null;
      if (reason) throw new NotAllowed(reason);
      if (archived === false && before.archivedAt) {
        throw new NotAllowed("Only the user can restore an archived feature.");
      }
      if (archived !== undefined && (levelOf(before) !== "autopilot" || before.suggested)) {
        throw new NotAllowed("Claude can only archive features on Autopilot.");
      }
    }

    const set: Partial<Feature> = { ...fields };
    const changes: string[] = [];
    if (changed(fields.title, before.title)) changes.push(`renamed this to ${quote(fields.title)}`);
    if (changed(fields.description, before.description)) changes.push("changed the description");
    if (changed(fields.doneWhen, before.doneWhen)) changes.push(`changed what "done" means`);
    if (changed(fields.priority, before.priority)) {
      changes.push(fromTo("priority", before.priority, fields.priority));
    }
    if (changed(fields.size, before.size)) changes.push(fromTo("size", before.size, fields.size));
    if (changed(fields.branch, before.branch))
      changes.push(`set the branch to ${quote(fields.branch)}`);
    if (changed(fields.prUrl, before.prUrl)) {
      changes.push(fields.prUrl ? "linked the pull request" : "removed the pull request link");
    }
    if (changed(fields.noDecisions, before.noDecisions)) {
      changes.push(
        fields.noDecisions
          ? "noted there are no significant decisions"
          : "expects decisions to be recorded",
      );
    }
    if (changed(fields.aiLevel, before.aiLevel)) {
      changes.push(
        `changed the AI level from ${levelName(before.aiLevel)} to ${levelName(fields.aiLevel)}`,
      );
    }
    if (archived !== undefined && archived !== !!before.archivedAt) {
      set.archivedAt = archived ? now() : null;
      if (archived) Object.assign(set, CLEAR_ASK);
      changes.push(archived ? "archived this" : "restored this");
    }
    if (changed(state, before.state)) {
      Object.assign(set, this.move(before, state, fields.noDecisions ?? before.noDecisions));
      changes.push(movedTo(before.state, state));
    }
    if (note && changes.length === 0) changes.push("added a note");
    await this.save(before, set, changes, note ? [this.noteRow(id, note)] : []);
    return this.feature(id);
  }

  /** Works out what changes when a feature moves, after checking that the move is allowed. */
  private move(before: FeatureSummary, to: State, noDecisions: boolean): Partial<Feature> {
    if (this.actor === "claude") {
      const reason = whyClaudeCannotMove(before, to);
      if (reason) throw new NotAllowed(reason);
      if (passesPlanning(before.state, to)) this.requireDecisions(before, noDecisions);
    }
    return {
      state: to,
      doneAt: to === "done" ? now() : null,
      // Moving a suggestion yourself accepts it.
      suggested: false,
      // A question can outlive a move, but a request to approve the plan can't.
      ...(before.askKind === "approval" || to === "done" ? CLEAR_ASK : {}),
    };
  }

  private requireDecisions(f: FeatureSummary, noDecisions: boolean) {
    if (f.decisionCount === 0 && !noDecisions) {
      throw new NotAllowed(
        "Record or link this feature's design decisions first, or note that there are no significant ones.",
      );
    }
  }

  /**
   * Claude asks the user something, which puts the feature in their court. It's also kept as a
   * note, so the plan or question can still be read once it's answered.
   */
  async ask(id: number, kind: AskKind, question: string) {
    const before = await this.summary(id);
    if (before.archivedAt || before.state === "done") {
      throw new NotAllowed("This feature is finished, so there is nothing to ask about it.");
    }
    if (before.ask) {
      throw new NotAllowed(
        "The user hasn't answered your last request on this feature yet. Add anything new as a note.",
      );
    }
    if (kind === "approval") {
      if (before.state !== "planning" || before.suggested) {
        throw new NotAllowed("Only a feature in planning can have its plan approved.");
      }
      const level = levelOf(before);
      if (level !== "learn" && level !== "review") {
        throw new NotAllowed(`Plans don't need approval at the ${LABELS[level]} level.`);
      }
      this.requireDecisions(before, before.noDecisions);
    }
    const [change, label] =
      kind === "approval"
        ? ["asked you to approve the plan", "Plan to approve"]
        : ["asked you a question", "Question"];
    await this.save(
      before,
      { ask: question, askKind: kind },
      [change],
      [this.noteRow(id, `${label}: ${question}`)],
    );
    return this.feature(id);
  }

  /** The user's quick answer to whatever the feature needs from them. */
  async respond(id: number, { answer, note, seen }: z.output<typeof respondInput>) {
    if (this.actor === "claude") throw new NotAllowed("Only the user can answer this.");
    const f = await this.summary(id);
    if (f.updatedAt !== seen) {
      throw new NotAllowed("This changed since you last saw it. Check it again, then answer.");
    }
    const move = yourMove(f);
    const yes = answer === "approve";
    if (!move || !(yes ? move.approve : move.sendBack)) {
      throw new NotAllowed("This feature isn't waiting for that answer any more.");
    }
    if (move.noteFor.includes(answer) && !note) throw new NotAllowed("Add a note first.");

    let set: Partial<Feature>;
    let change: string;
    if (f.suggested) {
      // Accepting at Learn or Review is also a yes to planning it.
      const next: State = levelOf(f) === "mine" ? "idea" : "planning";
      set = yes ? { suggested: false, state: next } : { archivedAt: now(), ...CLEAR_ASK };
      change = yes ? "accepted the suggestion" : "dismissed the suggestion";
    } else if (f.askKind === "approval") {
      set = yes ? { state: "ready", ...CLEAR_ASK } : CLEAR_ASK;
      change = yes ? "approved the plan" : "sent the plan back";
    } else if (f.ask) {
      set = CLEAR_ASK;
      change = "answered the question";
    } else if (f.state === "idea") {
      set = yes ? { state: "planning" } : { archivedAt: now() };
      change = yes ? "chose to plan this" : "dropped this";
    } else {
      set = yes ? { state: "done", doneAt: now() } : { state: "building" };
      change = yes ? "approved the work" : "sent the work back";
    }
    // Approving a plan always leaves a note, so the answer sits next to the plan it was for.
    const body = note || (f.askKind === "approval" && yes ? "Approved the plan." : "");
    await this.save(f, set, [change], body ? [this.noteRow(id, body)] : [], true);
    return this.feature(id);
  }

  async addNote(id: number, body: string) {
    const f = await this.summary(id);
    await this.save(f, {}, ["added a note"], [this.noteRow(id, body)]);
    return this.feature(id);
  }

  async addChecklistItem(id: number, text: string) {
    const f = await this.editable(id);
    const add = this.db.insert(t.checklistItems).values({ featureId: id, text });
    await this.save(f, {}, [`added ${quote(text)} to the checklist`], [add]);
    return this.feature(id);
  }

  async updateChecklistItem(itemId: number, patch: { text?: string; done?: boolean }) {
    const { item, feature } = await this.checklistItem(itemId);
    const changes: string[] = [];
    if (changed(patch.text, item.text))
      changes.push(`reworded a checklist item to ${quote(patch.text)}`);
    if (changed(patch.done, item.done)) {
      changes.push(`${patch.done ? "checked off" : "unchecked"} ${quote(patch.text ?? item.text)}`);
    }
    if (changes.length > 0) {
      const update = this.db
        .update(t.checklistItems)
        .set(patch)
        .where(eq(t.checklistItems.id, itemId));
      await this.save(feature, {}, changes, [update]);
    }
    return this.feature(feature.id);
  }

  async removeChecklistItem(itemId: number) {
    if (this.actor === "claude") throw new NotAllowed("Claude can't delete anything.");
    const { item, feature } = await this.checklistItem(itemId);
    const remove = this.db.delete(t.checklistItems).where(eq(t.checklistItems.id, itemId));
    await this.save(feature, {}, [`removed ${quote(item.text)} from the checklist`], [remove]);
    return this.feature(feature.id);
  }

  // Decisions

  async recordDecision(
    projectId: number,
    { supersedes, ...input }: z.output<typeof decisionInput>,
    featureId?: number,
  ) {
    const project = await this.projectRow(projectId);
    if (this.actor === "claude" && project.aiLevel === "mine") {
      throw new NotAllowed(
        "This project is at the Mine level, so only the user records its decisions.",
      );
    }
    const old = supersedes ? await this.decisionByNumber(projectId, supersedes) : null;
    if (old?.supersededById) throw new NotAllowed(`Decision ${old.number} was already superseded.`);
    const feature = featureId ? await this.inProject(featureId, projectId) : null;

    const [row] = await this.db
      .insert(t.decisions)
      .values({ ...input, projectId, number: nextNumber(t.decisions, projectId), createdAt: now() })
      .returning();
    const decision = row!;
    await this.batch([
      this.event(
        projectId,
        featureId ?? null,
        `recorded decision ${decision.number}, ${quote(decision.title)}`,
      ),
      ...(old
        ? [
            this.db
              .update(t.decisions)
              .set({ status: "superseded" as const, supersededById: decision.id })
              .where(eq(t.decisions.id, old.id)),
          ]
        : []),
      ...(feature
        ? [
            this.link(feature.id, decision.id),
            this.db
              .update(t.features)
              .set({ noDecisions: false, updatedAt: later(feature.updatedAt) })
              .where(eq(t.features.id, feature.id)),
          ]
        : []),
    ]);
    return decision;
  }

  async linkDecision(featureId: number, number: number) {
    const f = await this.editable(featureId);
    const decision = await this.decisionByNumber(f.projectId, number);
    await this.save(
      f,
      { noDecisions: false },
      [`linked decision ${number}`],
      [this.link(featureId, decision.id)],
    );
    return this.feature(featureId);
  }

  // The hit list. It's the user's own, so nothing here is open to Claude.

  async hitList(today: string): Promise<HitList> {
    const [items, [last]] = await Promise.all([
      this.db
        .select()
        .from(t.listItems)
        .where(
          and(
            isNull(t.listItems.deletedAt),
            or(isNull(t.listItems.doneAt), gte(t.listItems.day, today)),
          ),
        )
        .orderBy(asc(t.listItems.position), asc(t.listItems.id)),
      this.db
        .select({ day: max(t.listDays.day) })
        .from(t.listDays)
        .where(lt(t.listDays.day, today)),
    ]);
    return { items, lastDay: last?.day ?? null };
  }

  async addListItem(input: z.output<typeof listItemInput>): Promise<ListItem> {
    this.onlyYou();
    if (input.featureId) {
      if (courtOf(await this.summary(input.featureId)) === "nobody") {
        throw new NotAllowed("That feature is already finished.");
      }
      await this.requireNotListed(input.featureId);
    }
    const [[row]] = await this.db.batch([
      this.db
        .insert(t.listItems)
        .values({ ...input, position: LAST_POSITION, createdAt: now() })
        .returning(),
      this.useDay(input.day),
      this.event(null, null, `added ${quote(input.text)} to the list for ${input.day}`),
    ]);
    return row!;
  }

  async updateListItem(id: number, patch: ListItemPatch, today: string): Promise<ListItem> {
    this.onlyYou();
    const before = await this.listItem(id);
    if (before.deletedAt && patch.deleted !== false) {
      throw new NotFound("That item was deleted.");
    }
    const text = quote(patch.text ?? before.text);
    const set: Partial<Record<keyof ListItem, unknown>> = {};
    const changes: string[] = [];
    if (changed(patch.text, before.text)) {
      set.text = patch.text;
      changes.push(`reworded ${quote(before.text)} to ${text} on the list`);
    }
    if (changed(patch.category, before.category)) {
      set.category = patch.category;
      set.position = LAST_POSITION;
      changes.push(`moved ${text} to ${LABELS[patch.category]} on the list`);
    }
    const newDay = patch.day !== undefined && (patch.day !== before.day || before.later);
    if (newDay) {
      Object.assign(set, { day: patch.day, later: false, position: LAST_POSITION });
      changes.push(`put ${text} on the list for ${patch.day}`);
    } else if (patch.later && !before.later) {
      set.later = true;
      changes.push(`left ${text} for later`);
    }
    if (changed(patch.done, !!before.doneAt)) {
      set.doneAt = patch.done ? now() : null;
      changes.push(`${patch.done ? "checked off" : "unchecked"} ${text} on the list`);
    }
    if (changed(patch.deleted, !!before.deletedAt)) {
      set.deletedAt = patch.deleted ? now() : null;
      changes.push(`${patch.deleted ? "deleted" : "restored"} ${text} on the list`);
    }
    if (before.featureId && (set.doneAt === null || set.deletedAt === null)) {
      await this.requireNotListed(before.featureId, id);
    }
    if (changes.length > 0) {
      await this.batch([
        this.db
          .update(t.listItems)
          .set(set as Partial<ListItem>)
          .where(eq(t.listItems.id, id)),
        ...(newDay ? [this.useDay(patch.day!)] : []),
        ...(set.deletedAt === null ? [this.useDay(patch.day ?? before.day)] : []),
        ...(newDay || set.deletedAt ? [this.forgetIfEmpty(before.day, today)] : []),
        ...changes.map((change) => this.event(null, null, change)),
      ]);
    }
    return this.listItem(id);
  }

  async reorderList({ day, category, ids }: ListOrderInput): Promise<void> {
    this.onlyYou();
    const found = await this.db
      .select({ id: t.listItems.id })
      .from(t.listItems)
      .where(and(eq(t.listItems.day, day), isNull(t.listItems.deletedAt)));
    const onList = new Set(found.map((item) => item.id));
    if (!ids.every((id) => onList.has(id))) {
      throw new NotAllowed("The list changed while you were moving that. Try again.");
    }
    await this.batch([
      ...ids.map((id, position) =>
        this.db.update(t.listItems).set({ category, position }).where(eq(t.listItems.id, id)),
      ),
      this.event(null, null, `reordered ${LABELS[category]} on the list for ${day}`),
    ]);
  }

  private onlyYou(what = "their hit list") {
    if (this.actor === "claude") throw new NotAllowed(`Only the user changes ${what}.`);
  }

  private async listItem(id: number): Promise<ListItem> {
    const [row] = await this.db.select().from(t.listItems).where(eq(t.listItems.id, id));
    if (!row) throw new NotFound("That item doesn't exist.");
    return row;
  }

  /** A feature is on the list once at most, so it can't be finished in one place and open in another. */
  private async requireNotListed(featureId: number, exceptId = 0) {
    const [other] = await this.db
      .select({ id: t.listItems.id })
      .from(t.listItems)
      .where(and(OPEN_ITEM, eq(t.listItems.featureId, featureId), ne(t.listItems.id, exceptId)));
    if (other) throw new NotAllowed("That feature is already on your list.");
  }

  private useDay(day: string) {
    return this.db.insert(t.listDays).values({ day }).onConflictDoNothing();
  }

  /**
   * A list that's emptied before its day is over was never used, so it isn't the last list. Past
   * days still count once their leftovers have moved on.
   */
  private forgetIfEmpty(day: string, today: string) {
    return this.db
      .delete(t.listDays)
      .where(
        and(
          eq(t.listDays.day, day),
          gte(t.listDays.day, today),
          sql`not exists (select 1 from ${t.listItems} where ${t.listItems.day} = ${day} and ${t.listItems.deletedAt} is null)`,
        ),
      );
  }

  // Applications. Claude can add leads, and only the user changes them.

  /** Everything still open. The ones that changed last come first. */
  async openApplications(): Promise<ApplicationSummary[]> {
    return this.applications(and(IS_OPEN, isNull(t.applications.archivedAt))!);
  }

  async finishedApplications(): Promise<ApplicationSummary[]> {
    return this.applications(not(and(IS_OPEN, isNull(t.applications.archivedAt))!));
  }

  async application(id: number): Promise<ApplicationDetail> {
    const application = await this.applicationRow(id);
    const [notes, history] = await Promise.all([
      this.db
        .select()
        .from(t.applicationNotes)
        .where(eq(t.applicationNotes.applicationId, id))
        .orderBy(desc(t.applicationNotes.id)),
      this.db
        .select()
        .from(t.events)
        .where(eq(t.events.applicationId, id))
        .orderBy(desc(t.events.id)),
    ]);
    return { ...application, notes, history };
  }

  /**
   * The jobs already here that have one of these links or are at one of these companies, newest
   * first, including closed and archived ones.
   */
  async seenJobs(companies: string[], urls: string[]): Promise<Application[]> {
    const all = await this.db.select().from(t.applications).orderBy(desc(t.applications.id));
    const keys = new Set(urls.map(linkKey));
    const asked = companies.map(letters).filter((name) => name !== "");
    // Loose, because one company gets written as "Acme", "ACME, Inc." and "Acme Robotics".
    const isAsked = (company: string) => {
      const known = letters(company);
      return known !== "" && asked.some((name) => known.includes(name) || name.includes(known));
    };
    return all
      .filter((a) => (a.linkKey && keys.has(a.linkKey)) || isAsked(a.company))
      .map(({ linkKey: _, ...a }) => a);
  }

  /** Adds an application. A note, if there is one, is saved together with it. */
  async createApplication(
    input: z.output<typeof applicationInput>,
    note?: string,
  ): Promise<ApplicationDetail> {
    // Claude's leads go in the search that was checked, even if it ends at the same moment.
    let searchId: number | SQL = sql`(select id from ${t.jobSearches} where active = 1)`;
    if (this.actor === "claude") {
      const active = await this.activeSearch();
      const reason = whyClaudeCannotAdd(input, active);
      if (reason) throw new NotAllowed(reason);
      if (active) searchId = active.id;
    }
    requireName(input);
    const at = now();
    const [[row]] = await this.uniqueLink(input.url, () =>
      this.db.batch([
        this.db
          .insert(t.applications)
          .values({
            ...input,
            linkKey: linkKey(input.url),
            needsMe: input.state === "in_progress",
            searchId,
            createdAt: at,
            updatedAt: at,
          })
          .returning({ id: t.applications.id }),
        // A batch runs without interruption, so the newest application is the one just added.
        this.applicationEvent(NEWEST_APPLICATION, `added this as ${LABELS[input.state]}`),
        ...(note ? [this.applicationNote(NEWEST_APPLICATION, note)] : []),
      ]),
    );
    return this.application(row!.id);
  }

  async updateApplication(id: number, patch: ApplicationPatch): Promise<ApplicationDetail> {
    this.onlyYou("applications");
    const before = await this.applicationRow(id);
    const { archived, needsMe, ...fields } = patch;
    const after = { ...before, ...fields };
    requireName(after);
    const set: Partial<typeof t.applications.$inferInsert> = { ...fields };
    const changes: string[] = [];
    for (const field of ["company", "role", "location", "salary"] as const) {
      if (!changed(fields[field], before[field])) continue;
      changes.push(
        fields[field] ? `set the ${field} to ${quote(fields[field])}` : `cleared the ${field}`,
      );
    }
    if (changed(fields.url, before.url)) {
      set.linkKey = linkKey(fields.url);
      changes.push(fields.url ? "changed the link" : "removed the link");
    }
    if (changed(fields.state, before.state)) {
      // It usually moves to in progress because someone replied, which makes it your turn.
      set.needsMe = needsMe ?? fields.state === "in_progress";
      changes.push(`moved this from ${LABELS[before.state]} to ${LABELS[fields.state]}`);
    } else if (changed(needsMe, before.needsMe)) {
      set.needsMe = needsMe;
      changes.push(needsMe ? "marked this as needing you" : "marked this as not needing you");
    }
    if (changed(fields.searchId, before.searchId)) {
      const { name } = await this.jobSearch((fields.searchId ?? before.searchId)!);
      changes.push(
        fields.searchId
          ? `moved this to the job search ${quote(name)}`
          : `took this out of the job search ${quote(name)}`,
      );
    }
    if (set.needsMe && after.state !== "in_progress") {
      throw new NotAllowed("Only an application in progress can need you.");
    }
    if (changed(archived, !!before.archivedAt)) {
      set.archivedAt = archived ? now() : null;
      changes.push(archived ? "archived this" : "restored this");
    }
    if (changes.length > 0) {
      await this.uniqueLink(after.url, () =>
        this.batch([
          this.db
            .update(t.applications)
            .set({ ...set, updatedAt: later(before.updatedAt) })
            .where(eq(t.applications.id, id)),
          ...changes.map((text) => this.applicationEvent(id, text)),
        ]),
      );
    }
    return this.application(id);
  }

  async addApplicationNote(id: number, body: string): Promise<ApplicationDetail> {
    this.onlyYou("applications");
    const { updatedAt } = await this.applicationRow(id);
    await this.batch([
      this.applicationNote(id, body),
      this.db
        .update(t.applications)
        .set({ updatedAt: later(updatedAt) })
        .where(eq(t.applications.id, id)),
      this.applicationEvent(id, "added a note"),
    ]);
    return this.application(id);
  }

  // Job searches

  async jobSearches(): Promise<JobSearchSummary[]> {
    return this.db
      .select({
        ...getTableColumns(t.jobSearches),
        applications: sql<number>`(select count(*) from applications a where a.search_id = job_searches.id)`,
      })
      .from(t.jobSearches)
      .orderBy(desc(t.jobSearches.active), desc(t.jobSearches.id));
  }

  /** Starts a search. New applications join it, and the one that was active ends. */
  async startJobSearch(name: string): Promise<JobSearch> {
    this.onlyYou("job searches");
    const ending = await this.activeSearch();
    const results = await this.db.batch([
      this.endActiveSearch(),
      this.db.insert(t.jobSearches).values({ name, active: true, createdAt: now() }).returning(),
      this.event(null, null, started(name, ending)),
    ]);
    return results[1][0]!;
  }

  async updateJobSearch(id: number, { name, active }: JobSearchPatch): Promise<JobSearch> {
    this.onlyYou("job searches");
    const before = await this.jobSearch(id);
    const changes: string[] = [];
    if (changed(name, before.name)) {
      changes.push(`renamed the job search ${quote(before.name)} to ${quote(name)}`);
    }
    const starting = changed(active, before.active) && active;
    if (starting) changes.push(started(name ?? before.name, await this.activeSearch()));
    else if (changed(active, before.active)) {
      changes.push(`ended the job search ${quote(name ?? before.name)}`);
    }
    if (changes.length > 0) {
      await this.batch([
        ...(starting ? [this.endActiveSearch()] : []),
        this.db.update(t.jobSearches).set({ name, active }).where(eq(t.jobSearches.id, id)),
        ...changes.map((text) => this.event(null, null, text)),
      ]);
    }
    return this.jobSearch(id);
  }

  private endActiveSearch() {
    return this.db
      .update(t.jobSearches)
      .set({ active: false })
      .where(eq(t.jobSearches.active, true));
  }

  async activeSearch(): Promise<JobSearch | undefined> {
    const [row] = await this.db.select().from(t.jobSearches).where(eq(t.jobSearches.active, true));
    return row;
  }

  private async jobSearch(id: number): Promise<JobSearch> {
    const [row] = await this.db.select().from(t.jobSearches).where(eq(t.jobSearches.id, id));
    if (!row) throw new NotFound("That job search doesn't exist.");
    return row;
  }

  private async applications(where: SQL): Promise<ApplicationSummary[]> {
    const { linkKey: _, ...columns } = getTableColumns(t.applications);
    return this.db
      .select({
        ...columns,
        latestNote: sql<string | null>`substr(${t.applicationNotes.body}, 1, 300)`,
        latestNoteAt: t.applicationNotes.createdAt,
      })
      .from(t.applications)
      .leftJoin(
        t.applicationNotes,
        eq(
          t.applicationNotes.id,
          sql`(select max(n.id) from application_notes n where n.application_id = ${t.applications.id})`,
        ),
      )
      .where(where)
      .orderBy(desc(t.applications.updatedAt), desc(t.applications.id));
  }

  private async applicationRow(id: number): Promise<Application> {
    const { linkKey: _, ...columns } = getTableColumns(t.applications);
    const [row] = await this.db
      .select(columns)
      .from(t.applications)
      .where(eq(t.applications.id, id));
    if (!row) throw new NotFound("That application doesn't exist.");
    return row;
  }

  /** Saves something that sets a link, and says which application already has it if one does. */
  private async uniqueLink<T>(url: string, save: () => Promise<T>): Promise<T> {
    try {
      return await save();
    } catch (error) {
      if (!describe(error).includes("applications.link_key")) throw error;
      const [other] = await this.db
        .select()
        .from(t.applications)
        .where(eq(t.applications.linkKey, linkKey(url)!));
      const name = other ? `: ${applicationName(other)}` : "";
      const where = other?.archivedAt ? " It's archived." : "";
      throw new NotAllowed(`You already have an application with that link${name}.${where}`);
    }
  }

  private applicationNote(applicationId: number | SQL, body: string) {
    return this.db
      .insert(t.applicationNotes)
      .values({ applicationId, author: this.actor, body, createdAt: now() });
  }

  private applicationEvent(applicationId: number | SQL, text: string) {
    return this.db
      .insert(t.events)
      .values({ applicationId, actor: this.actor, text, createdAt: now() });
  }

  // Helpers

  private link(featureId: number, decisionId: number) {
    return this.db
      .insert(t.featureDecisions)
      .values({ featureId, decisionId })
      .onConflictDoNothing();
  }

  private async projectRow(id: number): Promise<Project> {
    const [row] = await this.db.select().from(t.projects).where(eq(t.projects.id, id));
    if (!row) throw new NotFound("That project doesn't exist.");
    return row;
  }

  private async summary(id: number): Promise<FeatureSummary> {
    const [row] = await this.features(eq(t.features.id, id));
    if (!row) throw new NotFound("That feature doesn't exist.");
    return row;
  }

  private async inProject(featureId: number, projectId: number) {
    const f = await this.editable(featureId);
    if (f.projectId !== projectId) throw new NotFound("That feature is in a different project.");
    return f;
  }

  private async editable(id: number): Promise<FeatureSummary> {
    const f = await this.summary(id);
    const reason = this.actor === "claude" ? whyClaudeCannotEdit(f) : null;
    if (reason) throw new NotAllowed(reason);
    return f;
  }

  private async checklistItem(id: number) {
    const [item] = await this.db.select().from(t.checklistItems).where(eq(t.checklistItems.id, id));
    if (!item) throw new NotFound("That checklist item doesn't exist.");
    return { item, feature: await this.editable(item.featureId) };
  }

  private async decisionByNumber(projectId: number, number: number) {
    const [row] = await this.db
      .select()
      .from(t.decisions)
      .where(and(eq(t.decisions.projectId, projectId), eq(t.decisions.number, number)));
    if (!row) throw new NotFound(`Decision ${number} doesn't exist in this project.`);
    return row;
  }

  private noteRow(featureId: number, body: string) {
    return this.db
      .insert(t.notes)
      .values({ featureId, author: this.actor, body, createdAt: now() });
  }

  private event(projectId: number | null, featureId: number | null, text: string) {
    return this.db
      .insert(t.events)
      .values({ projectId, featureId, actor: this.actor, text, createdAt: now() });
  }

  /**
   * Saves a change to a feature together with its history, so neither happens without the other.
   *
   * With `onlyIfUnchanged`, nothing is saved if the feature changed since it was read. Claude's
   * changes need that because the rules were checked against what was read.
   *
   * If this finishes your part, the feature is checked off your hit list too.
   */
  private async save(
    f: FeatureSummary,
    set: Partial<Feature>,
    changes: string[],
    extra: BatchItem<"sqlite">[] = [],
    onlyIfUnchanged = this.actor === "claude" && Object.keys(set).length > 0,
  ) {
    if (changes.length === 0) return;
    const at = later(f.updatedAt);
    // A batch only rolls back on an error, so a mismatch writes a null the column refuses.
    const updatedAt = onlyIfUnchanged
      ? sql<string>`case when ${t.features.updatedAt} = ${f.updatedAt} then ${at} end`
      : at;
    try {
      await this.batch([
        this.db
          .update(t.features)
          .set({ ...set, updatedAt })
          .where(eq(t.features.id, f.id)),
        ...extra,
        ...(finishesYourPart(f, { ...f, ...set })
          ? [
              this.db
                .update(t.listItems)
                .set({ doneAt: now() })
                .where(and(OPEN_ITEM, eq(t.listItems.featureId, f.id))),
            ]
          : []),
        ...changes.map((text) => this.event(f.projectId, f.id, text)),
      ]);
    } catch (error) {
      if (!onlyIfUnchanged || !describe(error).includes("features.updated_at")) throw error;
      throw new NotAllowed("This changed at the same moment. Look at it again, then retry.");
    }
  }

  private async batch(statements: BatchItem<"sqlite">[]) {
    const [first, ...rest] = statements;
    if (first) await this.db.batch([first, ...rest]);
  }
}

/** The database's own message can be wrapped inside another error. */
function describe(error: unknown): string {
  return error instanceof Error ? `${error.message} ${describe(error.cause)}` : "";
}

const OPEN_ITEM = and(isNull(t.listItems.doneAt), isNull(t.listItems.deletedAt));
const LAST_POSITION = sql<number>`(select coalesce(max(position), 0) + 1 from list_items)`;

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Only right inside the batch that adds it. */
const NEWEST_APPLICATION = sql`(select max(id) from ${t.applications})`;
const IS_OPEN = inArray(t.applications.state, [...OPEN_STATES]);

function requireName(a: Pick<Application, "company" | "role" | "url">) {
  if (!a.company && !a.role && !a.url) {
    throw new NotAllowed("Add a company, a role or a link, so you can tell which job this is.");
  }
}

function started(name: string, ending?: JobSearch) {
  const ended = ending ? `, which ended ${quote(ending.name)}` : "";
  return `started the job search ${quote(name)}${ended}`;
}

const CLEAR_ASK = { ask: null, askKind: null } as const;

function nextNumber(table: typeof t.features | typeof t.decisions, projectId: number) {
  return sql<number>`(select coalesce(max(number), 0) + 1 from ${table} where project_id = ${projectId})`;
}

function changed<T>(next: T | undefined, before: T): next is T {
  return next !== undefined && next !== before;
}

function levelName(level: Feature["aiLevel"]) {
  return level ? LABELS[level] : "the project's level";
}

function fromTo(what: string, from: keyof typeof LABELS, to: keyof typeof LABELS) {
  return `changed the ${what} from ${LABELS[from]} to ${LABELS[to]}`;
}

function movedTo(from: State, to: State) {
  return `moved this from ${LABELS[from]} to ${LABELS[to]}`;
}
