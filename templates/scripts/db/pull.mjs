// Replaces the local database (and the files its pages show) with a fresh
// copy of production, so tests and screenshots run on live data:
//   npm run db:pull
// Settings are in scripts/db/pull.json (database, tablePrefix, files).
// 1. Reads production D1 with plain queries: the schema of every table (or
//    only those starting with tablePrefix, one prefix or a list, when the
//    database is shared), with its indexes, triggers and views, and every
//    row. Not `wrangler d1 export`: an export makes the whole database
//    refuse queries while it runs (every site using a shared one), and an
//    export of only some tables leaves out their indexes and triggers. The
//    copy is saved to database/downloads/ (gitignored: personal data); the
//    newest KEEP are kept.
// 2. Saves the local copy of the same tables the same way to
//    database/downloads/<database>-local-backup.sql.
// 3. Replaces the local tables with production's in one file, run as a whole
//    (a failure leaves the local database as it was): drops them (each after
//    the tables that refer to it), creates production's, inserts the rows,
//    then the indexes, views and triggers. Then applies local migrations
//    production doesn't have yet, and copies each listed R2 object from
//    production over the local one. A missing object stops the pull, unless
//    its entry in files says "optional": true (a key only some rows have,
//    e.g. an older format): then it's skipped.
// A step that meets a busy database (the local one still locked by the step
// before, or production briefly refusing queries) is tried again after a
// wait.
// With --build (for a project whose build runs it first, e.g.
// "build": "node scripts/db/pull.mjs --build && ..."), it's skipped in CI,
// and a failure (offline, no Cloudflare login) only warns, so the build goes
// on: a static build doesn't need the data.
// Works while `npm run dev:api` (wrangler pages dev) is running: it sees the
// fresh data at once. Read-only on production: queries and object downloads
// change nothing.
// Shared baseline from crew's templates: settings go in scripts/db/pull.json.

// @ts-check
import { spawnSync } from "node:child_process";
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
/** Copies of production kept in database/downloads/. */
const KEEP = 5;

/**
 * @typedef {{ bucket: string, keys: string, contentType?: string, optional?: boolean }} Files
 * @typedef {{ database: string, tablePrefix: string | string[] | null, files?: Files[] }} Settings
 * @typedef {Record<string, unknown>} Row
 */
const settings = /** @type {Settings} */ (
  JSON.parse(readFileSync(join(root, "scripts", "db", "pull.json"), "utf8"))
);
const DB = settings.database;
/** The table prefixes this pull copies; none: every table. */
const prefixes = [settings.tablePrefix ?? []].flat();

/**
 * Failures that pass: the local database still locked by the wrangler run
 * just before, or production refusing queries for a moment (an export of the
 * database running, or D1's internal error 7500).
 */
const BUSY = /SQLITE_BUSY|database is locked|long-running export|code: 7500/i;
/** Seconds to wait before each retry of a BUSY failure. */
const WAITS = [5, 10, 20, 40];

/**
 * Runs wrangler and returns its output (shown too, unless `quiet`), retrying
 * a BUSY failure. Every step it runs is safe to repeat: a failed one changes
 * nothing (a query, or one file run as a whole).
 */
function wrangle(/** @type {string[]} */ args, { quiet = false } = {}) {
  for (let attempt = 0; ; attempt++) {
    const { status, stdout, stderr, error } = spawnSync(
      process.execPath,
      [wrangler, ...args],
      { cwd: root, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 },
    );
    if (error) throw error;
    // A quiet run's output (--json: its error too) is shown when it fails.
    if (!quiet || status !== 0) process.stdout.write(stdout);
    process.stderr.write(stderr);
    if (status === 0) return stdout;
    const wait = WAITS[attempt];
    if (wait === undefined || !BUSY.test(stdout + stderr))
      throw new Error(`wrangler ${args.slice(0, 3).join(" ")} failed`);
    console.log(`   Busy, trying again in ${wait}s…`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait * 1000);
  }
}

/** Runs wrangler, its output shown. */
const run = (/** @type {string[]} */ args) => void wrangle(args);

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

/** Runs one or more statements; the rows of each, in order. */
function queries(/** @type {string} */ sql, /** @type {string} */ where) {
  const out = wrangle(
    ["d1", "execute", DB, where, "--json", "--command", sql],
    {
      quiet: true,
    },
  );
  return /** @type {{ results?: Row[] }[]} */ (JSON.parse(out)).map(
    (r) => r.results ?? [],
  );
}

