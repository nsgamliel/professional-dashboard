/** What the states of an application mean, and how to tell when two are for the same job. */
import {
  type Application,
  type ApplicationState,
  type ApplicationSummary,
  CLOSED_STATES,
  type JobDetails,
  NO_DETAILS,
} from "./model";

export const isClosed = (state: ApplicationState) =>
  (CLOSED_STATES as readonly ApplicationState[]).includes(state);

export const needsYou = (a: Pick<Application, "state" | "needsMe" | "archivedAt">) =>
  a.state === "in_progress" && a.needsMe && !a.archivedAt;

/** What to call an application, using whatever is known about it. */
export function applicationName(a: Pick<Application, "company" | "role" | "url">): string {
  if (a.role && a.company) return `${a.role} at ${a.company}`;
  return a.role || a.company || a.url.replace(/^https?:\/\/(www\.)?/i, "");
}

const DETAILS = Object.keys(NO_DETAILS) as (keyof JobDetails)[];

/** The part of what was found that belongs in the form: only what nobody typed. */
export function forBlanks(typed: JobDetails, found: JobDetails): JobDetails {
  const filling = { ...NO_DETAILS };
  for (const field of DETAILS) if (!typed[field].trim()) filling[field] = found[field];
  return filling;
}

/** Takes back what a link filled in, and leaves anything typed or corrected. */
export function withoutFilled<T extends JobDetails>(form: T, filled: JobDetails): T {
  const rest = { ...form };
  for (const field of DETAILS) if (form[field] === filled[field]) rest[field] = "";
  return rest;
}

/** Open applications, with the ones that need you apart from the rest. */
export function groupApplications(open: ApplicationSummary[]) {
  const rest = open.filter((a) => !needsYou(a));
  const inState = (state: ApplicationState) => rest.filter((a) => a.state === state);
  return {
    needsYou: open.filter(needsYou),
    inProgress: inState("in_progress"),
    applied: inState("applied"),
    leads: inState("lead"),
  };
}

const TRACKING = /^(utm_.*|gclid|fbclid|gh_src|lever-source|lever-origin|trk|trackingId)$/i;
/** Jumps to the application form, or to some highlighted text. */
const SAME_JOB = /^#(app|apply|:~:.*)$/i;

/**
 * The same for every link to one job posting, or null without a link. Only removes what is known to
 * be tracking, because mixing up two jobs is worse than listing one twice. Saved with each
 * application, so changing this means updating the saved ones too.
 */
export function linkKey(link: string): string | null {
  if (!link) return null;
  if (!URL.canParse(link)) return link;
  const url = new URL(link);
  const host = url.host.replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  // On a LinkedIn job page, the path alone says which job it is.
  const pathIsEnough = /(^|\.)linkedin\.com$/.test(host) && /^\/jobs\/view\/./.test(path);
  const params = pathIsEnough
    ? []
    : [...url.searchParams].filter(([name]) => !TRACKING.test(name)).sort(byText);
  const query = params.length > 0 ? `?${new URLSearchParams(params)}` : "";
  // Some careers pages say which job it is after the #, so only known endings are dropped.
  const hash = pathIsEnough || SAME_JOB.test(url.hash) ? "" : url.hash;
  return host + path + query + hash;
}

const byText = (a: string[], b: string[]) => (a.join("=") < b.join("=") ? -1 : 1);

const LEGAL_ENDING = /( (inc|incorporated|llc|ltd|limited|corp|corporation|co|company|gmbh|plc))+$/;

/** A company's name without what people write differently, such as accents, dots and "Inc." */
export function companyKey(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return words.replace(LEGAL_ENDING, "").replaceAll(" ", "");
}
