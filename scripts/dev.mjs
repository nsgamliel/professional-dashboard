// Runs the dashboard. Backs up the database before anything touches it, then every hour.
import { spawn } from "node:child_process";
import { backup, LOCAL_STATE, migrate, prune } from "./database.mjs";
import "./setup.mjs";

function backUp() {
  const file = backup();
  if (file) console.log(`Backed up to ${file}`);
  prune();
}

function tryBackup() {
  try {
    backUp();
  } catch (error) {
    console.error("The backup failed. Your data is still in place.", error);
  }
}

// Migrations change the database, so don't go on without a copy.
try {
  backUp();
} catch (error) {
  console.error(error);
  console.error("\nThe backup failed, so the dashboard didn't start. Nothing was changed.");
  console.error(
    "If the database is damaged, `npm run db:restore` lists the backups to go back to.",
  );
  process.exit(1);
}
migrate(LOCAL_STATE);

const app = spawn("npx", ["vite"], { stdio: "inherit" });
const hourly = setInterval(tryBackup, 60 * 60 * 1000);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.kill(signal));
app.on("exit", (code) => {
  clearInterval(hourly);
  tryBackup();
  process.exit(code ?? 0);
});
