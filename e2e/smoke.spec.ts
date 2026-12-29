import { expect, test } from "@playwright/test";

test("sections that aren't built yet say so", async ({ page }) => {
  await page.goto("/applications");
  await expect(page.getByText("Coming soon")).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
});
