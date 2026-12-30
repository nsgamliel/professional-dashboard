// npm run live:schedule              backs up the live site every day while this Mac is on
// npm run live:schedule -- --remove  stops that
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLOUD_BACKUPS } from "./database.mjs";

const LABEL = "dashboard.live-backup";
const plist = join(homedir(), "Library/LaunchAgents", `${LABEL}.plist`);
const domain = `gui/${process.getuid()}`;
const launchctl = (...args) => spawnSync("launchctl", args, { encoding: "utf8" });

launchctl("bootout", `${domain}/${LABEL}`);
if (process.argv.includes("--remove")) {
  rmSync(plist, { force: true });
  console.log("The daily backup is off.");
} else {
  // The link in PATH, because the real file moves whenever Node is updated.
  const node = process.env.PATH.split(delimiter)
    .map((folder) => join(folder, "node"))
    .find((file) => existsSync(file));
  const root = fileURLToPath(new URL("..", import.meta.url));
  mkdirSync(CLOUD_BACKUPS, { recursive: true, mode: 0o700 });
  // Not in this folder: macOS can keep background jobs out of Documents, and that has to show here.
  const log = join(homedir(), "Library/Logs/dashboard-backup.log");
  const script = join(root, "scripts/backup-live.mjs");
  // The notification is sent from out here, so it still works if the script can't even be opened.
  const message = "Today's dashboard backup failed. Ask Claude to check it.";
  const notify = `display notification "${message}" with title "Dashboard"`;
  const command = ["/bin/sh", "-c", 'date; "$0" "$1" || osascript -e "$2"', node, script, notify];
  // At noon, or on waking if the Mac was asleep then. Also when you log in, in case it was off.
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
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>12</integer></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict>
</plist>
`,
  );
  const started = launchctl("bootstrap", domain, plist);
  if (started.status !== 0) throw new Error(started.stderr);
  console.log(`The live site is backed up every day at noon, starting now. Results are in ${log}`);
}

function xml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}
