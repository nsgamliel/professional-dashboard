import { expect, test } from "@playwright/test";

test("says who has a ticket, and how to change it", async ({ page, request }) => {
  const data = { name: "Court labels", aiLevel: "review" };
  const project = await (await request.post("/api/projects", { data })).json();
  for (const [title, state] of [
    ["Being built", "building"],
    ["To review", "checking"],
  ]) {
    await request.post(`/api/projects/${project.id}/features`, { data: { title, state } });
  }
  await page.goto(`/projects/${project.id}/board`);
  await expect(page.getByRole("link", { name: /Being built/ })).toHaveText(/Claude$/);
  await expect(page.getByRole("link", { name: /To review/ })).toHaveText(/You$/);

  await page.getByRole("link", { name: /Being built/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("In Claude's court")).toBeVisible();
  await dialog.getByRole("button", { name: "How to change this" }).focus();
  await expect(dialog.getByRole("tooltip")).toContainText("set the AI level");
  // Escape closes the hint first, then the ticket.
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("tooltip")).toBeHidden();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
