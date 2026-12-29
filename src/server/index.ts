import { Hono } from "hono";
import { ZodError } from "zod";
import { api } from "./api";
import { mcp } from "./mcp";
import { NotAllowed, NotFound } from "./service";

const app = new Hono<{ Bindings: Env }>();

app.use("*", async (c, next) => {
  // There is no login yet, so refuse to answer anywhere but on this computer.
  const { hostname, origin } = new URL(c.req.url);
  if (c.env.LOCAL !== "true" || !["localhost", "127.0.0.1"].includes(hostname)) {
    return c.json({ error: "This app only runs locally until its login is set up." }, 503);
  }
  // Stop other websites open in the same browser from making changes here.
  const from = c.req.header("Origin");
  if (from && from !== origin) return c.json({ error: "Wrong origin" }, 403);
  await next();
});

app.get("/api/health", (c) => c.json({ ok: true }));
app.route("/api", api);
app.all("/mcp", mcp);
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
