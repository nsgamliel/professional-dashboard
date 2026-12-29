import { describe, expect, it } from "vitest";
import { AI_LEVELS, type AiLevel, STATES, type State } from "../src/shared/model";
import { type Court, courtOf, whyClaudeCannotMove, yourMove } from "../src/shared/rules";

const feature = (state: State, level: AiLevel, extra = {}) => ({
  state,
  aiLevel: null,
  projectAiLevel: level,
  suggested: false,
  ask: null,
  askKind: null,
  archivedAt: null,
  ...extra,
});

describe("whose court a feature is in", () => {
  // The table in docs/plan.md, in the order of STATES.
  const table: Record<AiLevel, Court[]> = {
    mine: ["you", "you", "you", "you", "you", "nobody"],
    learn: ["you", "claude", "claude", "claude", "you", "nobody"],
    review: ["you", "claude", "claude", "claude", "you", "nobody"],
    autopilot: ["claude", "claude", "claude", "claude", "claude", "nobody"],
  };
  it.each(AI_LEVELS)("follows the plan at the %s level", (level) => {
    expect(STATES.map((state) => courtOf(feature(state, level)))).toEqual(table[level]);
  });

  it("uses the feature's own level over the project's", () => {
    expect(courtOf(feature("building", "autopilot", { aiLevel: "mine" }))).toBe("you");
  });

  it("is yours whenever Claude asks something", () => {
    const f = feature("building", "autopilot", { ask: "Which one?", askKind: "question" });
    expect(courtOf(f)).toBe("you");
    expect(yourMove(f)?.text).toBe("Answer Claude's question");
  });

  it("always comes with something for you to do", () => {
    for (const level of AI_LEVELS) {
      for (const state of STATES) {
        const f = feature(state, level);
        expect(!!yourMove(f)?.text).toBe(courtOf(f) === "you");
      }
    }
  });
});

describe("what Claude may move", () => {
  const allowed = (level: AiLevel) =>
    STATES.flatMap((from) =>
      STATES.filter((to) => to !== from && !whyClaudeCannotMove(feature(from, level), to)).map(
        (to) => `${from} > ${to}`,
      ),
    );

  it("is nothing at Mine and everything on Autopilot", () => {
    expect(allowed("mine")).toEqual([]);
    expect(allowed("autopilot")).toHaveLength(STATES.length * (STATES.length - 1));
  });

  it.each(["learn", "review"] as const)("leaves the yes or no to you at %s", (level) => {
    expect(allowed(level)).toEqual([
      "ready > planning",
      "ready > building",
      "ready > checking",
      "building > planning",
      "building > ready",
      "building > checking",
      "checking > planning",
      "checking > ready",
      "checking > building",
    ]);
  });
});
