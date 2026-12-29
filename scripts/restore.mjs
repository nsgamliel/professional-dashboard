// npm run db:restore             lists the backups
// npm run db:restore -- <name>   puts one back, keeping what it replaces
import { connect } from "node:net";
import { join } from "node:path";
import { BACKUPS, list, LOCAL_STATE, restore, stamp } from "./database.mjs";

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
  const aside = join(BACKUPS, `replaced-${stamp(new Date())}`);
  restore(join(BACKUPS, name), LOCAL_STATE, aside);
  console.log(`Restored ${name}. Start the dashboard to use it.`);
  console.log(`What it replaced is in ${aside}`);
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
