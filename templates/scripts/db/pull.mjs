// Replaces the local database (and the files its pages show) with a fresh
// copy of production, so tests and screenshots run on live data:
//   npm run db:pull
// Settings are in scripts/db/pull.json (database, tablePrefix, files).
// 1. Exports production D1 (every table, or only those starting with
//    tablePrefix, one prefix or a list, when the database is shared) to
//    database/downloads/ (gitignored: personal data). The newest KEEP exports
//    are kept.
// 2. Saves the local copy of the same tables to database/downloads/
//    <database>-local-backup.sql, then drops them from the local database,
//    each after the tables that refer to it.
// 3. Imports the export, every table created before any rows (an export can
//    insert into a table before creating one it refers to), then creates the
//    indexes, triggers and views production has on those tables (an export of
//    only some tables leaves them out), applies local migrations production
//    doesn't have yet, then copies each listed R2 object from production over
//    the local one. A missing object stops the pull, unless its entry in
//    files says "optional": true (a key only some rows have, e.g. an older
//    format): then it's skipped.
// With --build (for a project whose build runs it first, e.g.
// "build": "node scripts/db/pull.mjs --build && ..."), it's skipped in CI,
// and a failure (offline, no Cloudflare login) only warns, so the build goes
// on: a static build doesn't need the data.
// Works while `npm run dev:api` (wrangler pages dev) is running: it sees the
// fresh data at once. Read-only on production: an export, its queries and
// object downloads change nothing.
// Shared baseline from crew's templates: settings go in scripts/db/pull.json.

// @ts-check
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const downloads = join(root, "database", "downloads");
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
/** Exports kept in database/downloads/. */
const KEEP = 5;

/**
 * @typedef {{ bucket: string, keys: string, contentType?: string, optional?: boolean }} Files
 * @typedef {{ database: string, tablePrefix: string | string[] | null, files?: Files[] }} Settings
 */
const settings = /** @type {Settings} */ (
  JSON.parse(readFileSync(join(root, "scripts", "db", "pull.json"), "utf8"))
);
const DB = settings.database;
/** The table prefixes this pull copies; none: every table. */
const prefixes = [settings.tablePrefix ?? []].flat();

/** Runs wrangler, its output shown as it goes. */
const run = (/** @type {string[]} */ args) =>
  execFileSync(process.execPath, [wrangler, ...args], {
    cwd: root,
    stdio: "inherit",
  });

/**
 * Downloads an object from production R2 to `to`; false when it's `optional`
 * and isn't there. Any other failure throws.
 */
function download(
  /** @type {string} */ object,
  /** @type {string} */ to,
  /** @type {boolean} */ optional,
) {
  const args = ["r2", "object", "get", object, "--remote", `--file=${to}`];
  if (!optional) {
    run(args);
    return true;
  }
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [wrangler, ...args],
    { cwd: root, encoding: "utf8" },
  );
  if (status === 0) return true;
  if (/specified key does not exist/i.test(stdout + stderr)) return false;
  throw new Error(`Couldn't download ${object}:\n${stdout}${stderr}`);
}

