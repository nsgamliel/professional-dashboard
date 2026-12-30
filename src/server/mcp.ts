/** Claude's connection. Every action here is recorded as Claude's and follows the AI levels. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ListToolsRequestSchema, type ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { Context } from "hono";
import { z } from "zod";
import {
  AI_LEVELS,
  applicationInput,
  checklistInput,
  decisionInput,
  type FeatureDetail,
  type FeatureSummary,
  featureInput,
  featurePatch,
  jobLinkInput,
  noteInput,
  projectInput,
  projectPatch,
  STATES,
} from "../shared/model";
import { courtOf, levelOf } from "../shared/rules";
import { sameSecret } from "./secrets";
import { Dashboard, NotAllowed, NotFound } from "./service";

const INSTRUCTIONS = `The user's dashboard of projects, features and job applications. Keep it current as you work, because the user follows progress here.

Each feature has an AI level that decides who does what:
- mine: the user builds it. You can only add notes, ask questions and suggest features.
- learn and review: you plan it, call request_plan_approval, build it once approved, then move it to checking with a note on what changed and how to check it. The user marks it done.
- autopilot: you run it from idea to done.

States go idea, planning, ready, building, checking, done. Before a feature leaves planning, record or link its significant design decisions, or set noDecisions to true.
When you need something from the user, use ask_user. That puts the feature in their court.
Job applications are the user's. You can check which jobs are already there and add new leads while a job search is active, but only the user changes them.

A refused change says why. Don't work around it; tell the user or ask them.`;

const project_id = z.number().int().positive();
const feature_id = z.number().int().positive().describe("The feature's id, not its number");

const READ: ToolAnnotations = { readOnlyHint: true, openWorldHint: false };
const WRITE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

function brief(f: FeatureSummary) {
  return {
    id: f.id,
    number: f.number,
    title: f.title,
    project: f.projectName,
    state: f.state,
    level: levelOf(f),
    court: courtOf(f),
    priority: f.priority,
    size: f.size,
    ...(f.projectStatus !== "active" && { projectStatus: f.projectStatus }),
    ...(f.archivedAt && { archived: true }),
    ...(f.suggested && !f.archivedAt && { waitingToBeAccepted: true }),
    ...(f.ask && { waitingOnAnswerTo: f.ask }),
  };
}

function full(f: FeatureDetail) {
  return {
    ...brief(f),
    projectId: f.projectId,
    description: f.description,
    doneWhen: f.doneWhen,
    branch: f.branch,
    prUrl: f.prUrl,
    noDecisions: f.noDecisions,
    checklist: f.checklist.map(({ id, text, done }) => ({ id, text, done })),
    decisions: f.decisions.map(({ number, title, status, url }) => ({
      number,
      title,
      status,
      url,
    })),
    notes: f.notes.map(({ author, body, createdAt }) => ({ author, body, createdAt })),
  };
}

interface Tool {
  name: string;
  description: string;
  annotations: ToolAnnotations;
  schema: z.ZodObject;
  run: (dashboard: Dashboard, input: never) => Promise<unknown>;
}
const TOOLS: Tool[] = [];

function tool<Shape extends z.ZodRawShape>(
  name: string,
  annotations: ToolAnnotations,
  description: string,
  shape: Shape,
  run: (dashboard: Dashboard, input: z.output<z.ZodObject<Shape>>) => Promise<unknown>,
) {
  // Unknown fields are refused, so a misspelled one can't be silently ignored.
  TOOLS.push({ name, description, annotations, schema: z.strictObject(shape), run });
}

tool("list_projects", READ, "List all projects.", {}, (d) => d.projects());

tool(
  "get_project",
  READ,
  "Get one project with its features and design decisions.",
  { project_id },
  async (d, i) => {
    const { features, ...project } = await d.project(i.project_id);
    return { ...project, features: features.map(brief) };
  },
);

tool(
  "list_features",
  READ,
  "List features that aren't archived. Covers all active projects, or give project_id for one project whatever its status. Can be narrowed by court or state. Use court 'claude' to find what you can work on.",
  {
    court: z.enum(["you", "claude"]).optional().describe("'you' means the user"),
    state: z.enum(STATES).optional(),
    project_id: project_id.optional(),
  },
  async (d, i) =>
    (await d.features())
      .filter(
        (f) =>
          (i.project_id || f.projectStatus === "active") &&
          (!i.court || courtOf(f) === i.court) &&
          (!i.state || f.state === i.state) &&
          (!i.project_id || f.projectId === i.project_id),
      )
      .map(brief),
);

tool(
  "get_feature",
  READ,
  "Get everything about one feature, including notes from the user.",
  { feature_id },
  async (d, i) => full(await d.feature(i.feature_id)),
);

tool(
  "create_project",
  WRITE,
  "Add a project. Only when the user asked for it. Only they can put it on Autopilot.",
  {
    name: projectInput.shape.name,
    goal: projectInput.shape.goal,
    repoUrl: projectInput.shape.repoUrl,
    aiLevel: z.enum(AI_LEVELS).default("review"),
  },
  (d, i) => d.createProject({ ...i, status: "active" }),
);

tool(
  "update_project",
  WRITE,
  "Change a project's name, goal, status or repo link.",
  { project_id, ...projectPatch.omit({ aiLevel: true }).shape },
  (d, { project_id: id, ...patch }) => d.updateProject(id, patch),
);

tool(
  "create_feature",
  WRITE,
  "Add a feature. Outside Autopilot projects it's a suggestion until the user accepts it.",
  {
    project_id,
    ...featureInput.omit({ aiLevel: true, state: true }).shape,
    state: z.enum(["idea", "planning"]).default("idea"),
  },
  async (d, { project_id: id, ...input }) =>
    full(await d.createFeature(id, { ...input, aiLevel: null })),
);

tool(
  "update_feature",
  WRITE,
  "Change a feature's details. Set noDecisions to true when its plan has no significant design decisions.",
  { feature_id, ...featurePatch.omit({ aiLevel: true, state: true, archived: true }).shape },
  async (d, { feature_id: id, ...patch }) => full(await d.updateFeature(id, patch)),
);

tool(
  "move_feature",
  WRITE,
  "Move a feature to another state, with a note for the user. When moving to checking, the note says what changed and how to check it.",
  { feature_id, state: z.enum(STATES), note: z.string().trim().max(20_000).optional() },
  async (d, i) => {
    const before = await d.feature(i.feature_id);
    if (i.state === "checking" && !i.note && levelOf(before) !== "autopilot") {
      throw new NotAllowed("Add a note that says what changed and how to check it.");
    }
    return full(await d.updateFeature(i.feature_id, { state: i.state }, i.note));
  },
);

tool(
  "archive_feature",
  WRITE,
  "Take a feature off the board without finishing it. Autopilot only. Say why in the note.",
  { feature_id, note: noteInput.shape.body },
  async (d, i) => full(await d.updateFeature(i.feature_id, { archived: true }, i.note)),
);

tool(
  "add_note",
  WRITE,
  "Add a dated note to a feature.",
  { feature_id, note: noteInput.shape.body },
  async (d, i) => full(await d.addNote(i.feature_id, i.note)),
);

tool(
  "add_checklist_item",
  WRITE,
  "Add an item to a feature's checklist.",
  { feature_id, text: checklistInput.shape.text },
  async (d, i) => full(await d.addChecklistItem(i.feature_id, i.text)),
);

tool(
  "check_item",
  WRITE,
  "Check or uncheck a checklist item.",
  { item_id: z.number().int().positive(), done: z.boolean().default(true) },
  async (d, i) => full(await d.updateChecklistItem(i.item_id, { done: i.done })),
);

tool(
  "ask_user",
  WRITE,
  "Ask the user a question about a feature. It moves to their court until they answer. The question and the answer are both kept as notes. One request can be open at a time.",
  { feature_id, question: noteInput.shape.body },
  async (d, i) => full(await d.ask(i.feature_id, "question", i.question)),
);

tool(
  "request_plan_approval",
  WRITE,
  "Ask the user to approve a feature's plan. For features in planning at the learn and review levels.",
  { feature_id, plan: noteInput.shape.body.describe("A short plan in plain words") },
  async (d, i) => full(await d.ask(i.feature_id, "approval", i.plan)),
);

tool(
  "record_decision",
  WRITE,
  "Add a significant design decision to a project's log. The full record is a file in the project's repo; link to it with url.",
  { project_id, feature_id: feature_id.optional(), ...decisionInput.shape },
  (d, { project_id: id, feature_id: featureId, ...input }) =>
    d.recordDecision(id, input, featureId),
);

tool(
  "link_decision",
  WRITE,
  "Link a feature to a decision already in its project's log.",
  { feature_id, decision_number: z.number().int().positive() },
  async (d, i) => full(await d.linkDecision(i.feature_id, i.decision_number)),
);

const MAX_LOOKUPS = 50;
tool(
  "find_applications",
  READ,
  "Check which jobs the user has already seen, by company and by link, including closed and archived ones. Do this before adding leads: a job that's already here shouldn't be added again, whatever its state. Company names match loosely, so compare the roles. Also names the active job search. Without one, leads can't be added.",
  {
    companies: z.array(applicationInput.shape.company).max(MAX_LOOKUPS).default([]),
    urls: z.array(jobLinkInput.shape.url).max(MAX_LOOKUPS).default([]),
  },
  async (d, { companies, urls }) => {
    const [search, seen] = await Promise.all([d.activeSearch(), d.seenJobs(companies, urls)]);
    return {
      activeSearch: search?.name ?? null,
      applications: seen.map((a) => ({
        company: a.company,
        role: a.role,
        location: a.location,
        url: a.url,
        state: a.state,
        added: a.createdAt.slice(0, 10),
        ...(a.archivedAt && { archived: true }),
      })),
    };
  },
);

tool(
  "add_lead",
  WRITE,
  "Add a job to the active job search as a new lead. A link that's already here is refused, even from a closed or archived application. Leave out what the posting doesn't say.",
  {
    ...applicationInput.omit({ state: true }).shape,
    url: jobLinkInput.shape.url.describe("The posting's own link"),
    salary: applicationInput.shape.salary.describe("As the posting writes it"),
    note: noteInput.shape.body.optional().describe("Why it fits, in a line or two"),
  },
  async (d, { note, ...input }) => {
    const { id, company, role } = await d.createApplication({ ...input, state: "lead" }, note);
    return { id, company, role, added: true };
  },
);

/*
 * The free plan allows 10 ms of computing per request. Everything that is the same for every request
 * is prepared here, once, when the Worker starts.
 */
