import { z } from "zod";

// Zod can generate code to run faster, which the live site's content policy forbids.
z.config({ jitless: true });

export const AI_LEVELS = ["mine", "learn", "review", "autopilot"] as const;
export const STATES = ["idea", "planning", "ready", "building", "checking", "done"] as const;
export const PROJECT_STATUSES = ["active", "paused", "done"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const ACTORS = ["you", "claude"] as const;
export const ASK_KINDS = ["question", "approval"] as const;
export const DECISION_STATUSES = ["accepted", "superseded"] as const;
export const CATEGORIES = ["projects", "applications", "leetcode", "networking", "other"] as const;

/** An application is in one of these. The closed ones say why it ended. */
export const OPEN_STATES = ["lead", "applied", "in_progress"] as const;
export const CLOSED_STATES = ["rejected", "not_interested", "withdrew", "accepted"] as const;
export const APPLICATION_STATES = [...OPEN_STATES, ...CLOSED_STATES] as const;

export type AiLevel = (typeof AI_LEVELS)[number];
export type State = (typeof STATES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Size = (typeof SIZES)[number];
export type Actor = (typeof ACTORS)[number];
export type AskKind = (typeof ASK_KINDS)[number];
export type DecisionStatus = (typeof DECISION_STATUSES)[number];
export type Category = (typeof CATEGORIES)[number];
export type ApplicationState = (typeof APPLICATION_STATES)[number];

export const LABELS: Record<
  AiLevel | State | ProjectStatus | Priority | Size | DecisionStatus | Category | ApplicationState,
  string
> = {
  mine: "Mine",
  learn: "Learn",
  review: "Review",
  autopilot: "Autopilot",
  idea: "Idea",
  planning: "Planning",
  ready: "Ready",
  building: "Building",
  checking: "Checking",
  done: "Done",
  active: "Active",
  paused: "Paused",
  high: "High",
  medium: "Medium",
  low: "Low",
  small: "Small",
  large: "Large",
  accepted: "Accepted",
  superseded: "Superseded",
  projects: "Projects",
  applications: "Applications",
  leetcode: "LeetCode",
  networking: "Networking",
  other: "Other",
  lead: "New lead",
  applied: "Applied",
  in_progress: "In progress",
  rejected: "Rejected",
  not_interested: "Not interested",
  withdrew: "Withdrew",
};

const title = z.string().trim().min(1, "Give it a title").max(200);
const longText = z.string().trim().max(20_000);
// Links are shown as clickable, so only web addresses are allowed.
const link = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (s) => s === "" || /^https?:\/\/[^\s]+$/i.test(s),
    "Use a full link, starting with https://",
  );
const day = z.iso.date();

export const projectInput = z.object({
  name: title,
  goal: longText.default(""),
  status: z.enum(PROJECT_STATUSES).default("active"),
  aiLevel: z.enum(AI_LEVELS).default("review"),
  repoUrl: link.default(""),
});
export const projectPatch = z
  .object({
    name: title,
    goal: longText,
    status: z.enum(PROJECT_STATUSES),
    aiLevel: z.enum(AI_LEVELS),
    repoUrl: link,
  })
  .partial();

const featureFields = {
  title,
  description: longText,
  doneWhen: longText,
  state: z.enum(STATES),
  aiLevel: z.enum(AI_LEVELS).nullable(),
  priority: z.enum(PRIORITIES),
  size: z.enum(SIZES),
  branch: z.string().trim().max(200),
  prUrl: link,
  noDecisions: z.boolean(),
  archived: z.boolean(),
};
export const featureInput = z.object({
  title,
  description: longText.default(""),
  doneWhen: longText.default(""),
  state: z.enum(STATES).default("idea"),
  aiLevel: z.enum(AI_LEVELS).nullable().default(null),
  priority: z.enum(PRIORITIES).default("medium"),
  size: z.enum(SIZES).default("medium"),
  checklist: z.array(title).max(50).default([]),
});
export const featurePatch = z.object(featureFields).partial();

export const noteInput = z.object({ body: longText.min(1, "Write something first") });
export const checklistInput = z.object({ text: title });
export const checklistPatch = z.object({ text: title, done: z.boolean() }).partial();
export const respondInput = z.object({
  answer: z.enum(["approve", "send_back"]),
  note: longText.default(""),
  /** The feature's updatedAt when you decided, so an answer can't land on something newer. */
  seen: z.string(),
});

export const decisionInput = z.object({
  title,
  summary: longText.default(""),
  url: link.default(""),
  decidedOn: day,
  reconstructed: z.boolean().default(false),
  /** The number of the decision this one replaces. */
  supersedes: z.number().int().positive().optional(),
});

const itemId = z.number().int().positive();
export const listItemInput = z.object({
  text: title,
  category: z.enum(CATEGORIES).default("other"),
  day,
  featureId: itemId.nullable().default(null),
});
export const listItemPatch = z
  .object({
    text: title,
    category: z.enum(CATEGORIES),
    /** Puts it on that day's list. */
    day,
    /** Leaves it under "Still open" until it's put on a list again. */
    later: z.literal(true),
    done: z.boolean(),
    deleted: z.boolean(),
  })
  .partial();
/** One category of a day's list, in its new order. Items from other categories join this one. */
export const listOrderInput = z.object({
  day,
  category: z.enum(CATEGORIES),
  ids: z.array(itemId).min(1).max(500),
});

const shortText = z.string().trim().max(200);
export const applicationInput = z.object({
  company: shortText.default(""),
  role: shortText.default(""),
  location: shortText.default(""),
  /** As written, since job boards publish ranges, hourly rates and different currencies. */
  salary: shortText.default(""),
  url: link.default(""),
  state: z.enum(APPLICATION_STATES).default("lead"),
});
export const applicationPatch = z
  .object({
    company: shortText,
    role: shortText,
    location: shortText,
    salary: shortText,
    url: link,
    state: z.enum(APPLICATION_STATES),
    needsMe: z.boolean(),
    searchId: itemId.nullable(),
    archived: z.boolean(),
  })
  .partial();

const searchName = shortText.min(1, "Give the search a name");
export const jobSearchInput = z.object({ name: searchName });
export const jobSearchPatch = z.object({ name: searchName, active: z.boolean() }).partial();

/** A link to look up. Unlike the link on an application, it can't be blank. */
export const jobLinkInput = z.object({ url: link.min(1, "Paste a link first") });

export type ProjectInput = z.input<typeof projectInput>;
export type ProjectPatch = z.infer<typeof projectPatch>;
export type FeatureInput = z.input<typeof featureInput>;
export type FeaturePatch = z.infer<typeof featurePatch>;
export type DecisionInput = z.input<typeof decisionInput>;
export type ListItemInput = z.input<typeof listItemInput>;
export type ListItemPatch = z.infer<typeof listItemPatch>;
export type ListOrderInput = z.infer<typeof listOrderInput>;
export type RespondInput = z.input<typeof respondInput>;
export type ApplicationInput = z.input<typeof applicationInput>;
export type ApplicationPatch = z.infer<typeof applicationPatch>;
export type JobSearchInput = z.input<typeof jobSearchInput>;
export type JobSearchPatch = z.infer<typeof jobSearchPatch>;

export interface Project {
  id: number;
  name: string;
  goal: string;
  status: ProjectStatus;
  aiLevel: AiLevel;
  repoUrl: string;
  createdAt: string;
  updatedAt: string;
}
export interface Feature {
  id: number;
  projectId: number;
  number: number;
  title: string;
  description: string;
  doneWhen: string;
  state: State;
  /** Null means the project's level applies. */
  aiLevel: AiLevel | null;
  priority: Priority;
  size: Size;
  branch: string;
  prUrl: string;
  /** The plan says there are no significant decisions. */
  noDecisions: boolean;
  /** Added by Claude and waiting for you to accept it. */
  suggested: boolean;
  /** What Claude needs from you, if anything. */
  ask: string | null;
  askKind: AskKind | null;
  createdBy: Actor;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  archivedAt: string | null;
}
export interface FeatureSummary extends Feature {
  projectName: string;
  projectAiLevel: AiLevel;
  projectStatus: ProjectStatus;
  checklistDone: number;
  checklistTotal: number;
  decisionCount: number;
}
export interface ChecklistItem {
  id: number;
  featureId: number;
  text: string;
  done: boolean;
}
export interface Note {
  id: number;
  featureId: number;
  author: Actor;
  body: string;
  createdAt: string;
}
export interface HistoryEvent {
  id: number;
  /** Null for changes outside projects, such as to the hit list. */
  projectId: number | null;
  featureId: number | null;
  applicationId: number | null;
  actor: Actor;
  text: string;
  createdAt: string;
}
export interface ActivityEvent extends HistoryEvent {
  projectName: string;
  featureNumber: number | null;
  featureTitle: string | null;
}
export interface Decision {
  id: number;
  projectId: number;
  number: number;
  title: string;
  status: DecisionStatus;
  summary: string;
  url: string;
  decidedOn: string;
  reconstructed: boolean;
  supersededById: number | null;
  createdAt: string;
}
export interface DecisionWithFeatures extends Decision {
  features: { id: number; number: number; title: string }[];
}
export interface FeatureDetail extends FeatureSummary {
  checklist: ChecklistItem[];
  notes: Note[];
  history: HistoryEvent[];
  decisions: Decision[];
}
export interface ProjectDetail extends Project {
  features: FeatureSummary[];
  archived: FeatureSummary[];
  decisions: DecisionWithFeatures[];
}
/** Something on the hit list. */
export interface ListItem {
  id: number;
  text: string;
  category: Category;
  featureId: number | null;
  /** The day of the last list it was on. */
  day: string;
  /** You chose to leave it under "Still open". */
  later: boolean;
  position: number;
  createdAt: string;
  doneAt: string | null;
  deletedAt: string | null;
}
export interface HitList {
  /** Everything unfinished, and what's finished from today on. */
  items: ListItem[];
  /** The last day before today that had a list. */
  lastDay: string | null;
}
export interface Application {
  id: number;
  company: string;
  role: string;
  location: string;
  salary: string;
  url: string;
  state: ApplicationState;
  /** Only used while it's in progress. */
  needsMe: boolean;
  searchId: number | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}
/** One round of looking for a job. At most one is active. */
export interface JobSearch {
  id: number;
  name: string;
  active: boolean;
  createdAt: string;
}
export interface JobSearchSummary extends JobSearch {
  /** Every application in it, whatever its state. */
  applications: number;
}
/** What a job board can publish about a job. Blank where it doesn't. */
export type JobDetails = Pick<Application, "company" | "role" | "location" | "salary">;
export const NO_DETAILS: JobDetails = { company: "", role: "", location: "", salary: "" };

export interface ApplicationSummary extends Application {
  /** The start of the newest note. */
  latestNote: string | null;
  latestNoteAt: string | null;
}
export interface ApplicationNote {
  id: number;
  applicationId: number;
  author: Actor;
  body: string;
  createdAt: string;
}
export interface ApplicationDetail extends Application {
  notes: ApplicationNote[];
  history: HistoryEvent[];
}
