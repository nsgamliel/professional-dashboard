import { expect, test } from "@playwright/test";

test("loads data again only when something changed", async ({ page, request }) => {
  const project = await (await request.post("/api/projects", { data: { name: "Watched" } })).json();
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "Watched" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  const loads: string[] = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith("/api/")) loads.push(pathname);
  });
  await page.waitForTimeout(9000);
  expect(loads.length).toBeGreaterThan(0);
  expect(new Set(loads)).toEqual(new Set(["/api/latest-change"]));

  await request.post(`/api/projects/${project.id}/features`, { data: { title: "From elsewhere" } });
  await expect(page.getByRole("link", { name: /From elsewhere/ })).toBeVisible();
});

test("warns when the dashboard can't be reached, and recovers", async ({ page, request }) => {
  const project = await (await request.post("/api/projects", { data: { name: "Cut off" } })).json();
  await request.post(`/api/projects/${project.id}/features`, { data: { title: "Existing" } });
  await page.goto(`/projects/${project.id}`);
  await page.getByRole("link", { name: /Existing/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Checklist" })).toBeVisible();

  await page.route("**/api/**", (route) => route.abort());
  await dialog.getByRole("heading", { name: "History" }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole("status")).toContainText("Can't reach", { timeout: 12_000 });
  await expect(dialog.getByRole("status")).toBeInViewport();
  const box = dialog.getByRole("textbox", { name: "Checklist item" });
  await box.fill("Keep this");
  await box.press("Enter");
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(box).toHaveValue("Keep this");

  await page.unroute("**/api/**");
  await expect(dialog.getByRole("status")).toBeEmpty({ timeout: 12_000 });
  await box.press("Enter");
  await expect(dialog.getByRole("checkbox", { name: "Keep this" })).toBeVisible();
});

test("saves without an internet connection, since the server is on this computer", async ({
  page,
}) => {
  await page.goto("/projects");
  // What the browser reports when Wi-Fi is off. Requests to this computer still work.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { get: () => false });
    window.dispatchEvent(new Event("offline"));
  });
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill("Made offline");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Made offline" })).toBeVisible();
});

test("notices a change made while the page was first loading", async ({ page, request }) => {
  const project = await (await request.post("/api/projects", { data: { name: "Before" } })).json();
  let first = true;
  await page.route(`**/api/projects/${project.id}`, async (route) => {
    if (!first) return route.continue();
    first = false;
    // Read now, answer late, with a change in between.
    const response = await route.fetch();
    await request.patch(`/api/projects/${project.id}`, { data: { name: "After" } });
    await new Promise((done) => setTimeout(done, 6000));
    await route.fulfill({ response }).catch(() => {});
  });
  await page.goto(`/projects/${project.id}`);
  await expect(page.getByRole("heading", { name: "After" })).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(4000);
  await expect(page.getByRole("heading", { name: "After" })).toBeVisible();
});

test("keeps the warning up when the dashboard was never reached", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/projects");
  const notice = page.getByRole("status");
  await expect(notice).toContainText("Can't reach", { timeout: 12_000 });
  const blinks = await notice.evaluate(async (el) => {
    let count = 0;
    new MutationObserver(() => count++).observe(el, { childList: true });
    await new Promise((done) => setTimeout(done, 9000));
    return count;
  });
  expect(blinks).toBe(0);
});
