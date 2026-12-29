// Creates .dev.vars with a random token the first time the app is run.
import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

if (!existsSync(".dev.vars")) {
  const token = randomBytes(32).toString("hex");
  writeFileSync(".dev.vars", `LOCAL=true\nMCP_TOKEN=${token}\n`, { mode: 0o600 });
  console.log("Created .dev.vars with a new local token.");
}
