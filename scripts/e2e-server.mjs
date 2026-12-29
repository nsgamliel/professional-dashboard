// Starts the app for browser tests on its own port with an empty, throwaway database.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import "./setup.mjs";

const state = mkdtempSync(join(tmpdir(), "dashboard-e2e-"));
const env = { ...process.env, E2E_STATE: state };
const migrate = spawnSync(
  "npx",
  ["wrangler", "d1", "migrations", "apply", "dashboard", "--local", "--persist-to", state],
  { stdio: "inherit", env },
);
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

// The lock stops two servers sharing files. This one has its own database and cache,
// so it can run while the real dashboard is open.
const args = ["vite", "--bypass-lock", "--port", process.env.E2E_PORT ?? "5190"];
const server = spawn("npx", args, {
  stdio: "inherit",
  env,
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
