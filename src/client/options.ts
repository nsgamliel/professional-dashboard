import {
  AI_LEVELS,
  type AiLevel,
  APPLICATION_STATES,
  CATEGORIES,
  LABELS,
  PRIORITIES,
  PROJECT_STATUSES,
  SIZES,
  STATES,
} from "../shared/model";
import { isClosed } from "../shared/applications";

const options = <T extends keyof typeof LABELS>(values: readonly T[]) =>
  values.map((value) => ({ value, label: LABELS[value] }));

export const stateOptions = options(STATES);
export const statusOptions = options(PROJECT_STATUSES);
export const priorityOptions = options(PRIORITIES);
export const categoryOptions = options(CATEGORIES);
export const sizeOptions = options(SIZES);
export const applicationStateOptions = APPLICATION_STATES.map((value) => ({
  value,
  label: isClosed(value) ? `Closed: ${LABELS[value].toLowerCase()}` : LABELS[value],
}));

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
