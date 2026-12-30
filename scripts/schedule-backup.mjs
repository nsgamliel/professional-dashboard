// npm run live:schedule              backs up the live site every week
// npm run live:schedule -- --remove  stops that
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LABEL = "dashboard.live-backup";
const plist = join(homedir(), "Library/LaunchAgents", `${LABEL}.plist`);
const domain = `gui/${process.getuid()}`;
const launchctl = (...args) => spawnSync("launchctl", args, { encoding: "utf8" });

launchctl("bootout", `${domain}/${LABEL}`);
if (process.argv.includes("--remove")) {
  rmSync(plist, { force: true });
  console.log("The weekly backup is off.");
} else {
  // The link in PATH, because the real file moves whenever Node is updated.
  const node = process.env.PATH.split(delimiter)
    .map((folder) => join(folder, "node"))
    .find((file) => existsSync(file));
  const root = fileURLToPath(new URL("..", import.meta.url));
  // Not in this folder: macOS can keep background jobs out of Documents, and that has to show here.
  const log = join(homedir(), "Library/Logs/dashboard-backup.log");
  const script = join(root, "scripts/backup-live.mjs");
  // The notification is sent from out here, so it still works if the script can't even be opened.
  const message = "This week's dashboard backup failed. Ask Claude to check it.";
  const notify = `display notification "${message}" with title "Dashboard"`;
  const command = ["/bin/sh", "-c", 'date; "$0" "$1" || osascript -e "$2"', node, script, notify];
  // Sundays at noon, or on waking if the Mac was asleep then. Without the minute, it would run
  // every minute from 12:00 to 12:59.
  writeFileSync(
    plist,
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>${command.map((part) => `<string>${xml(part)}</string>`).join("")}</array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>${xml(dirname(node))}:/usr/bin:/bin</string></dict>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>12</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict>
</plist>
`,
  );
  const started = launchctl("bootstrap", domain, plist);
  if (started.status !== 0) throw new Error(started.stderr);
  console.log(`The live site is backed up on Sundays at noon. Results are in ${log}`);
}

function xml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}
