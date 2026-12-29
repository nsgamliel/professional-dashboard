import type { FeatureSummary } from "../shared/model";

const PRIORITY = { high: 0, medium: 1, low: 2 };
const SIZE = { small: 0, medium: 1, large: 2 };

type Compare = (a: FeatureSummary, b: FeatureSummary) => number;

export const byPriority: Compare = (a, b) =>
  PRIORITY[a.priority] - PRIORITY[b.priority] || a.id - b.id;

/** Quick wins first within each priority, for finding something to work on. */
export const byPriorityThenSize: Compare = (a, b) =>
  PRIORITY[a.priority] - PRIORITY[b.priority] || SIZE[a.size] - SIZE[b.size] || a.id - b.id;
