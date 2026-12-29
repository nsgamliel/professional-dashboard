import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/server/index";
import { sha256 } from "../src/server/secrets";
import { SESSION_DAYS } from "../src/server/sessions";

const site = "https://dashboard.example";
const OWNER = 1234567;

const live = {
  ...env,
  LOCAL: undefined as unknown as string,
  GITHUB_CLIENT_ID: "client-id",
  GITHUB_CLIENT_SECRET: "client-secret",
  GITHUB_USER_ID: String(OWNER),
  ASSETS: {
    fetch: async () => new Response("the page", { headers: { "Content-Type": "text/html" } }),
  } as unknown as Fetcher,
};

const visit = (path: string, init: RequestInit = {}, bindings: Env = live) =>
  app.request(`${site}${path}`, init, bindings);
const withCookie = (cookie: string) => ({ headers: { Cookie: cookie } });

/** The cookies an answer sets, by name, with everything after the name. */
function cookies(res: Response) {
  return Object.fromEntries(
    res.headers.getSetCookie().map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)];
    }),
  );
}
const value = (line: string | undefined) => line?.split(";")[0] ?? "";

/** Stands in for GitHub. Only the sign-in talks to other servers. */
const github = vi.fn<(url: string, init: RequestInit) => Response>();
function githubSays(user: unknown, token: unknown = { access_token: "gho_test" }) {
  github.mockImplementation((url) => {
    if (url === "https://github.com/login/oauth/access_token") return Response.json(token);
    if (url === "https://api.github.com/user") return Response.json(user);
    throw new Error(`Unexpected request to ${url}`);
  });
}

