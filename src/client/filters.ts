import type { FeatureSummary } from "../shared/model";
import { courtOf } from "../shared/rules";

export const isOpen = (f: FeatureSummary) => f.projectStatus === "active" && f.state !== "done";
export const isYours = (f: FeatureSummary) => isOpen(f) && courtOf(f) === "you";