/** Runs a query and returns its rows. */
function query(/** @type {string} */ sql, /** @type {string} */ where) {
  const out = execFileSync(
    process.execPath,
    [wrangler, "d1", "execute", DB, where, "--json", "--command", sql],
    { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  return (
    /** @type {{ results: Record<string, unknown>[] }[]} */ (JSON.parse(out))[0]
      ?.results ?? []
  );
}

/** Whether a table is one this pull copies (never SQLite's or Cloudflare's). */
const copied = (/** @type {string} */ name) =>
  !name.startsWith("sqlite_") &&
  !name.startsWith("_cf_") &&
  (!prefixes.length || prefixes.some((p) => name.startsWith(p)));

/** The tables this pull replaces in a database. */
function tablesIn(/** @type {string} */ where) {
  return query(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    where,
  )
    .map((row) => String(row.name))
    .filter(copied);
}

/**
 * The local tables in the order they can be dropped: each after every table
 * that refers to it (a table dropped before one referring to it makes that
 * one's DROP fail with "no such table").
 */
function childrenFirst(/** @type {string[]} */ tables) {
  /** @type {Map<string, Set<string>>} */
  const children = new Map(tables.map((t) => [t, new Set()]));
  for (const row of query(
    `SELECT m.name AS child, p."table" AS parent FROM sqlite_master m
      JOIN pragma_foreign_key_list(m.name) p WHERE m.type = 'table'`,
    "--local",
  )) {
    const child = String(row.child);
    const parent = String(row.parent);
    if (child !== parent && children.has(child))
      children.get(parent)?.add(child);
  }
  /** @type {string[]} */
  const order = [];
  const visit = (/** @type {string} */ t, /** @type {Set<string>} */ seen) => {
    if (order.includes(t) || seen.has(t)) return;
    seen.add(t);
    for (const c of children.get(t) ?? []) visit(c, seen);
    order.push(t);
  };
  for (const t of tables) visit(t, new Set());
  return order;
}

/** `--table` options for an export of only these tables (none: every table). */
const tableArgs = (/** @type {string[]} */ tables) =>
  prefixes.length ? tables.flatMap((t) => ["--table", t]) : [];

/**
 * The export with every CREATE TABLE moved before the first row, so no row
 * refers to a table that doesn't exist yet. Indexes, triggers and views stay
 * at the end, after the rows.
 */
function tablesFirst(/** @type {string} */ sql) {
  const lines = sql.split("\n");
  const end = lines.findIndex((l) =>
    /^CREATE (UNIQUE INDEX|INDEX|TRIGGER|VIEW)/.test(l),
  );
  const last = end === -1 ? lines.length : end;
  const starts = lines
    .slice(0, last)
    .flatMap((l, i) => (l.startsWith("CREATE TABLE") ? [i] : []));
  const first = starts[0];
  if (first === undefined) throw new Error("The export has no tables");
  /** @type {string[]} */
  const creates = [];
  /** @type {string[]} */
  const rows = [];
  starts.forEach((start, n) => {
    const block = lines.slice(start, starts[n + 1] ?? last);
    // The CREATE TABLE runs to the first line ending in ";".
    const close = block.findIndex((l) => l.trimEnd().endsWith(";"));
    creates.push(...block.slice(0, close + 1));
    rows.push(...block.slice(close + 1));
  });
  return [
    ...lines.slice(0, first),
    ...creates,
    ...rows,
    ...lines.slice(last),
  ].join("\n");
}

/**
 * Production's indexes, triggers and views on the copied tables that the
 * local database doesn't have after the import, to create.
 */
function missingExtras() {
  const sql = `SELECT type, name, tbl_name, sql FROM sqlite_master
    WHERE type IN ('index', 'trigger', 'view') AND sql IS NOT NULL
    ORDER BY CASE type WHEN 'index' THEN 0 WHEN 'view' THEN 1 ELSE 2 END, name`;
  const local = new Set(query(sql, "--local").map((row) => String(row.name)));
  return query(sql, "--remote").filter(
    (row) => copied(String(row.tbl_name)) && !local.has(String(row.name)),
  );
}

function pull() {
  console.log(`1. Exporting ${DB} from production…`);
  const tables = tablesIn("--remote");
  if (!tables.length)
    throw new Error(
      `Production has no tables${prefixes.length ? ` starting with ${prefixes.join(", ")}` : ""}`,
    );
  console.log(`   Tables: ${tables.join(", ")}`);
  mkdirSync(downloads, { recursive: true });
  // Sri Lanka's date and time (UTC+5:30): the name sorts by when it was taken.
  const lk = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString();
  const name = `${DB}-${lk.slice(0, 10)}-${lk.slice(11, 13)}${lk.slice(14, 16)}`;
  const file = join(downloads, `${name}.sql`);
  run([
    "d1",
    "export",
    DB,
    "--remote",
    ...tableArgs(tables),
    `--output=${file}`,
  ]);
  for (const old of readdirSync(downloads)
    .filter((f) => f.startsWith(`${DB}-`) && /-\d{4}\.sql$/.test(f))
    .toSorted()
    .slice(0, -KEEP))
    rmSync(join(downloads, old), { force: true });

  const local = tablesIn("--local");
  if (local.length) {
    const backup = join(downloads, `${DB}-local-backup.sql`);
    console.log(
      `\n2. Backing up the local ${local.join(", ")} to ${backup}, then dropping them…`,
    );
    run([
      "d1",
      "export",
      DB,
      "--local",
      ...tableArgs(local),
      `--output=${backup}`,
    ]);
    run([
      "d1",
      "execute",
      DB,
      "--local",
      "--command",
      [
        "PRAGMA defer_foreign_keys = on",
        ...childrenFirst(local).map((t) => `DROP TABLE IF EXISTS "${t}"`),
      ].join("; "),
    ]);
  } else {
    console.log("\n2. The local database has none of these tables yet.");
  }

  console.log(`\n3. Importing ${name}.sql into the local database…`);
  const importFile = join(downloads, "pull-import.sql");
  writeFileSync(importFile, tablesFirst(readFileSync(file, "utf8")));
  try {
    run(["d1", "execute", DB, "--local", `--file=${importFile}`]);
    const extras = missingExtras();
    if (extras.length) {
      console.log(
        `   Adding production's ${extras.map((e) => `${e.type} ${e.name}`).join(", ")}`,
      );
      writeFileSync(importFile, extras.map((e) => `${e.sql};`).join("\n"));
      run(["d1", "execute", DB, "--local", `--file=${importFile}`]);
    }
  } finally {
    rmSync(importFile, { force: true });
  }
  run(["d1", "migrations", "apply", DB, "--local"]);

  const tmp = join(downloads, "object.tmp");
  try {
    for (const { bucket, keys, contentType, optional } of settings.files ??
      []) {
      const list = query(keys, "--local").map((row) => String(row.key));
      console.log(`\nCopying ${list.length} object(s) from R2 ${bucket}…`);
      for (const key of list) {
        if (!download(`${bucket}/${key}`, tmp, optional ?? false)) {
          console.log(`   Not in production, skipped: ${key}`);
          continue;
        }
        run([
          "r2",
          "object",
          "put",
          `${bucket}/${key}`,
          `--file=${tmp}`,
          ...(contentType ? [`--content-type=${contentType}`] : []),
          "--local",
        ]);
      }
    }
  } finally {
    rmSync(tmp, { force: true });
  }

  console.log(
    `\nDone: the local database and files are a copy of production (the old local tables are in database/downloads/${DB}-local-backup.sql).`,
  );
}

if (process.argv.includes("--build")) {
  if (process.env.CI) {
    console.log("db:pull: skipped in CI.");
  } else {
    try {
      pull();
    } catch (err) {
      console.warn(
        `\nWARNING: couldn't copy production to the local database, building without it.\n${err instanceof Error ? err.message : err}\n`,
      );
    }
  }
} else {
  pull();
}
