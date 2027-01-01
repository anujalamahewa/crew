---
name: setup
description: Sets up a Next.js + Bootstrap + Cloudflare Pages project to use the crew plugin - install and enable the plugin, add the SessionStart hook, copy and fill the shared templates (e2e/project.ts, scripts/db/pull.json, .claude/theme.md), add the package scripts, knip/tsconfig entries, gitignore and local port, write the required CLAUDE.md sections, then run the gate. Use for a new project, a project that doesn't have crew's agents or checks yet, or when a project's setup has drifted from crew's conventions.
---

# Setting up a project with crew

The steps that turn a Next.js static-export repository into one crew's agents and checks understand. Most of it is copying a file, filling in a small settings file, and writing down the decisions in `CLAUDE.md`. Do it in this order; don't copy a project-specific file (a CSP, a port, a gate) from another project without understanding it.

**Read first:** this project's `package.json`, `next.config.ts`, `tsconfig.json`, `wrangler.toml`, the README/`CLAUDE.md` if any, and the closest existing project in the workspace (playground is the reference). `CLAUDE.md` wins over this skill once it exists.

## 1. Install and enable the plugin

- In Claude Code: `/plugin marketplace add anujalamahewa/crew`, then `/plugin install crew@crew-marketplace`. Restart or `/reload-plugins`.
- Commit to `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "crew-marketplace": { "source": { "source": "github", "repo": "anujalamahewa/crew" } }
  },
  "enabledPlugins": { "crew@crew-marketplace": true },
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "shell": "bash",
            "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/check-crew.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

- Copy `templates/.claude/hooks/check-crew.mjs` to `.claude/hooks/check-crew.mjs`. It warns when the plugin is missing and lists template copies that differ. Add `"update:crew": "powershell -NoProfile -ExecutionPolicy Bypass -File scripts/repo/update-crew.ps1"` and copy `templates/scripts/repo/update-crew.ps1`; `npm run update:crew` updates the plugin and re-syncs the shared templates.
- Add a `permissions` block for the project's normal workflow: allow `git add`/`commit`/`push`, deny a manual `wrangler pages deploy` when CI owns deploys, and allow the production migration only in a project whose `CLAUDE.md` says Claude runs it.

## 2. Pick the port

Every project gets one port in **8790–8796** from the crew README's "Local ports" table (8790 playground, 8792 Ashani, 8793 Anuja, 8794 Jess, 8795 Manishka, 8796 template and spare). It is the only local address Google sign-in and the Maps key allow, so open `http://127.0.0.1:<port>`, never `localhost`.

- `package.json`: `"dev": "next dev -H 127.0.0.1 -p <port>"`.
- `e2e/project.ts`: `export const PORT = <port>;` (the smoke and e2e servers use it).
- Add the project's `http://127.0.0.1:<port>/api/auth/callback` to the Google OAuth client and the Maps key's allowed referrers (owner task).
- `npm run dev:api` uses a second, internal port (`wrangler pages dev --port <other>`), proxied from `next.config.ts`; it isn't in Google's list. Keep the two in step.

## 3. Copy the shared templates

After the plugin is installed, `node .claude/hooks/check-crew.mjs --sync` copies the shared files (`e2e/`, `playwright.config.ts`, `playwright.frame.config.ts`, `playwright.bugs.config.ts`, `playwright.ui.config.ts`, `scripts/db/`, `scripts/repo/`, `scripts/preview/`, `scripts/ui/`, `src/styles/`, `src/lib/sign-in/`, `src/lib/server/http.ts`, `src/lib/use-json.ts`, the components, the hook). Don't edit those copies: change crew and re-sync.

Then fill the starters by hand (the hook never copies them):

- **`e2e/project.ts`** (copied with the e2e group): `PORT`, `DEVICES`, `SIGN_IN_AS` (an admin who sees every page, or null), `BINDINGS` for the test server, `SERVER` when the project needs its own, `QUERIES` (a query that is a screen, and an example path for each dynamic route), `TABS`, `DATA_SCREENS` (live data, logs, maps, countdowns), `FRAME_EXCEPTIONS` (a page that leaves the shared frame on purpose, which rules, why), `EXPECTED_FAILURES`, `BEFORE_SCREENSHOT`, `POPUPS`.
- **`scripts/db/pull.json`**: `database` (the `database_name` in `wrangler.toml`), `tablePrefix` for a shared database (e.g. `ashani_`), and the R2 `files` queries; `[]` when there's no database or no files.
- **`.claude/theme.md`** from `skills/bootstrap/theme-template.md`: the project's values, components, motion and allowed exceptions. It wins over the bootstrap skill; keep it in step with `globals.scss`. If the project uses the starter page header, copy `templates/src/components/page-header/` (both files) into `src/components/page-header/` and add `<PageHeader>` under **Components**; the hook never syncs it, so it belongs to the project.
- **The icons:** `src/app/icon.svg`, and `src/app/apple-icon.png` for the iPhone home screen (180 × 180, no transparency, the background filling the square), with a short `metadata.appleWebApp.title` (rule 12 of the bootstrap skill).
- **`public/_headers`** and **`public/_redirects`** only when needed, from `templates/public/`: the CSP is the project's own (find its real origins), redirects are the project's history.
- **`functions/api/_middleware.ts`** from `templates/functions/api/` for a project with crew's sign-in: list every public path and method; everything else is admin-only.
- **`.github/workflows/deploy.yml`**, **`.github/dependabot.yml`**, **`.gitignore`** from `templates/`: set the Pages project name, keep a scheduled rebuild or Worker deploy the project had, and keep the ignore lines it needs.
- **`skills/seo/templates/`**: `site.ts`, `metadata.ts`, `robots-private.ts` and `opengraph-image.tsx` for a new site. `json-ld.tsx`, `sitemap.ts` and `robots.ts` only for a site the user wants in search.

