import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublic, readJobLink } from "../src/server/jobLink";
import { forBlanks, withoutFilled } from "../src/shared/applications";
import { NO_DETAILS } from "../src/shared/model";

/** Stands in for every other website. Anything not listed can't be reached. */
function web(pages: Record<string, () => Response>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const page = pages[String(input)];
    if (!page) throw new TypeError("Unreachable");
    return page();
  });
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const link = "https://jobs.example.com/1";
const posting = {
  "@type": "JobPosting",
  title: "Gardener &amp; Florist",
  hiringOrganization: { name: "Acme" },
  jobLocation: { address: { addressLocality: "Leeds", addressCountry: { name: "UK" } } },
  baseSalary: { currency: "GBP", value: { minValue: 30000, maxValue: 35500, unitText: "YEAR" } },
};
const page = (data: unknown) =>
  `<title>Jobs</title><script type="application/ld+json">${JSON.stringify(data)}</script>`;
const found = {
  company: "Acme",
  role: "Gardener & Florist",
  location: "Leeds, UK",
  salary: "£30,000 to £35,500 a year",
};

describe("a page with standard job data", () => {
  it.each([
    ["on its own", posting],
    ["in a list", [{ "@type": "Organization" }, posting]],
    ["in a graph", { "@graph": [{ "@type": "WebPage" }, { ...posting, "@type": ["JobPosting"] }] }],
  ])("is read when the job is %s", async (_, data) => {
    web({ [link]: () => new Response(page({ "@type": "WebSite" }) + page(data)) });
    expect(await readJobLink(link)).toEqual(found);
  });

  it("is read even with line breaks inside its text", async () => {
    const broken = page({ ...posting, description: "One two" }).replace("One two", "One\n\ttwo");
    web({ [link]: () => new Response(broken) });
    expect(await readJobLink(link)).toEqual(found);
  });

  it("leaves out what isn't published", async () => {
    web({ [link]: () => new Response(page({ "@type": "JobPosting", title: "Baker" })) });
    expect(await readJobLink(link)).toEqual({ ...NO_DETAILS, role: "Baker" });
  });

  it.each([
    [{ jobLocationType: "TELECOMMUTE", jobLocation: [] }, { location: "Remote" }],
    [
      { jobLocation: ["A", "B", "B", "C", "D"].map((address) => ({ address })) },
      { location: "A; B; C; 1 more" },
    ],
    [
      { baseSalary: { currency: "USD", value: { value: "21.5", unitText: "HOUR" } } },
      { salary: "$21.50 an hour" },
    ],
    [{ baseSalary: { currency: "USD", value: 90000 } }, { salary: "$90,000" }],
    [{ baseSalary: { currency: "dollars", value: 90000 } }, { salary: "" }],
    [{ baseSalary: { currency: "USD", value: { minValue: 0, maxValue: 0 } } }, { salary: "" }],
    [{ title: 7, hiringOrganization: null, jobLocation: "x", baseSalary: "x" }, NO_DETAILS],
    [{ title: "x".repeat(5000) }, { role: "x".repeat(200) }],
  ])("copes with %o", async (data, expected) => {
    web({ [link]: () => new Response(page({ ...posting, ...data })) });
    expect(await readJobLink(link)).toMatchObject(expected);
  });
});

describe("job boards with their own address for a job", () => {
  const greenhouse =
    "https://boards-api.greenhouse.io/v1/boards/acme/jobs/12?pay_transparency=true";
  const job = {
    title: "Baker",
    company_name: "Acme",
    location: { name: "Leeds" },
    pay_input_ranges: [{ min_cents: 3000000, max_cents: 3500000, currency_type: "GBP" }],
  };

  it.each([
    "https://boards.greenhouse.io/acme/jobs/12?gh_jid=12",
    "https://job-boards.greenhouse.io/acme/jobs/12#app",
    "https://boards.greenhouse.io/embed/job_app?for=acme&token=12",
  ])("reads Greenhouse from %s", async (url) => {
    web({ [greenhouse]: () => Response.json(job) });
    expect(await readJobLink(url)).toEqual({
      company: "Acme",
      role: "Baker",
      location: "Leeds",
      salary: "£30,000 to £35,000",
    });
  });

  it("reads SmartRecruiters", async () => {
    web({
      "https://api.smartrecruiters.com/v1/companies/Acme/postings/34": () =>
        Response.json({ name: "Baker", company: { name: "Acme" }, location: null }),
    });
    expect(await readJobLink("https://jobs.smartrecruiters.com/Acme/34-baker")).toEqual({
      ...NO_DETAILS,
      company: "Acme",
      role: "Baker",
    });
  });

  it("finds them behind a redirect", async () => {
    web({
      [link]: () => Response.redirect("https://boards.greenhouse.io/acme/jobs/12"),
      [greenhouse]: () => Response.json(job),
    });
    expect(await readJobLink(link)).toMatchObject({ role: "Baker" });
  });
});

