import { z } from "zod";

export const AI_LEVELS = ["mine", "learn", "review", "autopilot"] as const;
export const STATES = ["idea", "planning", "ready", "building", "checking", "done"] as const;
export const PROJECT_STATUSES = ["active", "paused", "done"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const ACTORS = ["you", "claude"] as const;
export const ASK_KINDS = ["question", "approval"] as const;
export const DECISION_STATUSES = ["accepted", "superseded"] as const;

export type AiLevel = (typeof AI_LEVELS)[number];
export type State = (typeof STATES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Size = (typeof SIZES)[number];
export type Actor = (typeof ACTORS)[number];
export type AskKind = (typeof ASK_KINDS)[number];
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const LABELS: Record<
  AiLevel | State | ProjectStatus | Priority | Size | DecisionStatus,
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

export type ProjectInput = z.input<typeof projectInput>;
export type ProjectPatch = z.infer<typeof projectPatch>;
export type FeatureInput = z.input<typeof featureInput>;
export type FeaturePatch = z.infer<typeof featurePatch>;
export type DecisionInput = z.input<typeof decisionInput>;
export type RespondInput = z.input<typeof respondInput>;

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
  projectId: number;
  featureId: number | null;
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