const TOOL_LIST = {
  tools: TOOLS.map(({ name, description, annotations, schema }) => ({
    name,
    description,
    inputSchema: z.toJSONSchema(schema, { target: "draft-7", io: "input" }),
    annotations,
  })),
};
// For asking the client to fill in forms, which this server never does. The default is slow to create.
const jsonSchemaValidator = {
  getValidator() {
    throw new Error("This server doesn't ask for forms.");
  },
};

function buildServer(dashboard: Dashboard) {
  const server = new McpServer(
    { name: "dashboard", version: "1.0.0" },
    { instructions: INSTRUCTIONS, jsonSchemaValidator },
  );
  for (const { name, description, annotations, schema, run } of TOOLS) {
    server.registerTool(name, { description, inputSchema: schema, annotations }, async (input) => {
      try {
        const result = await run(dashboard, input as never);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      } catch (error) {
        if (!(error instanceof NotAllowed || error instanceof NotFound)) {
          console.error(error);
          throw new Error("Something went wrong in the dashboard.", { cause: error });
        }
        return { isError: true, content: [{ type: "text" as const, text: error.message }] };
      }
    });
  }
  // The library would work out the same list again every time.
  server.server.setRequestHandler(ListToolsRequestSchema, () => TOOL_LIST);
  return server;
}

export async function mcp(c: Context<{ Bindings: Env }>) {
  const token = c.req.header("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!c.env.MCP_TOKEN || !token || !(await sameSecret(token, c.env.MCP_TOKEN))) {
    return c.json({ error: "Missing or wrong token" }, 401);
  }
  // Each request stands alone. A GET would hold a connection open for messages that never come.
  if (c.req.method !== "POST") {
    return c.json({ error: "Only POST works here" }, 405, { Allow: "POST" });
  }
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = buildServer(new Dashboard(c.env.DB, "claude"));
  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
}
