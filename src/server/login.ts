/** The live site's login: sign in with GitHub, for one GitHub account. */
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { randomSecret, sameSecret, sha256 } from "./secrets";
import { endAllSessions, isSignedIn, SESSION_DAYS, startSession } from "./sessions";
import { signInPage } from "./signInPage";

type C = Context<{ Bindings: Env }>;

// Browsers accept a __Host- cookie only over a secure connection and only from this exact site.
const SESSION = "__Host-session";
const ATTEMPT = "__Host-sign-in";
// Lax: other websites can link here, but requests they send don't carry the cookie.
const cookie = { httpOnly: true, secure: true, sameSite: "Lax", path: "/" } as const;

const callbackUrl = (c: C) => new URL("/auth/callback", c.req.url).href;

export const loginIsSetUp = (env: Env) =>
  Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.GITHUB_USER_ID);

export const signedIn = (c: C) => isSignedIn(c.env.DB, getCookie(c, SESSION));

export const login = new Hono<{ Bindings: Env }>()
  .get("/login", async (c) => {
    // GitHub sends `state` back, which proves this browser started the sign-in. The verifier stays
    // here until the end, so a code stolen on the way back is useless.
    const state = randomSecret();
    const verifier = randomSecret();
    setCookie(c, ATTEMPT, `${state}.${verifier}`, { ...cookie, maxAge: 10 * 60 });
    // No `scope`, so GitHub gives access to nothing but the public profile.
    const query = new URLSearchParams({
      client_id: c.env.GITHUB_CLIENT_ID,
      redirect_uri: callbackUrl(c),
      state,
      code_challenge: await sha256(verifier),
      code_challenge_method: "S256",
      allow_signup: "false",
    });
    return c.redirect(`https://github.com/login/oauth/authorize?${query}`);
  })
  .get("/callback", async (c) => {
    const [state, verifier] = getCookie(c, ATTEMPT)?.split(".") ?? [];
    // An attempt can be used once, however it ends.
    deleteCookie(c, ATTEMPT, cookie);
    const given = c.req.query("state");
    if (!state || !verifier || !given || !(await sameSecret(given, state))) {
      return refuse(c, "That sign-in expired or didn't start here. Try again.");
    }
    const code = c.req.query("code");
    if (!code) return refuse(c, "GitHub didn't confirm the sign-in. Try again.");

    const id = await githubUserId(c, code, verifier);
    if (id === null) return refuse(c, "GitHub didn't confirm the sign-in. Try again.");
    if (String(id) !== c.env.GITHUB_USER_ID) {
      return refuse(c, "That GitHub account can't open this dashboard.");
    }
    setCookie(c, SESSION, await startSession(c.env.DB), {
      ...cookie,
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });
    return c.redirect("/");
  })
  .post("/logout", async (c) => {
    await endAllSessions(c.env.DB);
    deleteCookie(c, SESSION, cookie);
    return c.redirect("/", 303);
  });

const refuse = (c: C, problem: string) => c.html(signInPage(problem), 403);

/** Asks GitHub who signed in. Its access token is used for this one question and never stored. */
async function githubUserId(c: C, code: string, verifier: string) {
  try {
    const exchange = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: c.env.GITHUB_CLIENT_ID,
        client_secret: c.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: callbackUrl(c),
        code_verifier: verifier,
      }),
    });
    // GitHub answers 200 even when it refuses, so the token itself has to be there.
    const { access_token: token } = z
      .object({ access_token: z.string().min(1) })
      .parse(await exchange.json());
    const user = await fetch("https://api.github.com/user", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "User-Agent": "professional-dashboard",
      },
    });
    if (!user.ok) return null;
    // The number never changes. A username can be given up and taken by someone else.
    return z.object({ id: z.number().int().positive() }).parse(await user.json()).id;
  } catch (error) {
    console.error("Signing in with GitHub failed:", error instanceof Error ? error.name : "");
    return null;
  }
}
