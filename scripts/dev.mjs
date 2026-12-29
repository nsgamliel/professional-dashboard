// Runs the dashboard. Backs up the database before anything touches it, then every hour.
import { spawn } from "node:child_process";
import { backup, LOCAL_STATE, migrate } from "./database.mjs";
import "./setup.mjs";

function tryBackup() {
  try {
    const file = backup();
    if (file) console.log(`Backed up to ${file}`);
  } catch (error) {
    console.error("The backup failed. Your data is still in place.", error);
  }
}

tryBackup();
migrate(LOCAL_STATE);

const app = spawn("npx", ["vite"], { stdio: "inherit" });
const hourly = setInterval(tryBackup, 60 * 60 * 1000);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.kill(signal));
app.on("exit", (code) => {
  clearInterval(hourly);
  tryBackup();
  process.exit(code ?? 0);
});
