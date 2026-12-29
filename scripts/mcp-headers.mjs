// Gives Claude Code the local token for the dashboard, so it never has to be in version control.
import { readFileSync } from "node:fs";

const file = new URL("../.dev.vars", import.meta.url);
const token = readFileSync(file, "utf8").match(/^MCP_TOKEN=(.+)$/m)?.[1];
if (!token) throw new Error("No MCP_TOKEN in .dev.vars. Run `npm run dev` once to create it.");
console.log(JSON.stringify({ Authorization: `Bearer ${token}` }));
