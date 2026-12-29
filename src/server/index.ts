import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { ZodError } from "zod";
import { api } from "./api";
import { login, loginIsSetUp, signedIn } from "./login";
import { mcp } from "./mcp";
import { NotAllowed, NotFound } from "./service";
import { signInPage } from "./signInPage";

/**
 * The only addresses that answer without a login. Everything else is refused, including anything
 * added later. The first two are the login itself, and Claude's connection checks its own token.
 */
const OPEN = ["/auth/login", "/auth/callback", "/mcp"];

const app = new Hono<{ Bindings: Env }>();

/** The page may only run its own scripts and talk to its own server. */
const CONTENT_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

app.use(secureHeaders({ xFrameOptions: "DENY", referrerPolicy: "same-origin" }));
app.use(async (c, next) => {
  await next();
  // Development needs inline scripts, which this forbids.
  if (c.env.LOCAL !== "true") c.header("Content-Security-Policy", CONTENT_POLICY);
  // Nothing about you stays in a browser's cache. For the page itself, this also stops Back from
  // showing it again after signing out. Its scripts and styles hold no data, so they can be kept.
  const isPage = c.res.headers.get("Content-Type")?.startsWith("text/html");
  if (isPage || c.res.status >= 400 || /^\/(api|auth)\//.test(c.req.path)) {
    c.header("Cache-Control", "no-store");
  }
});

app.use(async (c, next) => {
  const { hostname, origin } = new URL(c.req.url);
  const local = c.env.LOCAL === "true";
  // LOCAL turns the login off, so it must never work anywhere but on this computer.
  if (local && !["localhost", "127.0.0.1"].includes(hostname)) {
    return c.json({ error: "Local mode only works on this computer." }, 503);
  }
  if (!local && !loginIsSetUp(c.env)) {
    return c.json({ error: "The login isn't set up yet." }, 503);
  }
  // Stop other websites open in the same browser from making changes here.
  const from = c.req.header("Origin");
  if (from && from !== origin) return c.json({ error: "Wrong origin" }, 403);

  if (!local) {
    if (!OPEN.includes(c.req.path) && !(await signedIn(c))) {
      return c.req.path.startsWith("/api/")
        ? c.json({ error: "You're signed out. Sign in again to continue." }, 401)
        : c.html(signInPage(), 401);
    }
  }
  await next();
});

app.get("/api/health", (c) => c.json({ ok: true }));
app.get("/api/session", (c) => c.json({ hasLogin: c.env.LOCAL !== "true" }));
app.route("/api", api);
app.all("/mcp", mcp);
app.route("/auth", login);
app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));
app.all("/auth/*", (c) => c.json({ error: "Not found" }, 404));
// Anything else is the page and its files. Copied, because the headers of the original are locked.
app.get("*", async (c) => {
  const file = await c.env.ASSETS.fetch(c.req.raw);
  return new Response(file.body, file);
});
app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
  if (error instanceof NotFound) return c.json({ error: error.message }, 404);
  if (error instanceof NotAllowed) return c.json({ error: error.message }, 409);
  if (error instanceof ZodError) {
    return c.json({ error: error.issues[0]?.message ?? "That input isn't valid." }, 400);
  }
  if (error instanceof SyntaxError) return c.json({ error: "That isn't valid JSON." }, 400);
  console.error(error);
  return c.json({ error: "Something went wrong on the server." }, 500);
});

export default app;
