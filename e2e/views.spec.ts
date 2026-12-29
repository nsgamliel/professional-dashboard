import { type APIRequestContext, expect, test } from "@playwright/test";

async function setUp(request: APIRequestContext, name: string) {
  const post = async (path: string, data: object) =>
    (await request.post(`/api${path}`, { data })).json();
  const project = await post("/projects", { name });
  const add = (title: string, more = {}) =>
    post(`/projects/${project.id}/features`, { title, ...more });
  return { project, add };
}

test("lists what's in your court and lets you answer there", async ({ page, request }) => {
  const { add } = await setUp(request, "Court project");
  await add("Look this over", { state: "checking" });
  await add("Claude has this one", { state: "building" });

  await page.goto("/projects/court");
  await expect(page.getByRole("link", { name: /Claude has this one/ })).toBeHidden();
  await page.getByRole("link", { name: /Look this over/ }).click();
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/projects\/court$/);
  await expect(page.getByRole("link", { name: /Look this over/ })).toBeHidden();
});

test("narrows down what to work on, and keeps the filters", async ({ page, request }) => {
  const { project, add } = await setUp(request, "Pick project");
  await add("Quick win", { size: "small" });
  await add("Big rewrite", { size: "large" });
  await add("Already finished", { size: "small", state: "done" });

  await page.goto("/projects/pick");
  await page.getByRole("combobox", { name: "Project" }).selectOption({ label: project.name });
  await page.getByLabel("Size").selectOption("Small");
  await expect(page.getByRole("link", { name: /Big rewrite/ })).toBeHidden();
  await expect(page.getByRole("link", { name: /Already finished/ })).toBeHidden();
  await page.getByRole("link", { name: /Quick win/ }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByLabel("Size")).toHaveValue("small");

  // Finishing a project's last open feature leaves a filter you can still see and clear.
  await page.goto(`/projects/pick?project=${project.id}`);
  for (const f of await (await request.get("/api/features")).json()) {
    if (f.projectId === project.id) {
      await request.patch(`/api/features/${f.id}`, { data: { state: "done" } });
    }
  }
  await expect(page.getByText("Nothing matches")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Project" })).toHaveValue(String(project.id));
});

test("leaves paused projects out of both lists", async ({ page, request }) => {
  const { project, add } = await setUp(request, "Paused project");
  await add("On hold");
  await request.patch(`/api/projects/${project.id}`, { data: { status: "paused" } });
  for (const view of ["court", "pick"]) {
    await page.goto(`/projects/${view}`);
    await expect(page.getByRole("navigation", { name: "Views" })).toBeVisible();
    await expect(page.getByText("Loading")).toBeHidden();
    await expect(page.getByRole("link", { name: /On hold/ })).toBeHidden();
  }
});

test("records decisions, shows what replaced them, and keeps a history", async ({
  page,
  request,
}) => {
  const { project, add } = await setUp(request, "Decision project");
  await add("First feature");
  await page.goto(`/projects/${project.id}/decisions`);
  for (const title of ["Use a spreadsheet", "Use a database"]) {
    await page.getByRole("button", { name: "Record a decision" }).click();
    await page.getByLabel("Decision", { exact: true }).fill(title);
    if (title === "Use a database")
      await page.getByLabel("Replaces").selectOption("1. Use a spreadsheet");
    await page.getByRole("button", { name: "Record decision" }).click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await expect(page.getByText("Superseded by 2, Use a database")).toBeVisible();

  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("link", { name: "First feature" }).first().click();
  await expect(page.getByRole("dialog", { name: /First feature/ })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/history$/);
});
