import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const summary = (page: Page) => page.getByRole("region", { name: "Job search" });
const search = (page: Page, name: string) => page.getByRole("listitem", { name, exact: true });
const add = async (request: APIRequestContext, data: object) =>
  (await request.post("/api/applications", { data })).json();

// The tests share a database, so each ends what was active and puts away what was there.
test.beforeEach(async ({ request }) => {
  for (const { id } of await (await request.get("/api/job-searches")).json())
    await request.patch(`/api/job-searches/${id}`, { data: { active: false } });
  for (const { id } of await (await request.get("/api/applications")).json())
    await request.patch(`/api/applications/${id}`, { data: { archived: true, url: "" } });
});

test("a search shows on the home page until it ends, and nothing is lost", async ({
  page,
  request,
}, info) => {
  const name = `Spring ${info.project.name}`;
  await page.goto("/home/today");
  await expect(page.getByRole("region", { name: "In your court" })).toBeVisible();
  await expect(summary(page)).toBeHidden();

  await page.goto("/applications/searches");
  await page.getByRole("button", { name: "Start a job search" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(search(page, name)).toContainText("Active, 0 applications");
  await add(request, { company: "Acme", role: "Baker", state: "in_progress" });
  await add(request, { company: "Acme", role: "Cook" });

  await page.goto("/home/today");
  await expect(summary(page)).toContainText("1 in progress, 0 applied, 1 new lead");
  await expect(summary(page).getByRole("link", { name: /Baker at Acme/ })).toBeVisible();

  await page.goto("/applications/searches");
  await search(page, name).getByRole("button", { name: "End" }).click();
  await expect(search(page, name)).toContainText("Ended, 2 applications");
  await page.goto("/home/today");
  await expect(page.getByRole("region", { name: "In your court" })).toBeVisible();
  await expect(summary(page)).toBeHidden();
  await page.goto("/applications/open");
  await expect(page.getByRole("link", { name: /Baker at Acme/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Cook at Acme/ })).toBeVisible();
});

test("starting another search says what ends, and the lists can show just one", async ({
  page,
  request,
}, info) => {
  const [old, next] = [`Old ${info.project.name}`, `Next ${info.project.name}`];
  await request.post("/api/job-searches", { data: { name: old } });
  await add(request, { company: "Early" });
  await page.goto("/applications/searches");
  await page.getByRole("button", { name: "Start a job search" }).click();
  await expect(page.getByText(`This ends ${old}.`)).toBeVisible();
  await page.getByRole("textbox", { name: "Name" }).fill(next);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(search(page, old)).toContainText("Ended");
  await add(request, { company: "Late" });

  await search(page, old).getByRole("link").click();
  await expect(page.getByRole("link", { name: /Early/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Late/ })).toBeHidden();

  // Moving it takes it off this list. Closing the panel comes back to the same one.
  await page.getByRole("link", { name: /Early/ }).click();
  const panel = page.getByRole("dialog", { name: "Early" });
  await panel.getByLabel("Job search").selectOption(next);
  await expect(panel.getByText(`moved this to the job search "${next}"`)).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("No open applications in this search")).toBeVisible();
  // The choice stays when switching tabs, and the empty list says so.
  await page.getByRole("link", { name: "Closed", exact: true }).click();
  await expect(page.getByText("Nothing closed in this search")).toBeVisible();
  await page.getByRole("link", { name: "Open", exact: true }).click();
  await page.getByLabel("Job search").selectOption("All");
  await expect(page.getByRole("link", { name: /Early/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Late/ })).toBeVisible();
});

test("a search can be renamed", async ({ page, request }, info) => {
  const name = `Typo ${info.project.name}`;
  await request.post("/api/job-searches", { data: { name } });
  await page.goto("/applications/searches");
  await page.getByRole("button", { name: `Rename ${name}` }).click();
  await page.getByRole("textbox", { name: "Name" }).fill(`Fixed ${info.project.name}`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(search(page, `Fixed ${info.project.name}`)).toContainText("Active");
});
