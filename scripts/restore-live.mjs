// npm run live:restore                                  lists the backups
// npm run live:restore -- <name> --replace-live-data    replaces everything on the live site
import { join } from "node:path";
import { BACKUPS, backupLive, CLOUD_BACKUPS, countRows, list, replaceLive } from "./database.mjs";

const [name, confirmed] = process.argv.slice(2);
const cloud = list(CLOUD_BACKUPS);
const local = list(BACKUPS);
if (!name) {
  console.log("From the live site:", ...cloud, "\nFrom this computer:", ...local);
} else if (!cloud.includes(name) && !local.includes(name)) {
  console.error(`There is no backup called ${name}.`);
  process.exitCode = 1;
} else {
  const file = join(cloud.includes(name) ? CLOUD_BACKUPS : BACKUPS, name);
  console.log(`${name} has:`, countRows(file));
  if (confirmed !== "--replace-live-data") {
    console.log("Nothing was changed. Add --replace-live-data to replace the live data with this.");
  } else {
    const before = backupLive();
    console.log(`What the live site has now is saved as ${before.name}`);
    replaceLive(file);
    console.log("Done. The live data matches the backup.");
  }
}
