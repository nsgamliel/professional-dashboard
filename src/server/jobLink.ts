/**
 * Reads what a job board publishes about one job. The address comes from whoever pasted it, so this
 * limits where it goes, how much it reads and how long it waits. See docs/decisions/0013.
 */
import { type JobDetails, NO_DETAILS } from "../shared/model";

const MAX_BYTES = 1_000_000;
const MAX_MS = 8000;
const MAX_REDIRECTS = 4;
/** Longer than any real job's data, and short enough to read within the free plan's limit. */
const MAX_JSON = 200_000;

/** What the job board publishes, with blanks for the rest. Never fails: typing always works. */
export async function readJobLink(link: string): Promise<JobDetails> {
  try {
    return (await read(link, AbortSignal.timeout(MAX_MS))) ?? NO_DETAILS;
  } catch {
    // Unreachable, refused, too slow or not what was expected. All mean the same to the user.
    return NO_DETAILS;
  }
}

async function read(link: string, signal: AbortSignal): Promise<JobDetails | null> {
  let url = new URL(link);
  // Job boards all have https, and it proves the site is the one named.
  if (url.protocol === "http:") url.protocol = "https:";
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublic(url)) return null;
    const board = BOARDS.map((b) => b(url)).find((b) => b !== null);
    const res = await fetch(board?.api ?? url.href, {
      redirect: "manual",
      signal,
      headers: {
        Accept: board ? "application/json" : "text/html",
        "User-Agent": "Mozilla/5.0 (compatible; job-link-reader)",
      },
    });
    const next = res.headers.get("Location");
    if (res.status >= 300 && res.status < 400 && next) {
      await res.body?.cancel();
      url = new URL(next, board?.api ?? url);
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const text = await readText(res, signal);
    return board ? board.details(JSON.parse(text)) : fromPage(text);
  }
  return null;
}

/** Only ordinary public websites: no numeric addresses, other ports, or names for a home network. */
export function isPublic(url: URL): boolean {
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    /\.[a-z][a-z0-9-]*\.?$/.test(url.hostname) &&
    !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|arpa)\.?$/.test(url.hostname)
  );
}

/** Stops at the size limit, and keeps what it has. */
async function readText(res: Response, signal: AbortSignal): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const stop = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop);
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  signal.removeEventListener("abort", stop);
  signal.throwIfAborted();
  if (size >= MAX_BYTES) stop();
  return text;
}

// Everything below reads data from other sites, so nothing about its shape is taken for granted.

