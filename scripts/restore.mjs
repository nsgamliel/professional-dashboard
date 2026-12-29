// npm run db:restore             lists the backups
// npm run db:restore -- <name>   puts one back, after backing up what's there now
import { connect } from "node:net";
import { join } from "node:path";
import { backup, BACKUPS, list, restore } from "./database.mjs";

const name = process.argv[2];
const backups = list();
if (!name) {
  console.log(backups.length > 0 ? backups.join("\n") : "There are no backups yet.");
} else if (!backups.includes(name)) {
  console.error(`There is no backup called ${name}.`);
  process.exitCode = 1;
} else if (await running()) {
  console.error("Stop the dashboard first, then restore.");
  process.exitCode = 1;
} else {
  backup();
  restore(join(BACKUPS, name));
  console.log(`Restored ${name}. Start the dashboard to use it.`);
}

function running() {
  return new Promise((resolve) => {
    const socket = connect(5180, "127.0.0.1");
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}
