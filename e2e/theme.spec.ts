import { expect, test } from "@playwright/test";

test("follows the device until you choose a theme, then remembers it", async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/projects");
  const theme = page.getByLabel("Color theme");
  await expect(theme).toHaveValue("system");
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).not.toBe(light);
  const dark = await background();

  await theme.selectOption("light");
  await expect.poll(background).toBe(light);
  await page.reload();
  await expect(theme).toHaveValue("light");
  expect(await background()).toBe(light);

  await page.emulateMedia({ colorScheme: "light" });
  await theme.selectOption("dark");
  await expect.poll(background).toBe(dark);
  await theme.selectOption("system");
  await expect.poll(background).toBe(light);
});
