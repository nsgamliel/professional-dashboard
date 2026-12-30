// npm run live:backup   downloads the live database, replacing the last copy
import { backupLive, countRows, LIVE_BACKUP } from "./database.mjs";

backupLive();
console.log(`Saved to ${LIVE_BACKUP}:`, countRows(LIVE_BACKUP));
