// npm run live:restore -- <file>                        shows what's in a backup
// npm run live:restore -- <file> --replace-live-data    replaces everything on the live site
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BACKUPS, backupLive, countRows, LIVE_BACKUP, replaceLive, stamp } from "./database.mjs";

const [file = LIVE_BACKUP, confirmed] = process.argv.slice(2);
if (!existsSync(file)) {
  console.error(`There is no file ${file}.`);
  process.exitCode = 1;
} else {
  console.log(`${file} has:`, countRows(file));
  if (confirmed === "--replace-live-data") {
    // A new file every time, so restoring twice can't lose what was there at the start.
    const before = join(BACKUPS, `live-before-restore-${stamp(new Date())}.sqlite`);
    backupLive(before);
    console.log(`What the live site has now is saved in ${before}`);
    replaceLive(file);
    console.log("Done. The live data matches the backup.");
  } else {
    console.log("Nothing was changed. Add --replace-live-data to replace the live data with this.");
  }
}
