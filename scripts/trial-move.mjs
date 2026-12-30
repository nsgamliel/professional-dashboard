// Proves the data can move to a new database, the way it will move to Cloudflare.
//
// npm run db:trial-move              tries it with a copy of your real data
// npm run db:trial-move -- --sample  tries it with made-up data (part of npm run check)
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  backup,
  databaseFile,
  exportRows,
  LOCAL_STATE,
  migrate,
  replaceRows,
  restore,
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

  migrate(at("restored"));
  restore(copy, at("restored"), at("replaced"));
  assert.equal(exportRows(databaseFile(at("restored"))), rows, "The restored data is different");

  const count = rows.split("\ninsert into ").length - 1;
  console.log(`Moved and restored ${count} rows with nothing lost or changed.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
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