type Data = Record<string, unknown>;
const isData = (x: unknown): x is Data => typeof x === "object" && x !== null && !Array.isArray(x);
const data = (x: unknown): Data => (isData(x) ? x : {});
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined ? [] : [x]);

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  "#39": "'",
  "#x27": "'",
  apos: "'",
  nbsp: " ",
};
function clean(x: unknown): string {
  if (typeof x !== "string") return "";
  return x
    .slice(0, 1000)
    .replace(/&(amp|quot|#39|#x27|apos|nbsp);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200)
    .trim();
}
const joined = (parts: unknown[]) =>
  [...new Set(parts.map(clean))].filter((part) => part !== "").join(", ");

interface Board {
  /** The public address for one job. */
  api: string;
  details: (answer: unknown) => JobDetails;
}

/** Job boards whose pages lack standard job data, but that publish each job at another address. */
const BOARDS: ((url: URL) => Board | null)[] = [
  function greenhouse(url) {
    const host = /^(?:job-)?boards(\.eu)?\.greenhouse\.io$/.exec(url.hostname);
    if (!host) return null;
    const [, board, id] = /^\/([\w-]+)\/jobs\/(\d+)/.exec(url.pathname) ?? [
      null,
      url.searchParams.get("for"),
      url.searchParams.get("token"),
    ];
    if (!board || !id || !/^[\w-]+$/.test(board) || !/^\d+$/.test(id)) return null;
    return {
      api: `https://boards-api${host[1] ?? ""}.greenhouse.io/v1/boards/${board}/jobs/${id}?pay_transparency=true`,
      details(answer) {
        const job = data(answer);
        const pay = data(list(job.pay_input_ranges)[0]);
        return {
          company: clean(job.company_name),
          role: clean(job.title),
          location: clean(data(job.location).name),
          salary: salaryText(
            pay.currency_type,
            Number(pay.min_cents) / 100,
            Number(pay.max_cents) / 100,
          ),
        };
      },
    };
  },
  function smartRecruiters(url) {
    if (url.hostname !== "jobs.smartrecruiters.com") return null;
    const [, company, id] = /^\/([\w-]+)\/(\d+)/.exec(url.pathname) ?? [];
    if (!company || !id) return null;
    return {
      api: `https://api.smartrecruiters.com/v1/companies/${company}/postings/${id}`,
      details(answer) {
        const job = data(answer);
        return {
          company: clean(data(job.company).name),
          role: clean(job.name),
          location: clean(data(job.location).fullLocation),
          salary: "",
        };
      },
    };
  },
];

/** The job in a page's standard job data (https://schema.org/JobPosting), if it has any. */
function fromPage(html: string): JobDetails | null {
  let at = 0;
  while ((at = html.indexOf("application/ld+json", at)) !== -1) {
    const start = html.indexOf(">", at) + 1;
    const end = start === 0 ? -1 : html.indexOf("</script", start);
    if (end === -1) return null;
    at = end;
    if (end - start > MAX_JSON) continue;
    const job = findPosting(parse(html.slice(start, end)));
    if (job) return fromPosting(job);
  }
  return null;
}

function parse(json: string): unknown {
  // Some sites leave line breaks inside the text, which JSON doesn't allow.
  for (const text of [json, json.replace(/[\r\n\t]/g, " ")]) {
    try {
      return JSON.parse(text);
    } catch {
      // Try the next one.
    }
  }
  return null;
}

function findPosting(found: unknown): Data | undefined {
  return list(found)
    .flatMap((x) => [x, ...list(data(x)["@graph"])])
    .filter(isData)
    .find((x) => list(x["@type"]).includes("JobPosting"));
}

const UNITS: Record<string, string> = {
  HOUR: " an hour",
  DAY: " a day",
  WEEK: " a week",
  MONTH: " a month",
  YEAR: " a year",
};

function fromPosting(job: Data): JobDetails {
  const { hiringOrganization: org, baseSalary } = job;
  const places = list(job.jobLocation).map(placeName);
  if (list(job.jobLocationType).includes("TELECOMMUTE")) places.unshift("Remote");
  const salary = data(baseSalary);
  const amount = isData(salary.value) ? salary.value : { value: salary.value };
  return {
    company: clean(isData(org) ? org.name : org),
    role: clean(job.title),
    location: joinPlaces(places),
    salary: salaryText(
      salary.currency ?? amount.currency,
      Number(amount.minValue ?? amount.value),
      Number(amount.maxValue ?? amount.value),
      UNITS[String(amount.unitText).toUpperCase()],
    ),
  };
}

function placeName(place: unknown): string {
  const { address, name } = data(place);
  if (!isData(address)) return clean(address) || clean(name);
  const country = address.addressCountry;
  return joined([
    address.addressLocality,
    address.addressRegion,
    isData(country) ? country.name : country,
  ]);
}

function joinPlaces(all: string[]): string {
  const places = [...new Set(all)].filter((place) => place !== "");
  const more = places.length > 3 ? `; ${places.length - 3} more` : "";
  return places.slice(0, 3).join("; ").slice(0, 180) + more;
}

const money = (currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    trailingZeroDisplay: "stripIfInteger",
  });
// The first use is slow. Done here, it counts as starting up instead of against a request's 10 ms.
money("USD").format(1);

function salaryText(currency: unknown, min: number, max: number, unit = ""): string {
  const amounts = [...new Set([min, max])].filter((n) => Number.isFinite(n) && n > 0);
  if (amounts.length === 0 || !/^[A-Z]{3}$/.test(String(currency))) return "";
  const format = money(String(currency));
  return amounts.map((n) => format.format(n)).join(" to ") + unit;
}