beforeEach(() => {
  github.mockReset();
  githubSays({ id: OWNER, login: "owner" });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => github(url, init));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function start() {
  const res = await visit("/auth/login");
  const to = new URL(res.headers.get("Location")!);
  return { res, to, state: to.searchParams.get("state")!, attempt: value(cookies(res)[ATTEMPT]) };
}
const SESSION = "__Host-session";
const ATTEMPT = "__Host-sign-in";

const finish = (state: string, attempt: string, code = "code") =>
  visit(`/auth/callback?code=${code}&state=${state}`, withCookie(`${ATTEMPT}=${attempt}`));

async function signIn() {
  const { state, attempt } = await start();
  const res = await finish(state, attempt);
  expect(res.status).toBe(302);
  return `${SESSION}=${value(cookies(res)[SESSION])}`;
}

async function expectRefused(res: Response) {
  expect(res.status).toBe(403);
  expect(cookies(res)[SESSION]).toBeUndefined();
  const { count } = (await env.DB.prepare("select count(*) as count from login_sessions").first<{
    count: number;
  }>())!;
  expect(count).toBe(0);
}

beforeEach(() => env.DB.prepare("delete from login_sessions").run());

describe("without signing in", () => {
  it.each([
    ["GET", "/api/projects"],
    ["POST", "/api/projects"],
    ["GET", "/api/latest-change"],
    ["GET", "/api/health"],
    ["GET", "/api/session"],
    ["GET", "/api/added-later"],
    ["DELETE", "/api/checklist/1"],
  ])("the API refuses %s %s", async (method, path) => {
    const res = await visit(path, { method });
    expect(res.status).toBe(401);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it.each([
    "/",
    "/home/today",
    "/assets/index.js",
    "/added-later",
    "/api",
    "/auth/logout",
    // Attempts to look like one of the open addresses.
    "/auth/login/",
    "/auth/callback/x",
    "/mcp/",
    "/MCP",
    "//mcp",
    "/%6dcp/../api/projects",
    "/mcp/../api/projects",
    "/auth/login/%2e%2e/%2e%2e/home",
  ])("%s shows no page, file or data", async (path) => {
    const res = await visit(path);
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain("the page");
  });

  it("refuses every method, for data and for the page", async () => {
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "PROPFIND"]) {
      for (const path of ["/api/projects", "/api/projects/1", "/api/list/order", "/home/today"]) {
        expect((await visit(path, { method })).status, `${method} ${path}`).toBe(401);
      }
    }
  });

  it("offers the sign-in instead of the page", async () => {
    expect(await (await visit("/")).text()).toContain("Sign in with GitHub");
  });

  it("nobody can sign you out", async () => {
    const session = await signIn();
    expect((await visit("/auth/logout", { method: "POST" })).status).toBe(401);
    expect((await visit("/api/projects", withCookie(session))).status).toBe(200);
  });
});

describe("signing in", () => {
  it("sends you to GitHub, asking for no access", async () => {
    const { res, to, state, attempt } = await start();
    expect(res.status).toBe(302);
    expect(to.origin + to.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(to.searchParams.has("scope")).toBe(false);
    expect(to.searchParams.get("redirect_uri")).toBe(`${site}/auth/callback`);
    const [kept, verifier] = attempt.split(".");
    expect(kept).toBe(state);
    expect(state.length).toBeGreaterThanOrEqual(43);
    // GitHub gets only the hash of the verifier.
    expect(to.searchParams.get("code_challenge")).toBe(await sha256(verifier!));
    expect(to.href).not.toContain(verifier);
    expect(to.href).not.toContain("client-secret");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(cookies(res)[ATTEMPT]).toContain("Max-Age=600");
  });

  it("lets the owner in, and opens both the page and the API", async () => {
    const { state, attempt } = await start();
    const res = await finish(state, attempt, "the-code");
    expect(res.headers.get("Location")).toBe("/");
    const exchange = github.mock.calls[0]![1].body as URLSearchParams;
    expect(exchange.get("code")).toBe("the-code");
    expect(exchange.get("redirect_uri")).toBe(`${site}/auth/callback`);
    expect(exchange.get("code_verifier")).toBe(attempt.split(".")[1]);

    const session = `${SESSION}=${value(cookies(res)[SESSION])}`;
    const page = await visit("/home/today", withCookie(session));
    expect(await page.text()).toBe("the page");
    expect(page.headers.get("Cache-Control")).toBe("no-store");
    const projects = await visit("/api/projects", withCookie(session));
    expect(projects.status).toBe(200);
    expect(projects.headers.get("Cache-Control")).toBe("no-store");
  });

  it("protects the cookies", async () => {
    const { res: started, state, attempt } = await start();
    const done = await finish(state, attempt);
    for (const line of [cookies(started)[ATTEMPT]!, cookies(done)[SESSION]!]) {
      for (const rule of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"]) {
        expect(line).toContain(rule);
      }
      expect(line).not.toContain("Domain");
    }
    // Used up, so the same attempt can't be sent twice.
    expect(cookies(done)[ATTEMPT]).toContain("Max-Age=0");
  });

  it("keeps neither the cookie's secret nor GitHub's token in the database", async () => {
    const secret = (await signIn()).split("=")[1]!;
    const { results } = await env.DB.prepare("select * from login_sessions").all();
    expect(results).toHaveLength(1);
    expect(JSON.stringify(results)).not.toContain(secret);
    expect(JSON.stringify(results)).not.toContain("gho_test");
  });
});

describe("the wrong person", () => {
  it("is refused, even with a real GitHub account", async () => {
    githubSays({ id: 7654321, login: "stranger" });
    const { state, attempt } = await start();
    const res = await finish(state, attempt);
    await expectRefused(res);
    expect(await res.text()).toContain("GitHub account can");
  });

  it("is refused after taking over the owner's old username", async () => {
    githubSays({ id: 7654321, login: "owner" });
    const { state, attempt } = await start();
    await expectRefused(await finish(state, attempt));
  });

  it.each([
    ["text instead of a number", { id: String(OWNER) }],
    ["a list", { id: [OWNER] }],
    ["nothing", {}],
    ["a number that only starts the same", { id: Number(`${OWNER}0`) }],
  ])("is refused when GitHub's answer has %s for the ID", async (_, user) => {
    githubSays(user);
    const { state, attempt } = await start();
    await expectRefused(await finish(state, attempt));
  });
});

describe("a faked sign-in", () => {
  it("is refused when it didn't start in this browser", async () => {
    const { state } = await start();
    await expectRefused(await visit(`/auth/callback?code=code&state=${state}`));
    expect(github).not.toHaveBeenCalled();
  });

  it("is refused when the state belongs to another attempt", async () => {
    const [mine, theirs] = [await start(), await start()];
    await expectRefused(await finish(theirs.state, mine.attempt));
    expect(github).not.toHaveBeenCalled();
  });

  it.each(["", ".", "only-state", ".only-verifier"])(
    "is refused with a damaged attempt cookie: '%s'",
    async (attempt) => {
      await expectRefused(await finish(attempt.split(".")[0]!, attempt));
      expect(github).not.toHaveBeenCalled();
    },
  );

  it("is refused without a code, as when you press Cancel at GitHub", async () => {
    const { state, attempt } = await start();
    const path = `/auth/callback?error=access_denied&state=${state}`;
    await expectRefused(await visit(path, withCookie(`${ATTEMPT}=${attempt}`)));
    expect(github).not.toHaveBeenCalled();
  });

  it("is refused when GitHub rejects the code", async () => {
    // GitHub really does answer this with status 200.
    githubSays({ id: OWNER }, { error: "bad_verification_code" });
    const { state, attempt } = await start();
    await expectRefused(await finish(state, attempt));
  });

  it("is refused when GitHub is down or answers nonsense", async () => {
    for (const answer of [
      () => new Response("Unavailable", { status: 503 }),
      () => {
        throw new TypeError("network");
      },
    ]) {
      github.mockImplementation(answer);
      const { state, attempt } = await start();
      await expectRefused(await finish(state, attempt));
    }
  });

  it("is refused when GitHub won't say who it is, whatever the answer contains", async () => {
    github.mockImplementation((url) =>
      url.includes("access_token")
        ? Response.json({ access_token: "gho_test" })
        : Response.json({ id: OWNER }, { status: 401 }),
    );
    const { state, attempt } = await start();
    await expectRefused(await finish(state, attempt));
  });

  it("can't be made by inventing a session cookie", async () => {
    await signIn();
    const { secret_hash } = (await env.DB.prepare("select secret_hash from login_sessions").first<{
      secret_hash: string;
    }>())!;
    // The last one is what someone would have after stealing a copy of the database.
    for (const fake of ["", "x", "' or 1=1 --", secret_hash]) {
      const res = await visit(
        "/api/projects",
        withCookie(`${SESSION}=${encodeURIComponent(fake)}`),
      );
      expect(res.status).toBe(401);
    }
  });
});

describe("a session", () => {
  const later = (days: number) => Date.now() + days * 24 * 60 * 60 * 1000;

  it("ends after its time is up, even if the browser keeps the cookie", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const session = await signIn();
    vi.setSystemTime(later(SESSION_DAYS) - 60_000);
    expect((await visit("/api/projects", withCookie(session))).status).toBe(200);
    vi.setSystemTime(Date.now() + 2 * 60_000);
    expect((await visit("/api/projects", withCookie(session))).status).toBe(401);
    expect((await visit("/", withCookie(session))).status).toBe(401);
  });

  it("is cleaned up once it has ended", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signIn();
    vi.setSystemTime(later(SESSION_DAYS + 1));
    await signIn();
    const { results } = await env.DB.prepare("select * from login_sessions").all();
    expect(results).toHaveLength(1);
  });

  it("ends on every device when you sign out", async () => {
    const [phone, laptop] = [await signIn(), await signIn()];
    const res = await visit("/auth/logout", { method: "POST", headers: { Cookie: laptop } });
    expect(res.status).toBe(303);
    expect(cookies(res)[SESSION]).toContain("Max-Age=0");
    for (const session of [phone, laptop]) {
      expect((await visit("/api/projects", withCookie(session))).status).toBe(401);
    }
  });

  it("can't be used by another website", async () => {
    const session = await signIn();
    for (const path of ["/api/projects", "/auth/logout"]) {
      // Browsers send "null" for some hidden sources, such as a sandboxed frame.
      for (const Origin of ["https://evil.example", "null"]) {
        const res = await visit(path, { method: "POST", headers: { Cookie: session, Origin } });
        expect(res.status).toBe(403);
      }
    }
    expect((await visit("/api/projects", withCookie(session))).status).toBe(200);
  });
});

