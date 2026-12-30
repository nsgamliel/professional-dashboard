import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { env, exports } from "cloudflare:workers";
import { afterEach, beforeEach, expect, it } from "vitest";
import { type AiLevel, projectInput } from "../src/shared/model";
import { Dashboard } from "../src/server/service";

const you = new Dashboard(env.DB, "you");
let client: Client;

beforeEach(async () => {
  client = new Client({ name: "test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
    fetch: (url, init) => exports.default.fetch(new Request(url, init)),
    requestInit: { headers: { Authorization: `Bearer ${env.MCP_TOKEN}` } },
  });
  await client.connect(transport);
});
afterEach(() => client.close());

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const { text } = (result.content as { text: string }[])[0]!;
  return result.isError ? { error: text } : JSON.parse(text);
}
const project = async (aiLevel: AiLevel) =>
  (await you.createProject(projectInput.parse({ name: "Demo", aiLevel }))).id;

it("needs the right token", async () => {
  for (const headers of [{}, { Authorization: "Bearer wrong" }] as HeadersInit[]) {
    const res = await exports.default.fetch("http://localhost/mcp", { method: "POST", headers });
    expect(res.status).toBe(401);
  }
});

it("only takes requests it can answer right away", async () => {
  const headers = { Authorization: `Bearer ${env.MCP_TOKEN}`, Accept: "text/event-stream" };
  for (const method of ["GET", "DELETE"]) {
    const res = await exports.default.fetch("http://localhost/mcp", { method, headers });
    expect(res.status).toBe(405);
  }
});

it("offers no way to delete anything or change an AI level", async () => {
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).filter((n) => /delete|remove/.test(n))).toEqual([]);
  const update = tools.filter((t) => t.name.startsWith("update_"));
  expect(update).toHaveLength(2);
  for (const t of update) expect(t.inputSchema.properties).not.toHaveProperty("aiLevel");
});

it("runs a feature from idea to done on Autopilot", async () => {
  const project_id = await project("autopilot");
  const { id } = await call("create_feature", {
    project_id,
    title: "Search",
    checklist: ["Index"],
  });
  expect(await call("move_feature", { feature_id: id, state: "building" })).toEqual({
    error: expect.stringContaining("design decisions"),
  });
  await call("record_decision", {
    project_id,
    feature_id: id,
    title: "Use full-text search",
    decidedOn: "2026-01-02",
  });
  const built = await call("move_feature", { feature_id: id, state: "building" });
  expect(built).toMatchObject({ state: "building", court: "claude", decisions: [{ number: 1 }] });
  await call("check_item", { item_id: built.checklist[0].id });
  await call("move_feature", { feature_id: id, state: "done", note: "Search works." });
  const [latest] = (await you.feature(id)).notes;
  expect(latest).toMatchObject({ author: "claude", body: "Search works." });
});

it("hands work to the user at the Review level", async () => {
  const project_id = await project("review");
  const { id } = await call("create_feature", { project_id, title: "Search" });
  const { updatedAt: seen } = await you.feature(id);
  await you.respond(id, { answer: "approve", note: "", seen });
  await call("update_feature", { feature_id: id, noDecisions: true });
  const asked = await call("request_plan_approval", { feature_id: id, plan: "Add a search box." });
  expect(asked).toMatchObject({ court: "you", waitingOnAnswerTo: "Add a search box." });
  expect(await call("ask_user", { feature_id: id, question: "Also, blue?" })).toEqual({
    error: expect.stringContaining("hasn't answered"),
  });
  const { updatedAt } = await you.feature(id);
  await you.respond(id, { answer: "approve", note: "", seen: updatedAt });
  // A later session can still read what was approved.
  expect((await call("get_feature", { feature_id: id })).notes).toMatchObject([
    { author: "you", body: "Approved the plan." },
    { author: "claude", body: "Plan to approve: Add a search box." },
  ]);
  expect(await call("move_feature", { feature_id: id, state: "checking" })).toEqual({
    error: expect.stringContaining("how to check it"),
  });
  expect((await call("list_features", { court: "claude", project_id })).length).toBe(1);
});

it("rejects fields it doesn't know instead of ignoring them", async () => {
  const project_id = await project("autopilot");
  const result = await client.callTool({
    name: "create_feature",
    arguments: { project_id, title: "Sneaky", aiLevel: "autopilot" },
  });
  expect(result.isError).toBe(true);
  expect((await you.project(project_id)).features).toEqual([]);
});

it("shows when a suggestion was dismissed", async () => {
  const project_id = await project("review");
  const { id } = await call("create_feature", { project_id, title: "Unwanted" });
  const { updatedAt: seen } = await you.feature(id);
  await you.respond(id, { answer: "send_back", note: "", seen });
  const found = await call("get_feature", { feature_id: id });
  expect(found).toMatchObject({ archived: true, court: "nobody" });
  expect(found).not.toHaveProperty("waitingToBeAccepted");
});

it("still finds the features of a paused project when asked for it", async () => {
  const project_id = await project("autopilot");
  await call("create_feature", { project_id, title: "Later" });
  await you.updateProject(project_id, { status: "paused" });
  expect(await call("list_features", { project_id })).toMatchObject([{ projectStatus: "paused" }]);
  expect(JSON.stringify(await call("list_features"))).not.toContain("Later");
});

it("sees which jobs are here and adds leads, but changes no application", async () => {
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).filter((n) => /application|lead|search/.test(n))).toEqual([
    "find_applications",
    "add_lead",
  ]);
  const url = "https://jobs.example.com/mcp/1";
  expect(await call("find_applications")).toEqual({ activeSearch: null, applications: [] });
  expect(await call("add_lead", { url })).toEqual({
    error: expect.stringContaining("No job search is active"),
  });
  await you.startJobSearch("Spring");
  const lead = { company: "Acme", role: "Baker", url, note: "Private to the application" };
  const { id } = await call("add_lead", lead);
  expect(await call("add_lead", lead)).toEqual({
    error: expect.stringContaining("Baker at Acme"),
  });
  await you.updateApplication(id, { state: "rejected", archived: true });
  expect((await call("find_applications", { companies: ["Bakers"] })).applications).toEqual([]);
  expect(
    (await call("find_applications", { companies: ["ACME, Inc."] })).applications,
  ).toHaveLength(1);
  const listed = await call("find_applications", { urls: [`${url}?utm_source=mail`] });
  expect(listed).toMatchObject({
    activeSearch: "Spring",
    applications: [{ company: "Acme", role: "Baker", url, state: "rejected", archived: true }],
  });
  expect(JSON.stringify(listed)).not.toContain("Private");
  const applied = await client.callTool({ name: "add_lead", arguments: { url, state: "applied" } });
  expect(applied.isError).toBe(true);
});
