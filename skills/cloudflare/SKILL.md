---
name: cloudflare
description: Cloudflare rules for Next.js static sites on Pages - Pages Functions and their middleware, bindings, D1, R2, scheduled Workers, Wrangler config and commands, secrets, local development, `_headers` and `_redirects`, caching, logs, deployment and rollback. Use when adding or changing a Pages Function, a binding, an R2 upload, a Worker, wrangler.toml, a secret, `_headers`/`_redirects`, a deploy workflow or a production question. The project's CLAUDE.md wins where they differ.
---

# Cloudflare Pages, Functions, D1, R2 and Workers

Shared rules for small Next.js sites built with `output: 'export'` and deployed by Cloudflare Pages. The static files come from `out/`; everything that needs a server is a Pages Function in `functions/` or a Worker in `workers/`. The goal is a small, predictable deployment: public files stay public, bindings and secrets are explicit, and a failure is a JSON error with a log line, not an HTML stack or a silent 1101.

**The project comes first.** `CLAUDE.md` holds its project name, bindings, ports, deploy command, data rules and exceptions, and it wins over this skill. Read `wrangler.toml` (or `wrangler.jsonc`), `package.json`, `functions/` and `.github/workflows/deploy.yml` before changing anything. The owner decides a new binding, a compatibility-date jump, a public route, a secret rotation or anything that writes production.

## Pages Functions

- **The path is the route.** `functions/api/offers/[id].ts` serves `/api/offers/:id`; `functions/api/_middleware.ts` runs before every `/api/*` function, including ones that don't exist. A top-level `functions/<name>.ts` would clash with a page, so all API code stays under `functions/api/`.
- **One handler per method.** Export `onRequestGet`, `onRequestPost`, `onRequestPut`, `onRequestPatch`, `onRequestDelete` (or a catch-all `onRequest` only when every method does the same thing). An unhandled method is a 405, an unknown path a 404, a thrown error a 500: the middleware turns all three into JSON. Don't catch an error only to return 500 yourself.
- **The context:** `{ request, env, params, data, next, waitUntil }`. `env` is typed from `wrangler.toml` by `wrangler types` (`worker-configuration.d.ts`); never hand-write or edit that file. `params` comes from the dynamic file name. `data` carries what a parent middleware set. `waitUntil()` keeps a log, email or cache write alive after the response.
- **Middleware order:** `export const onRequest = [logCalls, errors, apiGuard]` runs in that order (the first sees the final response). Call `next()` exactly once and return its `Response`. A middleware that returns without `next()` is the answer. Keep the deny-by-default access map in one place: a new path with no entry must be admin-only or absent, never public. Start from `templates/functions/api/_middleware.ts`.
- **Requests:** `request.json()` throws on bad JSON, so wrap it (`readBody()` in `templates/src/lib/server/http.ts` returns an object or null). Cap the body before parsing where the platform allows; validate every field, method and query parameter. Never pass a client string to SQL, a file path or an outbound URL.
- **Responses:** `json(body, status)` for JSON, `Response.json` otherwise; set `cache-control: no-store` on anything a user can change, and `x-content-type-options: nosniff` on files. `_headers` does not apply to Functions responses: set their headers in the middleware or the handler. Return generic 401/403/500 text and log the detail.
- **Types:** `PagesFunction<Env>` for a handler, `PagesFunction<Env, "id">` when `params.id` matters. Run `npm run typecheck` after a binding change; it runs `wrangler types` in the projects that have it.

## Wrangler config and bindings