## 4. Add the package scripts

Every project needs a **gate**: one command that runs what CI runs, in order, and leaves `out/` built for the smoke test. The usual shape:

```json
{
  "scripts": {
    "dev": "next dev -H 127.0.0.1 -p <port>",
    "dev:api": "wrangler pages dev --port <internal>",
    "build": "next build",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc --noEmit",
    "lint": "oxlint --deny-warnings && knip && npm run lint:repo",
    "lint:repo": "node scripts/repo/check-repo.mjs",
    "test": "vitest run",
    "smoke": "node scripts/smoke/site.mjs",
    "lint:out": "node scripts/repo/check-out.mjs",
    "csp:check": "node scripts/repo/check-csp.mjs",
    "frame:check": "playwright test -c playwright.frame.config.ts",
    "e2e": "playwright test",
    "e2e:mobile": "npm run e2e -- --project=mobile --project=mobile-landscape",
    "ui:audit": "playwright test -c playwright.ui.config.ts",
    "audit": "npm audit",
    "check": "npm run audit && npm run format:check && npm run typecheck && npm run lint && npm test && npm run build && npm run lint:out && npm run csp:check && npm run smoke && npm run frame:check",
    "update:crew": "powershell -NoProfile -ExecutionPolicy Bypass -File scripts/repo/update-crew.ps1",
    "crew": "npm run update:crew && npm run check"
  }
}
```

Drop a step the project doesn't have and say so in `CLAUDE.md`; don't add `e2e` or `ui:audit` to the gate (they are manual, slow and show local data). A project with a D1 database puts `npm run db:migrate:local && ` before the smoke script. A project with an API adds a Functions bundle check if it wants one. `lint:out` runs after `build` and reads the built `out/`; `csp:check` compares `public/_headers` with the built pages when the project has a CSP; `smoke` comes after them, and `frame:check` is last: every page at every device's size, signed in and (with a sign-in) signed out, in one browser, in about a minute, against the frame all the sites share. It is the one browser test in the gate. A new site is kept out of search (the `seo` skill, "Only anujalamahewa.com is in search"): noindex in `_headers`, the root metadata and the API middleware, `robots-private.ts` as `src/app/robots.ts`, no sitemap or JSON-LD. `seo:check` is only for anuja-lamahewa, the one site in search: copy `templates/scripts/seo/pages.mjs` to `scripts/seo/`, add `"seo:check": "node scripts/seo/pages.mjs out"` and run it after `lint:out`. The sync keeps that copy up to date but never adds it.

Dependencies: Next 16, React 19, TypeScript, `bootstrap` `~5.3`, `motion`, `sass`, `wrangler`, `prettier`, `oxlint`, `knip`, `@playwright/test`, `pixelmatch`, `pngjs`, `@types/pngjs`; `vitest` only when there are unit tests. `@axe-core/playwright` is optional, for the UI audit's accessibility pass; install it when the project wants axe findings (`npm install -D @axe-core/playwright`), otherwise the audit says it is missing and runs the rest. Use the versions the other projects use, not a random latest.

## 5. Configure knip, TypeScript and gitignore