/** Runs a query and returns its rows. */
const query = (/** @type {string} */ sql, /** @type {string} */ where) =>
  queries(sql, where)[0] ?? [];

/** Whether a table is one this pull copies (never SQLite's or Cloudflare's). */
const copied = (/** @type {string} */ name) =>
  !name.startsWith("sqlite_") &&
  !name.startsWith("_cf_") &&
  (!prefixes.length || prefixes.some((p) => name.startsWith(p)));

/** A value from D1's JSON as an SQL literal (a BLOB comes as a byte list). */
function literal(/** @type {unknown} */ value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" || typeof value === "bigint")
    return String(value);
  if (typeof value === "boolean") return value ? "1" : "0";
  if (Array.isArray(value))
    return `X'${Buffer.from(/** @type {number[]} */ (value)).toString("hex")}'`;
  return `'${String(value).replaceAll("'", "''")}'`;
}

/** A schema row's statement. */
const create = (/** @type {Row} */ row) => `${row.sql};`;

/**
 * A database's copied tables, as SQL that makes them: the CREATE TABLEs, an
 * INSERT per row, then the indexes, views and triggers (in that order).
 */
function snapshot(/** @type {string} */ where) {
  const schema = query(
    `SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL
      ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1
        WHEN 'view' THEN 2 ELSE 3 END, name`,
    where,
  ).filter((row) => copied(String(row.tbl_name)));
  const tables = schema
    .filter((row) => row.type === "table")
    .map((row) => String(row.name));
  const rows = tables.length
    ? queries(tables.map((t) => `SELECT * FROM "${t}"`).join(";\n"), where)
    : [];
  const inserts = tables.flatMap((table, i) =>
    (rows[i] ?? []).map((row) => {
      const columns = Object.keys(row);
      return `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map((c) => literal(row[c])).join(", ")});`;
    }),
  );
  return {
    tables,
    rows: inserts.length,
    sql: [
      ...schema.filter((row) => row.type === "table").map(create),
      ...inserts,
      ...schema.filter((row) => row.type !== "table").map(create),
    ].join("\n"),
  };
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

function pull() {
  console.log(`1. Reading ${DB} from production…`);
  const fresh = snapshot("--remote");
  if (!fresh.tables.length)
    throw new Error(
      `Production has no tables${prefixes.length ? ` starting with ${prefixes.join(", ")}` : ""}`,
    );
  console.log(
    `   ${fresh.rows} rows in ${fresh.tables.length} tables: ${fresh.tables.join(", ")}`,
  );
  mkdirSync(downloads, { recursive: true });
  // Sri Lanka's date and time (UTC+5:30): the name sorts by when it was taken.
  const lk = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString();
  const name = `${DB}-${lk.slice(0, 10)}-${lk.slice(11, 13)}${lk.slice(14, 16)}`;
  writeFileSync(join(downloads, `${name}.sql`), `${fresh.sql}\n`);
  for (const old of readdirSync(downloads)
    .filter((f) => f.startsWith(`${DB}-`) && /-\d{4}\.sql$/.test(f))
    .toSorted()
    .slice(0, -KEEP))
    rmSync(join(downloads, old), { force: true });

  const backup = join(downloads, `${DB}-local-backup.sql`);
  const local = snapshot("--local");
  if (local.tables.length) {
    console.log(
      `\n2. Backing up the local ${local.rows} rows in ${local.tables.length} tables to ${backup}…`,
    );
    writeFileSync(backup, `${local.sql}\n`);
  } else {
    console.log("\n2. The local database has none of these tables yet.");
  }

  console.log(`\n3. Replacing the local tables with ${name}.sql…`);
  const importFile = join(downloads, "pull-import.sql");
  writeFileSync(
    importFile,
    [
      "PRAGMA defer_foreign_keys = on;",
      ...childrenFirst(local.tables).map((t) => `DROP TABLE "${t}";`),
      fresh.sql,
    ].join("\n"),
  );
  try {
    run(["d1", "execute", DB, "--local", `--file=${importFile}`]);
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
    `\nDone: the local database and files are a copy of production (the old local tables are in ${backup}).`,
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