- `wrangler.toml` (or `wrangler.jsonc`) holds `name`, `pages_build_output_dir = "out"`, `compatibility_date`, `[vars]`, and the bindings. `compatibility_date` is a decision, not a version to bump with the others: it changes runtime behaviour.
- **D1:** `[[d1_databases]] binding = "DB"`, `database_name`, `database_id`, `migrations_dir = "database/migrations"`. Local state is under `.wrangler/` (gitignored); the remote database is separate. `wrangler d1 migrations apply <database> --local` for local, `--remote` only when the task says so and the code is ready to ship.
- **R2:** `[[r2_buckets]] binding = "MY_BUCKET"`, `bucket_name`; generate keys on the server (never the client's file name), cap type and size, check magic bytes, strip EXIF, and serve with a content type, `nosniff` and a private/immutable cache as appropriate.
- **Secrets:** `wrangler pages secret put <NAME> --project-name <project>` in production; `.dev.vars` locally. `.dev.vars` and `.env*` are gitignored and never printed. A `NEXT_PUBLIC_*` value or `[vars]` value is public forever: only the Google client id and similar public constants belong there.
- **Generated types:** `npm run cf-typegen` (`wrangler types`) writes `worker-configuration.d.ts`; the gate runs it before `tsc`. Add a new binding, re-run it, and let the type error find every place that needs the binding.

## Local development

- `npm run dev` is `next dev` on the project's port; the browser opens `http://127.0.0.1:<port>`. `next.config.ts` proxies `/api/:path*` to `npm run dev:api` (`wrangler pages dev` on a second, internal port) in development only. Never open `localhost`: Google's redirect URI and the Maps key match `127.0.0.1` exactly.
- `npm run dev:api` needs a build for `out/` when it serves the static files; in the projects it proxies the API only. `.dev.vars` supplies local secrets, and local D1 is under `.wrangler/state`.
- `npx wrangler pages dev out --port <PORT>` serves the real static export with `functions/`, `_headers` and `_redirects`, on a local database. The smoke test uses it; use the project's port from `e2e/project.ts`, and stop `npm run dev` first.
- `wrangler pages functions build --outdir <temp>` bundles the Functions without deploying: the cheap check for an import that only fails in production.
- `wrangler tail <project>` streams production logs. `wrangler d1 execute <database> --local|--remote --command "..."` reads one row or runs one statement; writes on `--remote` need the owner's approval. `wrangler r2 object get`, `wrangler pages deployment list`.

## Headers, redirects and caching

- `public/_headers` and `public/_redirects` are read by Pages at deploy time. `_headers` applies to static assets, not to `next dev` and not to Functions responses. Verify a header change with `wrangler pages dev` or the smoke server, then on the live site with a HEAD request.
- The `_headers` baseline is HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` and a CSP on `/*`, immutable caching for `/_next/static/*`, and `X-Robots-Tag: noindex, nofollow, noarchive` on `/*` (every site but anuja-lamahewa-app, which has noindex only on its `*.pages.dev` copies). Start from `templates/public/_headers`; find the real origins before adding any (the security skill's checklist).
- `_redirects` rules are `/old /new 301` (or 302), with `*` and `:splat` for a moved section. Point an old URL straight at its final home; never build a chain. A redirect that exists only because a page was renamed belongs here, not in a client-side router.
- Cache immutable, content-hashed files long (`public, max-age=31536000, immutable`). HTML is revalidated so a deploy shows up at once. API JSON is `no-store` unless the data is the same for everyone and safe to serve briefly stale; images from R2 can be immutable when their key changes with the content.

## Workers

- A Worker is a separate deployment with its own `workers/<name>/wrangler.toml`, `main`, `compatibility_date`, bindings, triggers and secrets. It never shares the Pages project's `[vars]`; set the same secret on each with `wrangler secret put`.
- Scheduled work uses `[triggers] crons = ["..."]` (UTC). A Worker that calls the site needs a server-to-server secret and an explicit check in the Pages Function; don't make the endpoint public for it. Test with `wrangler dev --test-scheduled` and deploy only the Workers whose folder changed.
- A Worker response has no `_headers` either. Set `content-type`, cache and security headers itself.

## Deploying

- CI runs `npm ci`, the project's gate (`npm run check`), then `wrangler pages deploy out --project-name=<project> --branch=main`. It needs the repo secrets `CLOUDFLARE_API_TOKEN` (Pages: Edit, plus Workers: Edit when Workers deploy) and `CLOUDFLARE_ACCOUNT_ID`. A pull request runs the checks without the deploy. Start from `templates/.github/workflows/deploy.yml`.
- No manual deploy when the project says CI owns it. A migration ships with the code: apply it to production just before the push, as crew's `build` agent says, and keep it additive so the live code still works during the deploy.
- A Pages deploy is immutable per commit; roll back in the dashboard (or redeploy the previous commit), not by editing `out/`. A Worker rolls back with `wrangler rollback` or by deploying the previous version.

## Debugging

- `error code: 1101` means the Function threw before returning. `wrangler tail` shows the stack; the middleware should already turn a caught error into JSON 500.
- A 404 with HTML on an API path means the Function isn't deployed at that path (file name, route, or the build didn't include it). A 405 means the method handler is missing.
- A page works in `next dev` but breaks on Pages: check `_headers`/CSP, the dev proxy, a browser-only import in a server component, and a path that assumed `localhost`.
- A D1 query fails only remotely: check the migration is applied, the binding name matches, and the SQL doesn't use a local-only feature. Never "fix" it by pointing production at a local database.

## Rules for you

- Read `CLAUDE.md` and `wrangler.toml` first; use the project's names, ports and bindings. Don't invent a binding or a secret.
- Don't write production (D1, R2, secrets, deploys) unless the task explicitly says so. A migration needs the owner's go-ahead when it deletes or rewrites data.
- Don't print a secret, token, cookie, email or full request body. Don't put one in `[vars]`, `NEXT_PUBLIC_*`, a log or a fixture.
- Don't hand-edit `worker-configuration.d.ts`, `next-env.d.ts` or `out/`; regenerate or rebuild them.
- Don't copy `_headers` or a CSP between projects; origins, Maps and analytics differ. The security skill owns the review, `crew:api` the endpoint shape and `crew:database` the schema.
