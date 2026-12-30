import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const group = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const add = async (request: APIRequestContext, data: object) =>
  (await request.post("/api/applications", { data })).json();

// The tests share a database, so each puts away what was there.
test.beforeEach(async ({ request }) => {
  for (const { id } of await (await request.get("/api/applications")).json())
    await request.patch(`/api/applications/${id}`, { data: { archived: true, url: "" } });
});

test("follow an application from a new lead to closed", async ({ page }) => {
  await page.goto("/applications");
  await expect(page.getByText("No open applications")).toBeVisible();
  await page.getByRole("button", { name: "New application" }).click();
  await expect(page.getByRole("button", { name: "Add application" })).toBeDisabled();
  await page.getByLabel("Company").fill("Acme");
  await page.getByLabel("Role").fill("Gardener");
  await page.getByRole("button", { name: "Add application" }).click();

  const panel = page.getByRole("dialog", { name: "Gardener at Acme" });
  await expect(panel.getByRole("switch", { name: "Needs me" })).toBeHidden();
  await panel.getByRole("button", { name: "Edit Salary" }).click();
  await panel.getByRole("textbox", { name: "Salary" }).fill("$20 an hour");
  await panel.getByRole("button", { name: "Save" }).click();
  await panel.getByRole("textbox", { name: "Note" }).fill("Pick a time to talk");
  await panel.getByRole("button", { name: "Add note" }).click();
  await panel.getByLabel("State").selectOption("In progress");
  await expect(panel.getByRole("switch", { name: "Needs me" })).toBeChecked();
  await panel.getByRole("button", { name: "Close" }).click();

  await expect(page.getByRole("link", { name: "Open 1 needs you" })).toBeVisible();
  const card = group(page, "Needs you").getByRole("link", { name: /Gardener at Acme/ });
  await expect(card).toContainText("$20 an hour");
  await expect(card).toContainText("Pick a time to talk");

  await card.click();
  await panel.getByRole("switch", { name: "Needs me" }).click();
  await expect(panel.getByText("marked this as not needing you")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(group(page, "Needs you")).toBeHidden();
  await group(page, "In progress")
    .getByRole("link", { name: /Gardener/ })
    .click();
  await panel.getByLabel("State").selectOption("Closed: withdrew");
  await expect(panel.getByText("moved this from In progress to Withdrew")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("No open applications")).toBeVisible();
  await page.getByRole("link", { name: "Closed", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Gardener at Acme.*Withdrew/ }).first(),
  ).toBeVisible();
});

test("says which application already has a link, and keeps what was typed", async ({
  page,
  request,
}, info) => {
  const url = `https://jobs.example.com/${info.project.name}`;
  await add(request, { company: "Acme", role: "Baker", url });
  await page.goto("/applications/open");
  await page.getByRole("button", { name: "New application" }).click();
  await page.getByLabel("Link").fill(`${url}?utm_source=mail`);
  await page.getByRole("button", { name: "Add application" }).click();
  await expect(page.getByRole("alert").first()).toContainText("with that link: Baker at Acme.");
  await expect(page.getByLabel("Link")).toHaveValue(`${url}?utm_source=mail`);
});

test("archived applications can be restored", async ({ page, request }) => {
  const { id } = await add(request, { company: "Restorable" });
  await page.goto(`/applications/open/${id}`);
  await page.getByRole("button", { name: "Archive this application" }).click();
  await page.getByRole("button", { name: "Restore this application" }).click();
  await expect(page.getByText("restored this")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(group(page, "New leads")).toContainText("Restorable");
});

test("Back closes a new application, after asking about what was typed", async ({ page }) => {
  await page.goto("/applications/open");
  await page.getByRole("link", { name: "Closed", exact: true }).click();
  await page.getByRole("button", { name: "New application" }).click();
  const form = page.getByRole("dialog", { name: "New application" });
  await form.getByLabel("Company").fill("Half typed");
  page.once("dialog", (d) => d.dismiss());
  await page.evaluate(() => history.back());
  await expect(form.getByLabel("Company")).toHaveValue("Half typed");
  page.once("dialog", (d) => d.accept());
  await page.evaluate(() => history.back());
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/applications\/closed$/);
});
