// npm run live:restore -- <file>                        shows what's in a backup
// npm run live:restore -- <file> --replace-live-data    replaces everything on the live site
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BACKUPS, countRows, replaceLive, saveLive, stamp } from "./database.mjs";

const [file, confirmed] = process.argv.slice(2);
if (!file || !existsSync(file)) {
  console.error(file ? `There is no file ${file}.` : "Say which file to restore.");
  process.exitCode = 1;
} else {
  console.log(`${file} has:`, countRows(file));
  if (confirmed === "--replace-live-data") {
    // A new file every time, so restoring twice can't lose what was there at the start.
    const before = join(BACKUPS, `live-before-restore-${stamp(new Date())}.sqlite`);
    saveLive(before);
    console.log(`What the live site has now is saved in ${before}`);
    replaceLive(file);
    console.log("Done. The live data matches the backup.");
  } else {
    console.log("Nothing was changed. Add --replace-live-data to replace the live data with this.");
  }
}
