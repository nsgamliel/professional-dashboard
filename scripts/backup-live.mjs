// npm run live:backup   downloads the live database, if it has changed since the last copy
import { backupLive, CLOUD_BACKUPS, prune } from "./database.mjs";

const { name, isNew } = backupLive();
prune(CLOUD_BACKUPS);
console.log(isNew ? `Saved ${name}` : `Nothing has changed since ${name}`);
