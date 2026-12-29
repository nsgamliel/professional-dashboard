import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00`);
const row = (page: Page, text: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: text }) });
const check = (page: Page, text: string) => page.getByRole("checkbox", { name: text });

async function add(page: Page, text: string, category = "Other") {
  await page.getByLabel("Category").selectOption(category);
  await page.getByLabel("Add to the list").fill(text);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(check(page, text)).toBeVisible();
}

// The tests share a database, so each clears the list first.
test.beforeEach(async ({ request }) => {
  const { items } = await (await request.get("/api/list?today=2000-01-01")).json();
  for (const { id } of items)
    await request.patch(`/api/list/${id}?today=2000-01-01`, { data: { deleted: true } });
});

async function feature(request: APIRequestContext, title: string) {
  const project = await (await request.post("/api/projects", { data: { name: "Demo" } })).json();
  const data = { title, state: "checking" };
  return (await request.post(`/api/projects/${project.id}/features`, { data })).json();
}

test("plans a day, finishes it, and carries leftovers forward", async ({ page }) => {
  await page.clock.setFixedTime(at("2026-03-02"));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Monday, March 2" })).toBeVisible();
  await add(page, "Graph problem", "LeetCode");
  await add(page, "Book the dentist");
  await add(page, "Water the plants");
  await expect(page.getByText("0 of 3 done")).toBeVisible();
  await check(page, "Graph problem").check();
  await expect(page.getByText("1 of 3 done")).toBeVisible();

  // Still Monday's list at 3 a.m., and leftovers by 10.
  await page.clock.setFixedTime(at("2026-03-03", "03:00"));
  await page.reload();
  await expect(page.getByText("1 of 3 done")).toBeVisible();
  await page.clock.setFixedTime(at("2026-03-03"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Left from last time" })).toBeVisible();
  await expect(check(page, "Graph problem")).toBeHidden();
  await page.getByRole("button", { name: "Add Book the dentist to today" }).click();
  await page.getByRole("button", { name: "Leave Water the plants for later" }).click();
  await expect(page.getByRole("heading", { name: "Left from last time" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Still open" })).toBeVisible();
  await expect(row(page, "Water the plants")).toContainText("Since");

  await check(page, "Book the dentist").check();
  await expect(page.getByText("Done for the day")).toBeVisible();
  await expect(page.getByRole("link", { name: "1 still open" })).toBeVisible();

  // Checked by mistake.
  await check(page, "Water the plants").click();
  await expect(check(page, "Water the plants")).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(check(page, "Water the plants")).toBeVisible();
});

test("plans tomorrow, edits an item, and undoes a delete", async ({ page }) => {
  await page.clock.setFixedTime(at("2026-03-10"));
  await page.goto("/home/tomorrow");
  await add(page, "Call bak");
  await expect(page.getByRole("link", { name: "Tomorrow 1" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Call bak" }).click();
  await page.getByLabel("What").fill("Call back");
  await page.getByRole("combobox", { name: "List" }).selectOption("Today");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Nothing on tomorrow's list yet")).toBeVisible();

  await page.getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Edit Call back" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(check(page, "Call back")).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(check(page, "Call back")).toBeVisible();
});

test("finishing a linked feature checks it off the list", async ({ page, request }) => {
  await feature(request, "Search page");
  await page.goto("/home/today");
  await page.getByLabel("Add to the list").fill("search");
  await page
    .getByRole("button", { name: /Search page/ })
    .first()
    .click();
  await expect(check(page, "Search page")).not.toBeChecked();
  await expect(row(page, "Search page")).toContainText("Review the work");

  await page.getByRole("link", { name: "Demo 1" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/\/home\/today$/);
  await expect(check(page, "Search page")).toBeChecked();
  await expect(page.getByText("Done for the day")).toBeVisible();
});

test("drags items into a new order and other categories", async ({ page }) => {
  await page.goto("/home/today");
  for (const text of ["First", "Second", "Third"]) await add(page, text);
  await add(page, "Problem", "LeetCode");
  const names = (category: string) =>
    page
      .getByRole("region", { name: category })
      .getByRole("checkbox")
      .evaluateAll((boxes) => boxes.map((box) => box.closest("label")!.textContent));
  const drag = async (from: string, to: () => ReturnType<Page["getByText"]>) => {
    await page.getByRole("button", { name: `Move ${from}` }).hover();
    // Items shift during a drag, so find the target first, unless it only appears then.
    const before = (await to().isVisible()) ? await to().boundingBox() : null;
    await page.mouse.down();
    const handle = (await page.getByRole("button", { name: `Move ${from}` }).boundingBox())!;
    await page.mouse.move(handle.x + 25, handle.y + 12, { steps: 3 });
    const box = before ?? (await to().boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
    await page.waitForTimeout(300);
    if (!before) {
      // The page can scroll while something is dragged near its edge.
      const now = (await to().boundingBox())!;
      await page.mouse.move(now.x + now.width / 2, now.y + now.height / 2, { steps: 5 });
    }
    await page.mouse.up();
  };

  await drag("Third", () => check(page, "First"));
  await expect.poll(() => names("Other")).toEqual(["Third", "First", "Second"]);
  await drag("Second", () => check(page, "Problem"));
  await expect
    .poll(async () => (await names("LeetCode")).toSorted())
    .toEqual(["Problem", "Second"]);
  await drag("First", () =>
    page.getByRole("group", { name: "Other categories" }).getByText("Networking"),
  );
  await expect.poll(() => names("Networking")).toEqual(["First"]);

  // With no pointer, the middle item must win over the list around it.
  await page.getByRole("button", { name: "Move Third" }).waitFor();
  for (const text of ["Fourth", "Fifth"]) await add(page, text);
  await page.getByRole("button", { name: "Move Fifth" }).focus();
  for (const key of ["Space", "ArrowUp", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
  }
  await expect.poll(() => names("Other")).toEqual(["Third", "Fifth", "Fourth"]);

  const handle = page.getByRole("button", { name: "Move Problem" });
  const before = await names("LeetCode");
  await handle.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press(before[0] === "Problem" ? "ArrowDown" : "ArrowUp");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  await expect.poll(() => names("LeetCode")).toEqual(before.toReversed());

  await page.reload();
  await expect.poll(() => names("LeetCode")).toEqual(before.toReversed());
  expect(await names("Other")).toEqual(["Third", "Fifth", "Fourth"]);
  expect(await names("Networking")).toEqual(["First"]);
});

test("shows what's in your court and lets you add it to today", async ({ page, request }) => {
  const f = await feature(request, "Settings page");
  const court = page.getByRole("region", { name: "In your court" });
  await page.clock.setFixedTime(at("2026-05-10"));
  await page.goto("/home/today");
  await expect(court.getByRole("listitem").filter({ hasText: "Settings page" })).toContainText(
    "Review the work",
  );
  await page.getByRole("button", { name: "Add Settings page to today" }).click();
  await expect(check(page, "Settings page")).toBeVisible();
  await expect(court.getByText("On today's list")).toBeVisible();

  // A leftover moves to today rather than being listed twice.
  const { items } = await (await request.get("/api/list?today=2000-01-01")).json();
  await request.patch(`/api/list/${items[0].id}?today=2000-01-01`, { data: { day: "2026-05-09" } });
  await expect(page.getByRole("heading", { name: "Left from last time" })).toBeVisible();
  await court.getByRole("button", { name: "Add Settings page to today" }).click();
  await expect(page.getByRole("heading", { name: "Left from last time" })).toBeHidden();
  await expect(check(page, "Settings page")).toHaveCount(1);

  await request.patch(`/api/features/${f.id}`, { data: { state: "done" } });
  await expect(check(page, "Settings page")).toBeChecked();
  await expect(court.getByText("Settings page")).toBeHidden();
  await expect(
    page
      .getByRole("region", { name: "Recent project activity" })
      .getByText("Settings page")
      .first(),
  ).toBeVisible();
});

test("fills a day from suggestions", async ({ page, request }) => {
  const f = await feature(request, "Billing page");
  await page.clock.setFixedTime(at("2026-04-02"));
  await request.post("/api/list", { data: { text: "Call the bank", day: "2026-04-01" } });
  await page.goto("/home/plan");
  await page.getByRole("button", { name: "Plan tomorrow" }).click();
  await expect(page.getByText("Friday, April 3")).toBeVisible();
  const list = page.getByRole("region", { name: "The list" });
  await expect(list.getByRole("checkbox")).toHaveCount(0);

  await page.getByRole("button", { name: "Add Call the bank to tomorrow" }).click();
  await page.getByRole("button", { name: "Add Billing page to tomorrow" }).click();
  await expect(list.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Add Billing page/ })).toBeHidden();
  await expect(page.getByRole("link", { name: "Tomorrow 2" })).toBeVisible();

  // Looking at a feature keeps the day being planned.
  await list.getByRole("link", { name: /^Demo/ }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Plan tomorrow" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await request.patch(`/api/features/${f.id}`, { data: { state: "done" } });
});

test("a double-click adds only the item it was on", async ({ page, request }) => {
  await page.clock.setFixedTime(at("2026-06-02"));
  for (const text of ["One", "Two", "Three"]) {
    await request.post("/api/list", { data: { text, day: "2026-06-01" } });
  }
  await page.goto("/home/plan");
  const list = page.getByRole("region", { name: "The list" });
  const click = async (name: string) => {
    await page.getByRole("button", { name }).hover();
    await page.mouse.down();
    await page.mouse.up();
    // Long enough for the next row to move up.
    await page.waitForTimeout(300);
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await page.waitForTimeout(500);
  };
  await click("Add One to today");
  await expect(list.getByRole("checkbox")).toHaveCount(1);
  // Two separate clicks in the same place still add two.
  await page.getByRole("button", { name: "Add Two to today" }).click();
  await page.getByRole("button", { name: "Add Three to today" }).click();
  await expect(list.getByRole("checkbox")).toHaveCount(3);
});
