import { env, exports } from "cloudflare:workers";
import { expect, it } from "vitest";
import app from "../src/server/index";

const base = "http://localhost";
const send = (path: string, method = "GET", body?: unknown, headers = {}) =>
  exports.default.fetch(`${base}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

it("creates a project and a feature, then reads them back", async () => {
  const project = await (await send("/projects", "POST", { name: "Demo" })).json<{ id: number }>();
  const created = await send(`/projects/${project.id}/features`, "POST", { title: "First" });
  expect(created.status).toBe(201);
  const read = await (await send(`/projects/${project.id}`)).json<{ features: unknown[] }>();
  expect(read.features).toMatchObject([{ title: "First", number: 1, createdBy: "you" }]);
});

it("explains bad input", async () => {
  const res = await send("/projects", "POST", { name: " " });
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "Give it a title" });
  expect(
    (await send("/projects", "POST", { name: "x", repoUrl: "javascript:alert(1)" })).status,
  ).toBe(400);
  expect((await send("/projects/99999")).status).toBe(404);
  expect((await send("/projects/abc")).status).toBe(400);
});

it("refuses changes from other websites", async () => {
  const res = await send("/projects", "POST", { name: "x" }, { Origin: "https://evil.example" });
  expect(res.status).toBe(403);
});

it("refuses to turn the login off anywhere but on this computer", async () => {
  expect((await app.request("https://dashboard.example/api/projects", {}, env)).status).toBe(503);
});

it("adds, changes and lists applications", async () => {
  const added = await send("/applications", "POST", { company: "Acme" });
  expect(added.status).toBe(201);
  const { id } = await added.json<{ id: number }>();
  await send(`/applications/${id}/notes`, "POST", { body: "Hello" });
  expect(await (await send("/applications")).json()).toMatchObject([{ id, latestNote: "Hello" }]);
  await send(`/applications/${id}`, "PATCH", { state: "withdrew" });
  expect(await (await send("/applications")).json()).toEqual([]);
  expect(await (await send("/applications/finished")).json()).toMatchObject([{ id }]);
  expect((await send("/applications", "POST", {})).status).toBe(409);
  expect((await send("/applications", "POST", { url: "javascript:alert(1)" })).status).toBe(400);
  expect((await send(`/applications/${id}`, "PATCH", { state: "closed" })).status).toBe(400);
});
