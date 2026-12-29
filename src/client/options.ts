import {
  AI_LEVELS,
  type AiLevel,
  CATEGORIES,
  LABELS,
  PRIORITIES,
  PROJECT_STATUSES,
  SIZES,
  STATES,
} from "../shared/model";

const options = <T extends keyof typeof LABELS>(values: readonly T[]) =>
  values.map((value) => ({ value, label: LABELS[value] }));

export const stateOptions = options(STATES);
export const statusOptions = options(PROJECT_STATUSES);
export const priorityOptions = options(PRIORITIES);
export const categoryOptions = options(CATEGORIES);
export const sizeOptions = options(SIZES);

export const LEVEL_HELP: Record<AiLevel, string> = {
  mine: "you build it",
  learn: "Claude builds, you learn it",
  review: "Claude builds, you approve it",
  autopilot: "Claude does all of it",
};
export const levelOptions = AI_LEVELS.map((value) => ({
  value,
  label: `${LABELS[value]}: ${LEVEL_HELP[value]}`,
}));
