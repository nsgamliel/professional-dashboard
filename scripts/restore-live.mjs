// npm run live:restore -- <file>                        shows what's in a backup
// npm run live:restore -- <file> --replace-live-data    replaces everything on the live site
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BACKUPS, backupLive, countRows, LIVE_BACKUP, replaceLive } from "./database.mjs";

const [file = LIVE_BACKUP, confirmed] = process.argv.slice(2);
// Never the file being restored, which can be the only good copy.
const before = join(BACKUPS, "live-before-restore.sqlite");
if (!existsSync(file) || file.endsWith("live-before-restore.sqlite")) {
  console.error(`Can't restore ${file}. If it's the copy from before a restore, rename it first.`);
  process.exitCode = 1;
} else {
  console.log(`${file} has:`, countRows(file));
  if (confirmed === "--replace-live-data") {
    backupLive(before);
    console.log(`What the live site has now is saved in ${before}`);
    replaceLive(file);
    console.log("Done. The live data matches the backup.");
  } else {
    console.log("Nothing was changed. Add --replace-live-data to replace the live data with this.");
  }
}
