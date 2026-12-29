import type { FeatureSummary } from "../shared/model";
import { byPriority } from "./sorting";
import { courtOf } from "../shared/rules";

export const isOpen = (f: FeatureSummary) => f.projectStatus === "active" && f.state !== "done";
export const isYours = (f: FeatureSummary) => isOpen(f) && courtOf(f) === "you";

/** Everything in your court. Claude is held up by its questions, so those come first. */
export function yourCourt(features: FeatureSummary[]) {
  const yours = features.filter(isYours).sort(byPriority);
  return {
    waiting: yours.filter((f) => f.ask),
    checking: yours.filter((f) => !f.ask && f.state === "checking"),
    rest: yours.filter((f) => !f.ask && f.state !== "checking"),
  };
}
