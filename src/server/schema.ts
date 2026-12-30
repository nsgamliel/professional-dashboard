import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import {
  ACTORS,
  AI_LEVELS,
  APPLICATION_STATES,
  ASK_KINDS,
  CATEGORIES,
  DECISION_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  SIZES,
  STATES,
} from "../shared/model";

const id = () => integer().primaryKey({ autoIncrement: true });
const flag = () => integer({ mode: "boolean" }).notNull().default(false);
const words = () => text().notNull().default("");

export const projects = sqliteTable("projects", {
  id: id(),
  name: text().notNull(),
  goal: words(),
  status: text({ enum: PROJECT_STATUSES }).notNull().default("active"),
  aiLevel: text("ai_level", { enum: AI_LEVELS }).notNull().default("review"),
  repoUrl: text("repo_url").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const features = sqliteTable(
  "features",
  {
    id: id(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id),
    /** Counts up within the project, so branches can be named after it. */
    number: integer().notNull(),
    title: text().notNull(),
    description: words(),
    doneWhen: text("done_when").notNull().default(""),
    state: text({ enum: STATES }).notNull().default("idea"),
    aiLevel: text("ai_level", { enum: AI_LEVELS }),
    priority: text({ enum: PRIORITIES }).notNull().default("medium"),
    size: text({ enum: SIZES }).notNull().default("medium"),
    branch: words(),
    prUrl: text("pr_url").notNull().default(""),
    noDecisions: integer("no_decisions", { mode: "boolean" }).notNull().default(false),
    suggested: flag(),
    ask: text(),
    askKind: text("ask_kind", { enum: ASK_KINDS }),
    createdBy: text("created_by", { enum: ACTORS }).notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    doneAt: text("done_at"),
    archivedAt: text("archived_at"),
  },
  (t) => [
    uniqueIndex("features_project_number").on(t.projectId, t.number),
    check("features_ask", sql`(${t.ask} is null) = (${t.askKind} is null)`),
  ],
);

export const checklistItems = sqliteTable(
  "checklist_items",
  {
    id: id(),
    featureId: integer("feature_id")
      .notNull()
      .references(() => features.id),
    text: text().notNull(),
    done: flag(),
  },
  (t) => [index("checklist_feature").on(t.featureId)],
);

export const notes = sqliteTable(
  "notes",
  {
    id: id(),
    featureId: integer("feature_id")
      .notNull()
      .references(() => features.id),
    author: text({ enum: ACTORS }).notNull(),
    body: text().notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("notes_feature").on(t.featureId)],
);

export const decisions = sqliteTable(
  "decisions",
  {
    id: id(),
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id),
    number: integer().notNull(),
    title: text().notNull(),
    status: text({ enum: DECISION_STATUSES }).notNull().default("accepted"),
    summary: words(),
    url: words(),
    decidedOn: text("decided_on").notNull(),
    /** Written long after the decision was made. */
    reconstructed: flag(),
    supersededById: integer("superseded_by_id").references((): AnySQLiteColumn => decisions.id),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("decisions_project_number").on(t.projectId, t.number)],
);

export const featureDecisions = sqliteTable(
  "feature_decisions",
  {
    featureId: integer("feature_id")
      .notNull()
      .references(() => features.id),
    decisionId: integer("decision_id")
      .notNull()
      .references(() => decisions.id),
  },
  (t) => [
    primaryKey({ columns: [t.featureId, t.decisionId] }),
    index("feature_decisions_decision").on(t.decisionId),
  ],
);

export const jobSearches = sqliteTable(
  "job_searches",
  {
    id: id(),
    name: text().notNull(),
    active: flag(),
    createdAt: text("created_at").notNull(),
  },
  // Only covers active ones, so there can't be two.
  (t) => [
    uniqueIndex("job_searches_one_active")
      .on(t.active)
      .where(sql`${t.active} = 1`),
  ],
);

export const applications = sqliteTable(
  "applications",
  {
    id: id(),
    company: words(),
    role: words(),
    location: words(),
    salary: words(),
    url: words(),
    /** The link without tracking, so the same job can't be added twice. Null without a link. */
    linkKey: text("link_key"),
    state: text({ enum: APPLICATION_STATES }).notNull().default("lead"),
    needsMe: integer("needs_me", { mode: "boolean" }).notNull().default(false),
    searchId: integer("search_id").references(() => jobSearches.id),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    archivedAt: text("archived_at"),
  },
  (t) => [
    uniqueIndex("applications_link_key").on(t.linkKey),
    index("applications_state").on(t.state),
    index("applications_search").on(t.searchId),
  ],
);

export const applicationNotes = sqliteTable(
  "application_notes",
  {
    id: id(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applications.id),
    author: text({ enum: ACTORS }).notNull(),
    body: text().notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("application_notes_application").on(t.applicationId)],
);

/** The history. Rows are only ever added. */
export const events = sqliteTable(
  "events",
  {
    id: id(),
    /** Null for changes outside projects, such as to the hit list. */
    projectId: integer("project_id").references(() => projects.id),
    featureId: integer("feature_id").references(() => features.id),
    applicationId: integer("application_id").references(() => applications.id),
    actor: text({ enum: ACTORS }).notNull(),
    text: text().notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("events_feature").on(t.featureId),
    index("events_project").on(t.projectId),
    index("events_application").on(t.applicationId),
  ],
);

/** The hit list. An item stays until it's finished or deleted, whatever day it was for. */
export const listItems = sqliteTable(
  "list_items",
  {
    id: id(),
    text: text().notNull(),
    category: text({ enum: CATEGORIES }).notNull(),
    featureId: integer("feature_id").references(() => features.id),
    /** The day of the last list it was on, in your time zone. */
    day: text().notNull(),
    later: flag(),
    position: integer().notNull(),
    createdAt: text("created_at").notNull(),
    doneAt: text("done_at"),
    /** Kept rather than removed, so a delete can be undone. */
    deletedAt: text("deleted_at"),
  },
  (t) => [index("list_items_day").on(t.day), index("list_items_feature").on(t.featureId)],
);

/** Every day that has had a list, so the last one is known even once its items have moved on. */
export const listDays = sqliteTable("list_days", { day: text().primaryKey() });

/** Devices signed in to the live site. Always empty on this computer, where there is no login. */
export const loginSessions = sqliteTable("login_sessions", {
  /** A hash, so a copy of the database can't be used to sign in. */
  secretHash: text("secret_hash").primaryKey(),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});
