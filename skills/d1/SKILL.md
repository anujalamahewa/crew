---
name: d1
description: Cloudflare D1 and Wrangler rules for this workspace's projects - prepared statements and bindings, batch transactions, migrations and the d1_migrations table, local vs remote, schema dumps, data health, Time Travel and exports, shared-database prefixes, limits and production safety. Use when changing a schema, writing or reviewing SQL, checking data, or running migrations.
---

# D1 and Wrangler

Shared rules for the small D1 databases behind these projects: one SQLite database per site (or a shared one with a table prefix), a `DB` binding in `wrangler.toml`, and Wrangler from the project root. The goal is that a migration is boring, a query is bound and fast, and production only changes when someone said so.

**The project comes first.** `CLAUDE.md` names the database, binding, scripts and any shared-database prefix, and it wins over this skill. The user's brief wins over both. When a choice is the owner's (deleting data, a destructive migration, a restore), ask; don't decide.

## Local and remote

- `--local` is the dev copy under `.wrangler/`; `--remote` is production. Every command takes one; without it, Wrangler uses the local copy for `execute` and asks for `migrations apply`.
- Add `--json` to `wrangler d1 execute` when a script needs to parse the result.
- Useful commands (the project's scripts wrap some of them):

```bash
wrangler d1 info <database>
wrangler d1 execute <database> --local --command "SELECT ..."
wrangler d1 execute <database> --remote --json --command "SELECT ..."
wrangler d1 migrations list <database> --remote
wrangler d1 migrations apply <database> --local
wrangler d1 export <database> --remote --output=database/downloads/<database>.sql
```

- `wrangler d1 export` is read-only on the source. Imports and restores are writes.
- A local `wrangler pages dev` and the project's scripts share the same `.wrangler/` state. Stop a running `dev:api` before a pull or a migration that replaces the local database.

## Queries

1. **Bind, never interpolate.** `db.prepare("... WHERE email = ?").bind(email)`; values for `LIMIT`/`OFFSET` too. A column or table name can't be bound: whitelist it against a fixed list.
2. **Respect the limits that change code:** 100 bound parameters per query, 100 KB per SQL statement, 50 bytes for a `LIKE`/`GLOB` pattern, 2 MB per row, 30 seconds per query. Chunk a large `IN (...)` list or a bulk update; use `instr()` for search (D1 rejects long `LIKE` patterns).
3. **Batch multi-write work.** `db.batch([...])` sends the statements in one call and one transaction: if one fails, the batch is rolled back. A batch counts as one query against the invocation limit. It isn't an interactive transaction: there's no `BEGIN`/`COMMIT` across calls.
4. **Use SQLite properly.** `datetime('now')` is UTC text; format for display in the app. `PRAGMA table_info`, `index_list` and `foreign_key_list` inspect the schema. `EXPLAIN QUERY PLAN` shows a missing index. `RETURNING` works for a write that needs the row back. Foreign keys are enforced per connection; don't rely on cascade unless the schema says so.
5. **Keep queries sargable.** Filter and sort on indexed columns; don't wrap an indexed column in a function; add an index in the same migration as the query that needs it. Prefer keyset pagination for large tables, and always cap `LIMIT`.

## Migrations

- `database/migrations/NNN_description.sql`, applied in filename order; Wrangler records each file's name in `d1_migrations`. Never edit or rename an applied file; write a new migration.
- Prefer additive changes: a new table, a nullable column, an index. A migration must keep the live (old) code working until the new code deploys. Dropping or renaming something the old code reads is split in two, or applied after the deploy, and the user is told.
- No `BEGIN`/`COMMIT` in a migration file: Wrangler runs each migration in a transaction.
- Try it on real data first: the project's pull script copies production to the local database, then applies local migrations. Otherwise `migrations apply --local`.
- Regenerate and commit the schema with the migration (`npm run db:schema`, or the project's command).
- Check what's pending on production with `migrations list --remote`, apply with the project's `db:migrate:remote` once the gate passes, then push at once. Never apply a migration from a branch that isn't about to ship.
- A migration that fails on production leaves the migration unrecorded; fix forward with a new file. Don't hand-edit `d1_migrations`.

## Backups and rollback

- Time Travel is always on: restore to any minute in the last 7 days on Workers Free, 30 days on Workers Paid. Check a point with `wrangler d1 time-travel info <database> --timestamp=...`, then `wrangler d1 time-travel restore <database> --bookmark=...` (or `--timestamp=...`).
- A restore overwrites the database in place and is destructive: it needs explicit approval, and the restore prints a bookmark that undoes it. Note it before proceeding.
- For a longer-kept backup, `wrangler d1 export` to `database/downloads/` (gitignored, personal data). Keep the export until the deploy is confirmed. An export makes the whole database refuse queries while it runs (D1 error 7500, every site on a shared database) and can't overlap another: never run one routinely, e.g. before every build or test run; `npm run db:pull` reads with plain queries instead.
- A failed migration is recovered by restoring to the bookmark before it, then fixing the migration; never by editing applied files.

## Data health

When checking a database, look for: pending migrations local and remote; a table or column the code uses that's missing on one side; missing indexes; nulls in columns the code assumes; orphaned rows (a foreign key with no parent); duplicates a unique index should have prevented; rows stuck in a processing state; the latest sync/import result and its failures; and row counts that jumped. Read-only queries only; report the query, the numbers and the fix.

## Shared databases

- A database shared by several projects uses a table prefix per project (`offers_`, `family_`, ...), named in `CLAUDE.md`/`scripts/db/pull.json`.
- Touch only your project's tables. A query across prefixes needs a documented contract; don't add a join or a migration that changes another project's tables.
- A pull with a `tablePrefix` exports and imports only that project's tables; verify the prefix before dropping or importing anything.

## Safety

- Production is read-only by default. A `SELECT`, `PRAGMA`, `info`, `migrations list` or `time-travel info` is fine; anything that writes needs explicit approval in the task, with the exact command and why.
- Never run `DROP`, `DELETE` or a data-changing `UPDATE` without a `WHERE` and a `SELECT COUNT(*)` using the same condition first. Never print a secret or personal data from a row.
- Project rules win: a row that's soft-deleted (`is_active = 0`) is never deleted; a backup or export stays gitignored.
