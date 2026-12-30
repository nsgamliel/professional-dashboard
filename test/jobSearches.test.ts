import { env, exports } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { Dashboard, NotAllowed, NotFound } from "../src/server/service";
import { applicationInput } from "../src/shared/model";

const you = new Dashboard(env.DB, "you");
const claude = new Dashboard(env.DB, "claude");
const add = (company: string) => you.createApplication(applicationInput.parse({ company }));
const lastEvent = async () =>
  (await env.DB.prepare("select text from events order by id desc limit 1").first<string>("text"))!;

beforeEach(async () => {
  await env.DB.batch(
    [
      "delete from events where application_id is not null",
      "delete from applications",
      "delete from job_searches",
    ].map((sql) => env.DB.prepare(sql)),
  );
});

it("has one active at a time, and puts new applications in it", async () => {
  const before = await add("Before");
  const spring = await you.startJobSearch("Spring");
  expect(await lastEvent()).toBe('started the job search "Spring"');
  const during = await add("During");
  const autumn = await you.startJobSearch("Autumn");
  expect(await lastEvent()).toBe('started the job search "Autumn", which ended "Spring"');
  const after = await add("After");
  expect([before, during, after].map((a) => a.searchId)).toEqual([null, spring.id, autumn.id]);
  expect(await you.jobSearches()).toMatchObject([
    { name: "Autumn", active: true, applications: 1 },
    { name: "Spring", active: false, applications: 1 },
  ]);
  await you.updateJobSearch(spring.id, { active: true });
  expect(await lastEvent()).toBe('started the job search "Spring", which ended "Autumn"');
  expect((await you.jobSearches()).map((s) => [s.name, s.active])).toEqual([
    ["Spring", true],
    ["Autumn", false],
  ]);
});

it("loses nothing when a search ends", async () => {
  const { id: searchId } = await you.startJobSearch("Spring");
  const { id } = await add("Acme");
  await you.updateApplication(id, { state: "in_progress" });
  const before = await you.application(id);
  await you.updateJobSearch(searchId, { active: false });
  expect(await lastEvent()).toBe('ended the job search "Spring"');
  expect(await you.application(id)).toEqual(before);
  expect(await you.openApplications()).toMatchObject([{ id, searchId, needsMe: true }]);
  expect((await add("Later")).searchId).toBeNull();
});

it("moves an application between searches, recording each step", async () => {
  const { id: first } = await you.startJobSearch("First");
  const { id: second } = await you.startJobSearch("Second");
  const { id } = await add("Acme");
  await you.updateApplication(id, { searchId: first });
  await you.updateApplication(id, { searchId: null });
  await you.updateApplication(id, { searchId: second });
  await you.updateApplication(id, { searchId: second });
  const { searchId, history } = await you.application(id);
  expect(searchId).toBe(second);
  expect(history.map((e) => e.text).toReversed()).toEqual([
    "added this as New lead",
    'moved this to the job search "First"',
    'took this out of the job search "First"',
    'moved this to the job search "Second"',
  ]);
  await expect(you.updateApplication(id, { searchId: 99_999 })).rejects.toThrow(NotFound);
});

it("moves the latest change number on for every kind of change, and only then", async () => {
  const { id } = await you.startJobSearch("Spring");
  const application = await add("Acme");
  const changes = [
    () => you.updateJobSearch(id, { name: "Summer" }),
    () => you.updateJobSearch(id, { active: false }),
    () => you.updateJobSearch(id, { active: true }),
    () => you.startJobSearch("Autumn"),
    () => you.updateApplication(application.id, { searchId: null }),
  ];
  for (const change of changes) {
    const before = await you.latestChange();
    await change();
    expect(await you.latestChange(), String(change)).toBeGreaterThan(before);
  }
  const before = await you.latestChange();
  await you.updateJobSearch(id, { name: "Summer", active: false });
  expect(await you.latestChange()).toBe(before);
});

it("is the database that refuses a second active search", async () => {
  await you.startJobSearch("Spring");
  const second = env.DB.prepare(
    "insert into job_searches (name, active, created_at) values ('x', 1, '')",
  );
  await expect(second.run()).rejects.toThrow(/UNIQUE/);
});

it("is only yours to change", async () => {
  const { id } = await you.startJobSearch("Spring");
  await expect(claude.startJobSearch("Mine")).rejects.toThrow(NotAllowed);
  await expect(claude.updateJobSearch(id, { active: false })).rejects.toThrow(NotAllowed);
});

it("works over the API", async () => {
  const send = (path: string, method: string, body?: object) =>
    exports.default.fetch(`http://localhost/api${path}`, { method, body: JSON.stringify(body) });
  const started = await send("/job-searches", "POST", { name: " Spring " });
  expect(started.status).toBe(201);
  const { id, name } = await started.json<{ id: number; name: string }>();
  expect(name).toBe("Spring");
  expect((await send(`/job-searches/${id}`, "PATCH", { active: false })).status).toBe(200);
  expect(await (await send("/job-searches", "GET")).json()).toMatchObject([{ id, active: false }]);
  expect((await send("/job-searches", "POST", { name: " " })).status).toBe(400);
  expect((await send("/job-searches/99999", "PATCH", { active: true })).status).toBe(404);
});
