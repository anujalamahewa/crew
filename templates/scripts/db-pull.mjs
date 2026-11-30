// Replaces the local database (and the files its pages show) with a fresh
// copy of production, so tests and screenshots run on live data:
//   npm run db:pull
// Settings are in scripts/db-pull.json (database, tablePrefix, files).
// 1. Exports production D1 (every table, or only those starting with
//    tablePrefix when the database is shared) to database/downloads/
//    (gitignored: personal data). The newest KEEP exports are kept.
// 2. Moves the local database and files (.wrangler/state/v3/d1 and r2) aside
//    to d1-backup and r2-backup, replacing the last backup. Stop
//    `npm run dev:api` (wrangler pages dev) first: it holds them open.
// 3. Imports the export into a fresh local database, every table created
//    before any rows (an export can insert into a table before creating one
//    it refers to), applies local migrations production doesn't have yet,
//    then copies each listed R2 object from production to local R2.
// Read-only on production: an export and object downloads change nothing.
// Shared baseline from crew's templates/scripts: don't edit per project.

// @ts-check
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const downloads = join(root, "database", "downloads");
const state = join(root, ".wrangler", "state", "v3");
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
/** Exports kept in database/downloads/. */
const KEEP = 5;

/**
 * @typedef {{ bucket: string, keys: string, contentType?: string }} Files
 * @typedef {{ database: string, tablePrefix: string | null, files?: Files[] }} Settings
 */
const settings = /** @type {Settings} */ (
  JSON.parse(readFileSync(join(root, "scripts", "db-pull.json"), "utf8"))
);
const DB = settings.database;

/** Runs wrangler, its output shown as it goes. */
const run = (/** @type {string[]} */ args) =>
  execFileSync(process.execPath, [wrangler, ...args], {
    cwd: root,
    stdio: "inherit",
  });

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

/** Moves a local state folder to <name>-backup, replacing the last one. */
function backUp(/** @type {string} */ name) {
  const dir = join(state, name);
  if (!existsSync(dir)) return;
  const backup = join(state, `${name}-backup`);
  rmSync(backup, { recursive: true, force: true });
  try {
    renameSync(dir, backup);
  } catch (err) {
    throw new Error(
      `Couldn't move .wrangler/state/v3/${name}: stop \`npm run dev:api\` (wrangler pages dev) and try again`,
      { cause: err },
    );
  }
}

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

console.log(`1. Exporting ${DB} from production…`);
/** @type {string[]} */
let tables = [];
if (settings.tablePrefix) {
  const prefix = settings.tablePrefix;
  tables = query(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    "--remote",
  )
    .map((row) => String(row.name))
    .filter((name) => name.startsWith(prefix));
  if (!tables.length)
    throw new Error(`Production has no tables starting with ${prefix}`);
  console.log(`   Tables: ${tables.join(", ")}`);
}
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
  ...tables.flatMap((t) => ["--table", t]),
  `--output=${file}`,
]);
for (const old of readdirSync(downloads)
  .filter((f) => f.startsWith(`${DB}-`) && /-\d{4}\.sql$/.test(f))
  .toSorted()
  .slice(0, -KEEP))
  rmSync(join(downloads, old), { force: true });

console.log("\n2. Backing up the local database and files…");
backUp("d1");
backUp("r2");

console.log(`\n3. Importing ${name}.sql into a fresh local database…`);
const importFile = join(downloads, "pull-import.sql");
writeFileSync(importFile, tablesFirst(readFileSync(file, "utf8")));
try {
  run(["d1", "execute", DB, "--local", `--file=${importFile}`]);
} finally {
  rmSync(importFile, { force: true });
}
run(["d1", "migrations", "apply", DB, "--local"]);

const tmp = join(downloads, "object.tmp");
try {
  for (const { bucket, keys, contentType } of settings.files ?? []) {
    const list = query(keys, "--local").map((row) => String(row.key));
    console.log(`\nCopying ${list.length} object(s) from R2 ${bucket}…`);
    for (const key of list) {
      run([
        "r2",
        "object",
        "get",
        `${bucket}/${key}`,
        "--remote",
        `--file=${tmp}`,
      ]);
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
  "\nDone: the local database and files are a copy of production (the old ones are in .wrangler/state/v3/d1-backup and r2-backup).",
);
