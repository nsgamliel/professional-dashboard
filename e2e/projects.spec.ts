import { expect, test } from "@playwright/test";

test("create a project, add a feature and see it through to done", async ({ page }, info) => {
  const name = `Garden planner ${info.project.name}`;
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("AI level").selectOption("review");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

  await page.getByRole("button", { name: "New feature" }).click();
  await page.getByLabel("Title").fill("Planting calendar");
  await page.getByRole("button", { name: "Add feature" }).click();

  const panel = page.getByRole("dialog", { name: "1 Planting calendar" });
  const court = panel.getByRole("region", { name: "Whose court" });
  await expect(court).toContainText("Decide if it's worth planning");
  await panel.getByRole("button", { name: "Plan it" }).click();
  await expect(court).toContainText("In Claude's court");

  await panel.getByRole("textbox", { name: "Checklist item" }).fill("Frost dates");
  await panel.getByRole("button", { name: "Add", exact: true }).click();
  const item = panel.getByRole("checkbox", { name: "Frost dates" });
  await item.click();
  await expect(item).toBeChecked();
  await expect(panel.getByText('checked off "Frost dates"')).toBeVisible();

  await panel.getByRole("button", { name: "Edit Done when" }).click();
  await panel.getByRole("textbox", { name: "Done when" }).fill("Shows what to plant this week");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Shows what to plant this week")).toBeVisible();

  await panel.getByLabel("State").selectOption("checking");
  await expect(court).toContainText("Review the work");
  await expect(panel.getByRole("button", { name: "Send back" })).toBeDisabled();
  await panel.getByRole("textbox", { name: "Note for Claude" }).fill("Dates are off by one");
  await panel.getByRole("button", { name: "Send back" }).click();
  await expect(panel.getByText("Dates are off by one")).toBeVisible();
  await expect(court).toContainText("In Claude's court");

  await panel.getByLabel("State").selectOption("done");
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(page.getByRole("region", { name: "Done" })).toContainText("Planting calendar");
});

test("explains when something can't be saved", async ({ page }) => {
  await page.goto("/projects");
  await page.route("**/api/projects", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 409, json: { error: "That isn't allowed right now." } })
      : route.continue(),
  );
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill("Will fail");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("alert").first()).toContainText("That isn't allowed right now.");
  await expect(page.getByLabel("Name")).toHaveValue("Will fail");
});

test.describe("while Claude is changing things too", () => {
  let feature: { id: number; projectId: number };
  const api = "/api";

  test.beforeEach(async ({ page, request }) => {
    const project = await (
      await request.post(`${api}/projects`, { data: { name: "Shared", goal: "Old goal" } })
    ).json();
    feature = await (
      await request.post(`${api}/projects/${project.id}/features`, {
        data: { title: "Together", state: "checking", description: "First version" },
      })
    ).json();
    await page.goto(`/projects/${project.id}`);
  });

  test("keeps a note you're writing, and asks before discarding it", async ({ page, request }) => {
    const card = page.getByRole("link", { name: /Together/ });
    await card.focus();
    await page.keyboard.press("Enter");
    const note = page.getByRole("textbox", { name: "Note for Claude" });
    await note.fill("Half a thought");
    await request.patch(`${api}/features/${feature.id}`, { data: { state: "idea" } });
    await expect(page.getByText("Decide if it's worth planning").last()).toBeVisible();
    await expect(note).toHaveValue("Half a thought");

    page.once("dialog", (d) => d.dismiss());
    await page.keyboard.press("Escape");
    await expect(note).toHaveValue("Half a thought");
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(card).toBeFocused();
  });

  test("shows a newer version before you replace it", async ({ page, request }) => {
    await page.getByRole("link", { name: /Together/ }).click();
    await page.getByRole("button", { name: "Edit Description" }).click();
    await page.getByRole("textbox", { name: "Description" }).fill("Mine");
    await request.patch(`${api}/features/${feature.id}`, { data: { description: "Newer" } });
    await expect(page.getByText("This changed while you were editing.")).toBeVisible();
    await page.getByRole("button", { name: "Replace with mine" }).click();
    await expect(page.getByRole("dialog").getByText("Mine", { exact: true })).toBeVisible();
  });

  test("editing a project leaves newer changes to other fields alone", async ({
    page,
    request,
  }) => {
    await page.getByRole("button", { name: "Edit project" }).click();
    await request.patch(`${api}/projects/${feature.projectId}`, { data: { goal: "New goal" } });
    await page.getByLabel("Name").fill("Renamed");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { name: "Renamed" })).toBeVisible();
    await expect(page.getByText("New goal")).toBeVisible();
  });

  test("checklist items can be typed one after another", async ({ page }) => {
    await page.getByRole("link", { name: /Together/ }).click();
    await page.route("**/checklist", async (route) => {
      await new Promise((done) => setTimeout(done, 300));
      await route.continue();
    });
    const box = page.getByRole("textbox", { name: "Checklist item" });
    await box.fill("One");
    await box.press("Enter");
    await box.pressSequentially("Two");
    await expect(page.getByRole("checkbox", { name: "One" })).toBeVisible();
    await expect(box).toHaveValue("Two");
  });

  test("archived features can be found again", async ({ page }) => {
    await page.getByRole("link", { name: /Together/ }).click();
    await page.getByRole("button", { name: "Archive this feature" }).click();
    await expect(page.getByRole("button", { name: "Restore this feature" })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByText("1 archived").click();
    await expect(page.getByRole("link", { name: /Together/ })).toBeVisible();
  });

  test("never closes on you, however you try to leave", async ({ page, request }) => {
    await page.getByRole("link", { name: /Together/ }).click();
    const note = page.getByRole("textbox", { name: "Note for Claude" });
    await note.fill("Keep me");
    let asked = 0;
    page.on("dialog", (d) => {
      asked++;
      void d.dismiss();
    });
    for (let i = 1; i <= 4; i++) {
      await page.keyboard.press("Escape");
      await expect.poll(() => asked).toBe(i);
      await expect(note).toBeVisible();
    }
    await page.evaluate(() => history.back());
    await expect.poll(() => asked).toBe(5);
    await expect(note).toHaveValue("Keep me");

    // Claude's turn now, so there's nothing to answer, but the text can still be saved.
    await request.patch(`${api}/features/${feature.id}`, { data: { state: "building" } });
    await page.getByRole("button", { name: "Save as a note" }).click();
    await expect(note).toBeHidden();
    await expect(page.getByText("Keep me")).toBeVisible();
  });
});