- `knip.jsonc`: `entry` includes `scripts/*/*.mjs`, `e2e/**/*.spec.mts`, `scripts/ui/**/*.spec.mts` and (when present) `src/lib/sign-in/*.ts` and `src/components/motion/presets.ts`; `project` covers `src/**/*.{ts,tsx,scss,sass}`, `scripts/**/*.mjs`, `e2e/**/*.{ts,mts}`, `scripts/ui/**/*.mts`; `ignoreDependencies` includes `wrangler` when `e2e/server.ts` runs it by path and `@axe-core/playwright` when it is optional; `ignoreExportsUsedInFile: true`. Add a worker folder's entry if the project has one.
- `tsconfig.json`: strict, the `@/*` path, and `include` covers `src`, `e2e` types and `worker-configuration.d.ts` where a binding is used. A `tsconfig.scripts.json` for `.mjs` scripts when the main config doesn't check them.
- `.gitignore`: the starter's lines (`.env*`, `.dev.vars`, `out/`, `.next`, `.wrangler`, generated types, `database/downloads/`, `database/seeds/`, `e2e-failures/` and the four screenshot folders, `preview/`, `e2e-ui/`, `e2e-bugs/`). Keep a generated type file that the project commits on purpose out of the ignore.
- `next.config.ts`: `output: "export"` in production, the dev-only `/api` rewrite to `dev:api`, `images.unoptimized: true` (or a custom loader), and the Bootstrap 5.3 Sass deprecation allowances. Don't put `headers`, `redirects` or `rewrites` in the production config: a static export doesn't support them.

## 6. Write CLAUDE.md

The file the agents and Claude read first. Keep these sections, with the project's real values:

- **What this is** / **The project**: what the site is, who it's for, the one or two flows that matter.
- **Stack**: Next 16 static export, React, TypeScript, Bootstrap 5.3 from Sass, Motion, Cloudflare Pages, Pages Functions, D1/R2 bindings, Node version, and anything unusual (a shared database, a map key).
- **Commands**: dev, dev:api, build, format, typecheck, lint, lint:repo, lint:out, test, smoke, csp:check, frame:check, e2e, ui:audit, db commands, update:crew. Say which port and that the site is opened at `127.0.0.1`.
- **Checks**: **Gate:** `npm run check` and what it runs; the single steps; what isn't in it (e2e, the UI audit) and why; **Test-server port**; where project-specific smoke checks live; a note that `_headers` is not applied by `next dev` and that Functions set their own; the route list for the UI audit (`e2e/project.ts` + `FRAME_EXCEPTIONS`).
- **Deployment**: the CI workflow, the Pages project name, the secrets it needs, whether a migration ships with a push and who applies it, and the push policy ("always push a finished change to main once the gate passes" unless the project says otherwise). Say no manual deploy when CI owns it.
- **Git workflow**: the branch (`main`), the commit style, what must not be committed, and the push rule. A project without this section gets one.
- **Sign-in and access** (when there is sign-in): who may sign in, where the admin list and viewer list live, what is public, which routes are admin-only, the session cookie and its secret, the callback URLs.
- **Pages and data**: one line per page and its data, the API routes, the tables and R2 buckets, the "gotchas" that would surprise the next change.
- **Conventions**: the local rules that differ from crew (a theme exception, a naming rule, a component to reuse).

Keep it current: a changed port, gate, route or access rule is a `CLAUDE.md` change in the same commit. `crew:docs` checks the mechanical parts (sections, gate scripts, port, theme values).

## 7. Run the gate and ship

1. `npm install`, `npm run format`, then `npm run check`. Fix what fails; a warning fails oxlint.
2. `npm run build`, then `npm run lint:out` and (when the project has a CSP) `npm run csp:check`, then `npm run smoke`: every page answers, one `<h1>`, JSON-LD parses, `_headers` is served, and the built HTML is free of Bootstrap JS and deprecated classes.
3. The gate's frame check uses Playwright's Chromium, or the computer's Chrome without it (as on GitHub). For the rest, install Playwright's browsers once (`npx playwright install webkit chromium`) and run `npm run e2e` and `npm run ui:audit` **only when the user asks**: they pull local data, write `e2e-failures/` (what failed, drawn) and `e2e-ui/`. Read the audit's `e2e-ui/<device>/report.md` and annotated screenshots, not just the exit code.
4. Commit and push. Watch the first CI run; it is the real proof that the gate, the deploy and the secrets are set up.
5. Open the live site on a phone: the home page, a private page signed out, a write, and the console. Check the served headers (`curl -sI`) for HSTS, CSP and `nosniff`.

## Rules for you

- Don't copy another project's CSP, port, Google client id, database id, bucket or secret. Each is the project's own; ask the owner for the values you can't find.
- Don't add a command to the gate that the project can't run, and don't leave `npm run check` without the build and smoke. Don't put e2e in the gate.
- Don't edit a shared template copy; fix crew and re-sync. Project settings go in `e2e/project.ts`, `scripts/db/pull.json`, `.claude/theme.md`, `CLAUDE.md`.
- Don't commit a secret, `.dev.vars`, a database copy or screenshots. Don't deploy by hand when CI owns it.
- Don't turn on agents or checks a project doesn't use; a project doesn't have to use every agent. Say what you skipped and why.
- After a change: run the gate, report what passed, and say what still needs a browser, a device, a screen reader or a live check.
