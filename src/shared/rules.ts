/**
 * Who does what: at each AI level, and with applications. The server enforces these rules and the interface reads them,
 * so this is the only place they are written down in code. docs/plan.md has the same table in words.
 */
import type { AiLevel, Application, Feature, JobSearch, State } from "./model";

type Rated = Pick<Feature, "state" | "aiLevel" | "suggested" | "ask" | "askKind" | "archivedAt"> & {
  projectAiLevel: AiLevel;
};

export type Court = "you" | "claude" | "nobody";

export function levelOf(f: Pick<Rated, "aiLevel" | "projectAiLevel">): AiLevel {
  return f.aiLevel ?? f.projectAiLevel;
}

export function courtOf(f: Rated): Court {
  if (f.archivedAt || f.state === "done") return "nobody";
  if (f.suggested || f.ask) return "you";
  switch (levelOf(f)) {
    case "mine":
      return "you";
    case "autopilot":
      return "claude";
    case "learn":
    case "review":
      return f.state === "idea" || f.state === "checking" ? "you" : "claude";
  }
}

/** How to change whose court a feature is in, for a hint next to it. */
export function courtHelp(f: Rated): string {
  if (f.archivedAt) {
    return f.state === "done"
      ? "Restore this feature, then change its state to reopen it."
      : "Restore this feature to work on it again.";
  }
  if (f.state === "done") return "Change the state to reopen it.";
  if (f.suggested) return "Accept or dismiss Claude's suggestion first.";
  if (f.ask) {
    return "Claude needs an answer from you. After that, the state and AI level decide whose court it's in.";
  }
  return "To change whose court this is in, set the AI level below. Mine always puts it in your court, and Autopilot in Claude's.";
}

export interface YourMove {
  /** What is needed, in a few words. */
  text: string;
  /** The quick answers, when the move can be made with a button. */
  approve?: string;
  sendBack?: string;
  /** Which answers need a note to make sense. */
  noteFor: ("approve" | "send_back")[];
}

/** What you need to do next, or null when the feature isn't in your court. */
export function yourMove(f: Rated): YourMove | null {
  if (courtOf(f) !== "you") return null;
  const level = levelOf(f);
  if (f.suggested) {
    return {
      text: "Decide on Claude's suggestion",
      approve: "Accept",
      sendBack: "Dismiss",
      noteFor: [],
    };
  }
  if (f.askKind === "approval") {
    return {
      text: "Approve the plan",
      approve: "Approve plan",
      sendBack: "Send back",
      noteFor: ["send_back"],
    };
  }
  if (f.ask) return { text: "Answer Claude's question", approve: "Answer", noteFor: ["approve"] };
  if (level === "mine") return { text: MINE[f.state], noteFor: [] };
  if (f.state === "idea") {
    return {
      text: "Decide if it's worth planning",
      approve: "Plan it",
      sendBack: "Drop it",
      noteFor: [],
    };
  }
  return level === "learn"
    ? {
        text: "Read it until it makes sense",
        approve: "I understand it",
        sendBack: "Send back",
        noteFor: ["send_back"],
      }
    : {
        text: "Review the work",
        approve: "Approve",
        sendBack: "Send back",
        noteFor: ["send_back"],
      };
}

/**
 * Whether a change finished your part of a feature. Changing the AI level doesn't count: it can
 * hand the feature to Claude, but nothing got done.
 */
export function finishesYourPart(before: Rated, after: Rated): boolean {
  const from = courtOf(before);
  const to = courtOf({ ...after, aiLevel: before.aiLevel });
  return from !== to && (from === "you" || to === "nobody");
}

const MINE: Record<State, string> = {
  idea: "Decide if it's worth planning",
  planning: "Plan it",
  ready: "Start building",
  building: "Build it",
  checking: "Check it works",
  done: "",
};

const AFTER_PLANNING: State[] = ["ready", "building", "checking", "done"];

/** Moving a feature past planning needs its decisions linked, or a note that there are none. */
export function passesPlanning(from: State, to: State): boolean {
  return !AFTER_PLANNING.includes(from) && AFTER_PLANNING.includes(to);
}

/** Why Claude may not make this move, or null if it may. */
export function whyClaudeCannotMove(f: Rated, to: State): string | null {
  if (f.archivedAt) return "This feature is archived.";
  if (f.suggested) return "This feature is a suggestion that hasn't been accepted yet.";
  const level = levelOf(f);
  if (level === "autopilot") return null;
  if (level === "mine") return "This feature is at the Mine level, so only the user moves it.";
  if (to === "done")
    return "The user marks this done after checking it. Move it to checking instead.";
  if (f.state === "done") return "This feature is done. Ask the user before reopening it.";
  if (f.state === "idea") return "The user decides whether an idea gets planned.";
  if (f.state === "planning") return "The user approves the plan first. Use request_plan_approval.";
  if (to === "idea") return "Only the user moves a feature back to an idea.";
  return null;
}

/** Why Claude may not edit this feature's details, or null if it may. */
export function whyClaudeCannotEdit(f: Rated): string | null {
  if (f.archivedAt) return "This feature is archived.";
  // A suggestion is still Claude's draft, at any level.
  if (f.suggested) return null;
  if (levelOf(f) === "mine") return "This feature is at the Mine level, so only the user edits it.";
  return null;
}

/**
 * Why Claude may not add this application, or null if it may. Adding leads is all it does with
 * applications: changing them, and everything about job searches, is up to the user.
 */
export function whyClaudeCannotAdd(
  a: Pick<Application, "state" | "url">,
  active: JobSearch | undefined,
): string | null {
  if (a.state !== "lead") return "Claude only adds new leads. The user moves them on from there.";
  if (!a.url) return "A lead needs a link, so the same job can't be added twice.";
  if (!active) return "No job search is active, so the user isn't looking for leads right now.";
  return null;
}
