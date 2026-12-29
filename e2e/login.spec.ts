import { type BrowserContext, expect, test } from "@playwright/test";
import { readdirSync } from "node:fs";
import { live, liveSession } from "../playwright.config";

test.use({ baseURL: live });

const signIn = (context: BrowserContext) =>
  context.addCookies([
    {
      name: "__Host-session",
      value: liveSession,
      url: live.replace("http:", "https:"),
      secure: true,
      httpOnly: true,
    },
  ]);

test("a visitor gets the sign-in page and nothing else", async ({ page, request }) => {
  await page.goto("/projects");
  await expect(page.getByRole("link", { name: "Sign in with GitHub" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);

  const files = readdirSync("dist/client", { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`.replace("dist/client", ""));
  expect(files.length).toBeGreaterThan(3);
  for (const path of [...files, "/api/projects", "/api/latest-change"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});

test("the button starts a sign-in at GitHub", async ({ page, request }) => {
  await page.goto("/");
  const button = page.getByRole("link", { name: "Sign in with GitHub" });
  // Not followed, so the tests never contact GitHub.
  const res = await request.get((await button.getAttribute("href"))!, { maxRedirects: 0 });
  expect(res.status()).toBe(302);
  expect(res.headers().location).toContain("https://github.com/login/oauth/authorize?client_id=");
});

test("signed in, the page works under its strict rules", async ({ page, context }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await signIn(context);
  await page.goto("/home/today");
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out everywhere" })).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  expect(problems).toEqual([]);
});

test("a page left open says when you're signed out", async ({ page, context }) => {
  await signIn(context);
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await context.clearCookies();
  await expect(page.getByText("You're signed out.")).toBeVisible({ timeout: 15_000 });
  await signIn(context);
  await expect(page.getByText("You're signed out.")).toBeHidden({ timeout: 15_000 });
});
