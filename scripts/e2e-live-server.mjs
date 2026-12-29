// Runs the built site the way Cloudflare does, with the login on and an empty, throwaway database.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { databaseFile, migrate } from "./database.mjs";
import "./setup.mjs";

const state = mkdtempSync(join(tmpdir(), "dashboard-e2e-live-"));
migrate(state);

// Tests can't sign in at the real GitHub, so one device is already signed in.
const db = new DatabaseSync(databaseFile(state));
const time = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
db.prepare("insert into login_sessions values (?, ?, ?)").run(
  createHash("sha256").update(process.env.E2E_SESSION).digest("base64url"),
  time(0),
  time(1),
);
db.close();

const vars = join(state, "vars");
writeFileSync(
  vars,
  "MCP_TOKEN=e2e-token\nGITHUB_CLIENT_ID=e2e-client\nGITHUB_CLIENT_SECRET=e2e-secret\nGITHUB_USER_ID=1\n",
);
const build = spawnSync("npx", ["vite", "build"], { stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

const config = "dist/professional_dashboard/wrangler.json";
const args = ["wrangler", "dev", "--config", config, "--env-file", vars, "--persist-to", state];
const server = spawn("npx", [...args, "--ip", "127.0.0.1", "--port", process.env.E2E_PORT], {
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