describe("Claude's connection on the live site", () => {
  const list = (headers: Record<string, string>) =>
    visit("/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });

  it("needs its token, not your login", async () => {
    expect((await list({ Authorization: "Bearer test-token" })).status).toBe(200);
    expect((await list({})).status).toBe(401);
    expect((await list({ Authorization: "Bearer wrong" })).status).toBe(401);
    expect((await list({ Cookie: await signIn() })).status).toBe(401);
  });

  it("can't use the page's API with its token", async () => {
    const res = await visit("/api/projects", { headers: { Authorization: "Bearer test-token" } });
    expect(res.status).toBe(401);
  });
});

describe("a wrong setup", () => {
  it.each(["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_USER_ID"] as const)(
    "refuses everyone when %s is missing",
    async (name) => {
      const session = await signIn();
      for (const missing of [undefined as unknown as string, ""]) {
        for (const path of ["/", "/api/projects", "/auth/login", "/mcp"]) {
          const res = await visit(path, withCookie(session), { ...live, [name]: missing });
          expect(res.status).toBe(503);
        }
      }
    },
  );

  it("refuses everyone if local mode is turned on for the live site", async () => {
    expect((await visit("/api/projects", {}, { ...live, LOCAL: "true" })).status).toBe(503);
  });
});

it("only allows the page's own scripts, and no other site can frame it", async () => {
  for (const res of [await visit("/"), await visit("/", withCookie(await signIn()))]) {
    const policy = res.headers.get("Content-Security-Policy");
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/script-src/);
  }
});
