// Backing up, restoring and exporting the local database, which is a SQLite file.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
export const LOCAL_STATE = join(root, ".wrangler/state");
export const BACKUPS = join(root, "backups");
/** The one copy of the live database, replaced every week. */
export const LIVE_BACKUP = join(BACKUPS, "live.sqlite");

export function wrangler(...args) {
  const result = spawnSync("npx", ["wrangler", ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
  });
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
}

export function migrate(state) {
  wrangler("d1", "migrations", "apply", "dashboard", "--local", "--persist-to", state);
}

/** The database file inside a state folder, or null before the app has ever run. */
export function databaseFile(state) {
  const folder = join(state, "v3/d1/miniflare-D1DatabaseObject");
  if (!existsSync(folder)) return null;
  const files = readdirSync(folder).filter((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite");
  if (files.length > 1) throw new Error(`Expected one database in ${folder}`);
  return files[0] ? join(folder, files[0]) : null;
}

/** Copies the database safely, even while the app is using it. Returns null if nothing changed. */
export function backup(state = LOCAL_STATE, folder = BACKUPS) {
  const source = databaseFile(state);
  if (!source) return null;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const partial = join(folder, "partial");
  rmSync(partial, { force: true });
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.prepare("vacuum into ?").run(partial);
  } finally {
    db.close();
  }
  const latest = list(folder).at(-1);
  if (latest && readFileSync(join(folder, latest)).equals(readFileSync(partial))) {
    rmSync(partial);
    return null;
  }
  const file = join(folder, `dashboard-${stamp(new Date())}.sqlite`);
  renameSync(partial, file);
  return file;
}

/** Puts a backup in place of the database. What was there is moved to `aside`, even if damaged. */
export function restore(file, state, aside) {
  const target = databaseFile(state);
  if (!target) throw new Error("Run the app once first, so there is a database to replace.");
  const check = new DatabaseSync(file, { readOnly: true });
  try {
    const { integrity_check: result } = check.prepare("pragma integrity_check").get();
    if (result !== "ok") throw new Error(`${basename(file)} is damaged: ${result}`);
    // An empty file passes the check above.
    if (inOrder(check).length === 0) throw new Error(`${basename(file)} is empty.`);
  } finally {
    check.close();
  }
  mkdirSync(aside, { recursive: true, mode: 0o700 });
  for (const suffix of ["", "-wal", "-shm"]) {
    if (existsSync(target + suffix))
      renameSync(target + suffix, join(aside, `replaced.sqlite${suffix}`));
  }
  copyFileSync(file, target);
}

export const list = (folder = BACKUPS) =>
  existsSync(folder)
    ? readdirSync(folder)
        .filter((f) => /^dashboard-.*\.sqlite$/.test(f))
        .sort()
    : [];

/** Keeps everything from the last 7 days that have backups, then the last one of each day for 60. */
export function prune(folder = BACKUPS) {
  const byDay = Map.groupBy(list(folder), (f) => f.slice(0, "dashboard-2026-01-02".length));
  const days = [...byDay.keys()].sort().toReversed();
  for (const [age, day] of days.entries()) {
    const files = byDay.get(day);
    const extra = age < 7 ? [] : age < 60 ? files.slice(0, -1) : files;
    for (const f of extra) rmSync(join(folder, f));
  }
}

export function stamp(date) {
  const two = (n) => String(n).padStart(2, "0");
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");
  return `${day}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}

/**
 * Downloads the live database into a file, replacing the last copy only once the new one is
 * complete. Sign-ins are left out: restoring them could let a lost phone back in.
 * An empty database never replaces a copy with rows, which may be all that is left of them.
 */
export function backupLive(file = LIVE_BACKUP, database = "dashboard") {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  inTemp((temp) => {
    const copy = downloadLive(temp, database);
    if (existsSync(file) && hasRows(file) && !hasRows(copy)) {
      throw new Error(`The live database is empty, so ${file} was kept.`);
    }
    copyFileSync(copy, `${file}.partial`);
    renameSync(`${file}.partial`, file);
  });
}

const hasRows = (file) => Object.values(countRows(file)).some((n) => n > 0);

/** Downloads the live database into a folder, and returns the file. */
function downloadLive(folder, database) {
  const dump = join(folder, "dump.sql");
  wrangler("d1", "export", database, "--remote", "--skip-confirmation", "--output", dump);
  const file = join(folder, "live.sqlite");
  // The download lists tables in any order, so links are checked at the end instead.
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: false });
  try {
    db.exec(readFileSync(dump, "utf8"));
    // Deleting only marks the space as free. Vacuum rewrites the file without what was there.
    db.exec("delete from login_sessions; vacuum;");
    if (db.prepare("pragma foreign_key_check").all().length > 0) {
      throw new Error("The downloaded copy has broken links.");
    }
  } finally {
    db.close();
  }
  return file;
}

/**
 * Replaces everything in the live database with a backup, then downloads it again to compare.
 * Cloudflare undoes the whole change if any of it fails. Who is signed in stays the same.
 */
export function replaceLive(backupFile, database = "dashboard") {
  inTemp((temp) => {
    const file = upToDate(backupFile, temp);
    const sql = join(temp, "rows.sql");
    writeFileSync(sql, replaceRows(file));
    wrangler("d1", "execute", database, "--remote", "--yes", "--file", sql);
    if (exportRows(downloadLive(temp, database)) !== exportRows(file)) {
      throw new Error("The live data doesn't match the backup.");
    }
  });
}

/** A copy of a backup with the migrations made since, so it has the tables the app has now. */
export function upToDate(backupFile, folder) {
  const state = join(folder, "up-to-date");
  migrate(state);
  restore(backupFile, state, join(folder, "empty"));
  migrate(state);
  return databaseFile(state);
}

function inTemp(work) {
  const temp = mkdtempSync(join(tmpdir(), "dashboard-"));
  try {
    return work(temp);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** SQL that swaps everything in a database for the rows in a file. */
export function replaceRows(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = exportRows(file);
    const start = rows.indexOf("\n") + 1;
    const clear = inOrder(db)
      .toReversed()
      .map((table) => `delete from "${table}";\n`);
    return rows.slice(0, start) + clear.join("") + rows.slice(start);
  } finally {
    db.close();
  }
}

export function countRows(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return Object.fromEntries(
      inOrder(db).map((t) => [t, db.prepare(`select count(*) as n from "${t}"`).get().n]),
    );
  } finally {
    db.close();
  }
}

/** Every row as SQL, for loading into a database that already has the same (empty) tables. */
export function exportRows(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const lines = ["pragma defer_foreign_keys = true;"];
    for (const table of inOrder(db)) {
      for (const row of db.prepare(`select * from "${table}" order by rowid`).all()) {
        const columns = Object.keys(row).map((c) => `"${c}"`);
        lines.push(
          `insert into "${table}" (${columns.join(", ")}) values (${Object.values(row).map(literal).join(", ")});`,
        );
      }
    }
    return `${lines.join("\n")}\n`;
  } finally {
    db.close();
  }
}

/** The app's tables, each after the ones it refers to. Sign-ins aren't part of the data. */
function inOrder(db) {
  const tables = db
    .prepare(
      `select name from sqlite_master where type = 'table' and name not like 'sqlite_%'
       and name not like '_cf_%' and name not in ('d1_migrations', 'login_sessions') order by name`,
    )
    .all()
    .map((t) => t.name);
  const done = [];
  const visit = (table) => {
    if (done.includes(table)) return;
    for (const { table: other } of db.prepare(`pragma foreign_key_list("${table}")`).all()) {
      if (other !== table) visit(other);
    }
    done.push(table);
  };
  tables.forEach(visit);
  return done;
}

function literal(value) {
  if (value === null) return "null";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return `'${value.replaceAll("'", "''")}'`;
  throw new Error(`Can't export a ${typeof value}`);
}
