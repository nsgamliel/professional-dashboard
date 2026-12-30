// Proves the data can move to a new database, the way it will move to Cloudflare.
//
// npm run db:trial-move              tries it with a copy of your real data
// npm run db:trial-move -- --sample  tries it with made-up data (part of npm run check)
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  backup,
  countRows,
  databaseFile,
  exportRows,
  LOCAL_STATE,
  migrate,
  replaceRows,
  restore,
  upToDate,
  wrangler,
} from "./database.mjs";

const temp = mkdtempSync(join(tmpdir(), "dashboard-move-"));
const at = (name) => join(temp, name);
try {
  let source = LOCAL_STATE;
  if (process.argv.includes("--sample")) {
    source = at("sample");
    migrate(source);
    addSampleRows(databaseFile(source));
  }
  const copy = backup(source, at("backups"));
  if (!copy) throw new Error("There is no local database yet. Run the app once first.");
  const rows = exportRows(copy);

  migrate(at("moved"));
  writeFileSync(at("rows.sql"), rows);
  const load = (sql) => {
    const target = ["--local", "--persist-to", at("moved")];
    wrangler("d1", "execute", "dashboard", ...target, "--yes", "--file", at(sql));
  };
  load("rows.sql");
  assert.equal(exportRows(databaseFile(at("moved"))), rows, "The moved data is different");

  // The same again over rows that are already there, the way a backup goes back to the live site.
  writeFileSync(at("replace.sql"), replaceRows(copy));
  load("replace.sql");
  assert.equal(exportRows(databaseFile(at("moved"))), rows, "The replaced data is different");

  // A backup from before some of the tables existed. What's in the newer ones has to go too.
  const old = at("old.sqlite");
  makeOldBackup(old);
  const upgraded = upToDate(old, temp);
  writeFileSync(at("old.sql"), replaceRows(upgraded));
  load("old.sql");
  assert.equal(countRows(databaseFile(at("moved"))).projects, 1);
  assert.equal(countRows(databaseFile(at("moved"))).list_items, 0, "Newer rows were left behind");
  assert.equal(exportRows(databaseFile(at("moved"))), exportRows(upgraded));

  migrate(at("restored"));
  restore(copy, at("restored"), at("replaced"));
  assert.equal(exportRows(databaseFile(at("restored"))), rows, "The restored data is different");

  const count = rows.split("\ninsert into ").length - 1;
  console.log(`Moved and restored ${count} rows with nothing lost or changed.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

/** As the first migration left it. */
function makeOldBackup(file) {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("../migrations/0000_projects.sql", import.meta.url), "utf8"));
  db.exec(`create table d1_migrations (
      id integer primary key autoincrement, name text unique,
      applied_at timestamp default current_timestamp not null
    );
    insert into d1_migrations (name) values ('0000_projects.sql');
    insert into projects (name, created_at, updated_at) values ('Old', '2026-01-02', '2026-01-02');`);
  db.close();
}

function addSampleRows(file) {
  const db = new DatabaseSync(file);
  const add = (table, row) => {
    const names = Object.keys(row);
    db.prepare(
      `insert into ${table} (${names.join(", ")}) values (${names.map(() => "?").join(", ")})`,
    ).run(...Object.values(row));
  };
  const tricky = `It's "quoted"; -- not a comment\nSecond line, with é and 🎾 and \\n`;
  const time = "2026-01-02T03:04:05.678Z";
  const dates = { created_at: time, updated_at: time };
  add("projects", { id: 3, name: "Demo", goal: tricky, ...dates });
  add("features", {
    id: 8,
    project_id: 3,
    number: 1,
    title: tricky,
    ask: tricky,
    ask_kind: "question",
    created_by: "claude",
    ...dates,
  });
  add("checklist_items", { feature_id: 8, text: "One", done: 1 });
  add("notes", { feature_id: 8, author: "you", body: tricky, created_at: time });
  const decision = { project_id: 3, decided_on: "2026-01-02", created_at: time };
  add("decisions", { id: 1, number: 1, title: "Old", ...decision });
  add("decisions", { id: 2, number: 2, title: "New", ...decision });
  // The first decision refers to a later one, which is the hard case when loading rows in order.
  db.exec("update decisions set status = 'superseded', superseded_by_id = 2 where id = 1");
  add("feature_decisions", { feature_id: 8, decision_id: 2 });
  add("events", { project_id: 3, feature_id: 8, actor: "you", text: tricky, created_at: time });
  add("events", { actor: "you", text: "Not about a project", created_at: time });
  add("job_searches", { id: 2, name: tricky, active: 1, created_at: time });
  add("applications", {
    id: 5,
    company: tricky,
    link_key: "example.com/1",
    search_id: 2,
    ...dates,
  });
  add("applications", { id: 6, role: "No link", ...dates });
  add("application_notes", { application_id: 5, author: "you", body: tricky, created_at: time });
  add("events", { application_id: 5, actor: "you", text: "Added", created_at: time });
  add("list_days", { day: "2026-01-02" });
  add("list_items", {
    text: tricky,
    category: "projects",
    feature_id: 8,
    day: "2026-01-02",
    position: 1,
    created_at: time,
  });
  db.close();
}
