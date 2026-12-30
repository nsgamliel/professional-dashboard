// Gives Claude Code the live site's token, so it never has to be in version control.
import { existsSync, readFileSync } from "node:fs";

const file = new URL("../.live-token", import.meta.url);
if (!existsSync(file)) {
  throw new Error(
    "No .live-token here. Copy it from the folder that has it. A new one stops every connection.",
  );
}
console.log(JSON.stringify({ Authorization: `Bearer ${readFileSync(file, "utf8").trim()}` }));
