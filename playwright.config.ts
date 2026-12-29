import { defineConfig, devices } from "@playwright/test";

const port = 5190;

/** The built site with its login on. The other tests use local mode, which has none. */
const livePort = 5191;
export const live = `http://localhost:${livePort}`;
export const liveSession = "e2e-session";

export default defineConfig({
  testDir: "e2e",
  // The tests share one database, so they run one at a time.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "node scripts/e2e-server.mjs",
      env: { E2E_PORT: String(port) },
      url: `http://127.0.0.1:${port}/api/health`,
      reuseExistingServer: false,
    },
    {
      command: "node scripts/e2e-live-server.mjs",
      env: { E2E_PORT: String(livePort), E2E_SESSION: liveSession },
      // Answers 401 to a visitor, which still means it's running.
      url: `${live}/api/health`,
      reuseExistingServer: false,
    },
  ],
});
