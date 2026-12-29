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
