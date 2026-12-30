// npm run live:backup   downloads the live database, if it has changed since the last copy
import { spawnSync } from "node:child_process";
import { backupLive, CLOUD_BACKUPS, prune } from "./database.mjs";

try {
  const { name, isNew } = backupLive();
  prune(CLOUD_BACKUPS);
  console.log(isNew ? `Saved ${name}` : `Nothing has changed since ${name}`);
} catch (error) {
  console.error(error);
  // The daily run has no window to show an error in.
  if (process.argv.includes("--scheduled")) {
    const message = "Today's dashboard backup failed. Ask Claude to check it.";
    spawnSync("osascript", ["-e", `display notification "${message}" with title "Dashboard"`]);
  }
  process.exitCode = 1;
}
