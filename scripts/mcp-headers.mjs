// Gives Claude Code the live site's token, so it never has to be in version control.
import { existsSync, readFileSync } from "node:fs";

const file = new URL("../.live-token", import.meta.url);
if (!existsSync(file)) throw new Error("No .live-token. Run `npm run live:token` to make one.");
console.log(JSON.stringify({ Authorization: `Bearer ${readFileSync(file, "utf8").trim()}` }));