describe("limits", () => {
  it.each([
    "http://example.com/",
    "https://example.com:8443/",
    "https://user:secret@example.com/",
    "https://localhost/",
    "https://app.localhost/",
    "https://127.0.0.1/",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://[::1]/",
    "https://router/",
    "https://router.local/",
    "https://router.local./",
    "https://metadata.google.internal/",
    "ftp://example.com/",
  ])("refuses to visit %s", (url) => expect(isPublic(new URL(url))).toBe(false));

  it.each([
    "https://example.com/",
    "https://jobs.example.co.uk/a?b=1",
    "https://xn--bcher-kva.example/",
  ])("allows %s", (url) => expect(isPublic(new URL(url))).toBe(true));

  it("checks every address it's sent on to, and uses https from the start", async () => {
    const visits = web({ [link]: () => Response.redirect("https://192.168.1.1/admin") });
    expect(await readJobLink("http://jobs.example.com/1")).toEqual(NO_DETAILS);
    expect(visits.mock.calls.map(([url]) => String(url))).toEqual([link]);
  });

  it("gives up on endless redirects", async () => {
    const visits = web({ [link]: () => Response.redirect(link) });
    expect(await readJobLink(link)).toEqual(NO_DETAILS);
    expect(visits).toHaveBeenCalledTimes(5);
  });

  it("stops reading a page that never ends", async () => {
    let sent = 0;
    const endless = () =>
      new ReadableStream({
        pull(controller) {
          sent += 100_000;
          controller.enqueue(new Uint8Array(100_000).fill(32));
        },
      });
    web({ [link]: () => new Response(endless()) });
    expect(await readJobLink(link)).toEqual(NO_DETAILS);
    expect(sent).toBeLessThan(1_500_000);
  });

  it("stops waiting for a page that never arrives", async () => {
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 20);
      return controller.signal;
    });
    web({ [link]: () => new Response(new ReadableStream({ pull: () => new Promise(() => {}) })) });
    expect(await readJobLink(link)).toEqual(NO_DETAILS);
    expect(AbortSignal.timeout).toHaveBeenCalledWith(8000);
  });

  it.each([
    ["an error page", () => new Response(page(posting), { status: 404 })],
    ["broken data", () => new Response('<script type="application/ld+json">{"@type":</script>')],
    ["unfinished data", () => new Response('<script type="application/ld+json">{')],
    ["nothing", () => new Response(null)],
  ])("has no details from %s", async (_, answer) => {
    web({ [link]: answer });
    expect(await readJobLink(link)).toEqual(NO_DETAILS);
  });
});

it("answers over the API, and never with an error for a link that can't be read", async () => {
  web({ [link]: () => new Response(page(posting)) });
  const lookUp = (url: string) =>
    exports.default.fetch("http://localhost/api/applications/look-up", {
      method: "POST",
      body: JSON.stringify({ url }),
    });
  expect(await (await lookUp(link)).json()).toEqual(found);
  expect(await (await lookUp("https://gone.example.com/")).json()).toEqual(NO_DETAILS);
  expect((await lookUp("")).status).toBe(400);
  expect((await lookUp("javascript:alert(1)")).status).toBe(400);
});

it("only fills in blanks, and only takes back what it filled in", () => {
  const typed = { company: "Mine", role: " ", location: "", salary: "" };
  const filled = forBlanks(typed, found);
  expect(filled).toEqual({ ...found, company: "" });
  const form = { ...filled, company: "Mine", location: "York" };
  expect(withoutFilled(form, filled)).toEqual({
    company: "Mine",
    role: "",
    location: "York",
    salary: "",
  });
});
