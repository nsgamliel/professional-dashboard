/** The API the interface uses. Everything done here is recorded as you. */
import { type Context, Hono } from "hono";
import { z } from "zod";
import {
  applicationInput,
  applicationPatch,
  checklistInput,
  checklistPatch,
  decisionInput,
  featureInput,
  featurePatch,
  jobLinkInput,
  jobSearchInput,
  jobSearchPatch,
  listItemInput,
  listItemPatch,
  listOrderInput,
  noteInput,
  projectInput,
  projectPatch,
  respondInput,
} from "../shared/model";
import { readJobLink } from "./jobLink";
import { Dashboard } from "./service";

type C = Context<{ Bindings: Env }>;
const idSchema = z.coerce.number().int().positive();

const you = (c: C) => new Dashboard(c.env.DB, "you");
const id = (c: C, name = "id") => idSchema.parse(c.req.param(name));
/** The day it is for you. The server doesn't know your time zone. */
const today = (c: C) => listItemInput.shape.day.parse(c.req.query("today"));
const body = async <T extends z.ZodType>(c: C, schema: T): Promise<z.output<T>> =>
  schema.parse(await c.req.json());

export const api = new Hono<{ Bindings: Env }>()
  .get("/latest-change", async (c) => c.json(await you(c).latestChange()))
  .get("/projects", async (c) => c.json(await you(c).projects()))
  .post("/projects", async (c) =>
    c.json(await you(c).createProject(await body(c, projectInput)), 201),
  )
  .get("/projects/:id", async (c) => c.json(await you(c).project(id(c))))
  .patch("/projects/:id", async (c) =>
    c.json(await you(c).updateProject(id(c), await body(c, projectPatch))),
  )
  .post("/projects/:id/features", async (c) =>
    c.json(await you(c).createFeature(id(c), await body(c, featureInput)), 201),
  )
  .post("/projects/:id/decisions", async (c) =>
    c.json(await you(c).recordDecision(id(c), await body(c, decisionInput)), 201),
  )
  .get("/features", async (c) => c.json(await you(c).features()))
  .get("/features/:id", async (c) => c.json(await you(c).feature(id(c))))
  .patch("/features/:id", async (c) =>
    c.json(await you(c).updateFeature(id(c), await body(c, featurePatch))),
  )
  .post("/features/:id/respond", async (c) =>
    c.json(await you(c).respond(id(c), await body(c, respondInput))),
  )
  .post("/features/:id/notes", async (c) =>
    c.json(await you(c).addNote(id(c), (await body(c, noteInput)).body), 201),
  )
  .post("/features/:id/checklist", async (c) =>
    c.json(await you(c).addChecklistItem(id(c), (await body(c, checklistInput)).text), 201),
  )
  .put("/features/:id/decisions/:number", async (c) =>
    c.json(await you(c).linkDecision(id(c), id(c, "number"))),
  )
  .patch("/checklist/:id", async (c) =>
    c.json(await you(c).updateChecklistItem(id(c), await body(c, checklistPatch))),
  )
  .delete("/checklist/:id", async (c) => c.json(await you(c).removeChecklistItem(id(c))))
  .get("/list", async (c) => c.json(await you(c).hitList(today(c))))
  .post("/list", async (c) => c.json(await you(c).addListItem(await body(c, listItemInput)), 201))
  .put("/list/order", async (c) => {
    await you(c).reorderList(await body(c, listOrderInput));
    return c.json(null);
  })
  .patch("/list/:id", async (c) =>
    c.json(await you(c).updateListItem(id(c), await body(c, listItemPatch), today(c))),
  )
  .get("/applications", async (c) => c.json(await you(c).openApplications()))
  .get("/applications/finished", async (c) => c.json(await you(c).finishedApplications()))
  .post("/applications", async (c) =>
    c.json(await you(c).createApplication(await body(c, applicationInput)), 201),
  )
  // Only reads. A POST keeps the link out of addresses, which get logged.
  .post("/applications/look-up", async (c) =>
    c.json(await readJobLink((await body(c, jobLinkInput)).url)),
  )
  .get("/applications/:id", async (c) => c.json(await you(c).application(id(c))))
  .patch("/applications/:id", async (c) =>
    c.json(await you(c).updateApplication(id(c), await body(c, applicationPatch))),
  )
  .post("/applications/:id/notes", async (c) =>
    c.json(await you(c).addApplicationNote(id(c), (await body(c, noteInput)).body), 201),
  )
  .get("/job-searches", async (c) => c.json(await you(c).jobSearches()))
  .post("/job-searches", async (c) =>
    c.json(await you(c).startJobSearch((await body(c, jobSearchInput)).name), 201),
  )
  .patch("/job-searches/:id", async (c) =>
    c.json(await you(c).updateJobSearch(id(c), await body(c, jobSearchPatch))),
  )
  .get("/activity", async (c) => {
    const projectId = c.req.query("project");
    return c.json(
      await you(c).activity({ projectId: projectId ? idSchema.parse(projectId) : undefined }),
    );
  });
