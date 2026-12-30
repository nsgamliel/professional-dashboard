// npm run live:token            gives the live site a new token for Claude, which stops the old one
// npm run live:token -- --copy  copies it, to paste into claude.ai
// The token is never printed, so it can't end up in a chat or a log.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = `${root}.live-token`;

if (process.argv.includes("--copy")) {
  run("pbcopy", [], readFileSync(file, "utf8"));
  console.log("Copied the live site's token.");
} else {
  const token = randomBytes(32).toString("hex");
  // Saved first under another name, so a token that is live is never lost.
  writeFileSync(`${file}.new`, token, { mode: 0o600 });
  run("npx", ["wrangler", "secret", "put", "MCP_TOKEN"], token);
  renameSync(`${file}.new`, file);
  console.log("The live site has a new token. Copy it with: npm run live:token -- --copy");
}

function run(command, args, input) {
  const result = spawnSync(command, args, { cwd: root, input, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed:\n${result.stderr}`);
}
