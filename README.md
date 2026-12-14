# crew

A pit crew for my projects: shared [Claude Code](https://code.claude.com) agents and skills, kept in one place so every project gets the same fixes.

## What it is

crew is a Claude Code plugin. Install it in a project and Claude gets a small team of specialists that check, review and ship the work, the way a pit crew services every car that comes in:

- **build** runs every check CI would run, fixes what fails, then commits and pushes.
- **review** reads a change before it ships, reports what is wrong with a file and line, and never edits or runs the gate.
- **screenshots** looks at the pages whose layout changed in the last Playwright run and says what changed, ignoring changes that are only data.
- **bootstrap** knows the UI rules (Bootstrap 5.3, light and dark mode, phone first, motion, accessibility, copy) and reviews or fixes UI changes against them.
- **seo** knows the search, sharing and AI-search rules (metadata, canonicals, share cards, JSON-LD, sitemap, images, AI crawlers) and reviews or fixes pages against them, reading the built site the way a crawler does.

The skills hold the deeper knowledge the agents and Claude reach for: Cloudflare and Next.js, D1 and security, accessibility, testing and performance, setup and docs. The agents and the skills are generic. Each project keeps only what makes it different (its commands, colours, components and exceptions) in its own `CLAUDE.md` and `.claude/theme.md`.

## Why it exists

I (Anuja) build several small Next.js + Bootstrap sites, and each one needed the same Claude Code helpers: an agent to run the checks and ship, a UI reviewer, a skill holding the design rules. Every new project meant writing those agents again or copy-pasting them from the last one.

The copies soon drifted apart. A fix or a better rule added in one project never reached the others, and after a few weeks no two projects had the same `build` agent or the same UI rules. Keeping them in step by hand didn't work.

crew fixes that by keeping one copy in one repo:

- **One place to change.** Improve an agent or a rule here, and every project picks it up with `/plugin marketplace update crew-marketplace`.
- **New projects start ready.** Enable the plugin, write a `CLAUDE.md` and a `.claude/theme.md`, and the crew is there. Nothing to copy.
- **Projects stay small.** A project's `.claude/` holds only what is specific to it.

## What's in it

| Name               | Kind  | What it does                                                                                                      |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------------------------- |
| `crew:build`       | agent | Runs every check CI runs (audit, format, types, lint, tests, build, smoke), fixes what fails, commits and pushes. |
| `crew:review`      | agent | Read-only review of a change: logic, data, errors, API/security, UI states, tests and unintended changes.         |
| `crew:screenshots` | agent | Compares the last Playwright run's changed screenshots and reports layout changes, ignoring data changes.         |
| `crew:bootstrap`   | agent | Reviews UI changes against the bootstrap and a11y rules; fixes them when asked.                                   |
| `crew:seo`         | agent | Reviews pages against the seo rules by reading the built `out/`; fixes them when asked.                           |
| `crew:api`         | agent | Builds, reviews and tests the Pages Functions API, its validation and its access map. For projects with `functions/`. |
| `crew:database`    | agent | Manages D1 migrations, schema and data health; read-only on production. For projects with a D1 binding.           |
| `crew:security`    | agent | Reviews auth, access, input, uploads, headers/CSP (including what the CSP blocks), secrets and dependencies; fixes them when asked. |
| `crew:bootstrap`   | skill | Bootstrap 5.3 (Sass), Motion, light/dark, layout, accessibility and design rules for building UI.                 |
| `crew:a11y`        | skill | WCAG 2.2 AA: dialogs, forms, live regions, keyboard, contrast, zoom/reflow, reduced motion and target sizes.      |
| `crew:seo`         | skill | Search, sharing and AI-search rules: metadata, canonicals, Open Graph, JSON-LD, sitemap, images, AI crawlers.     |
| `crew:d1`          | skill | D1 and Wrangler rules: bindings, batches, migrations, schema, backups, shared databases and production safety.    |
| `crew:cloudflare`  | skill | Pages Functions, D1, R2, Workers, Wrangler, secrets, `_headers`/`_redirects`, caching, deploy and debugging.      |
| `crew:nextjs`      | skill | Next.js 16 App Router and static export: boundaries, routes, metadata, images, fonts, Turbopack and errors.        |
| `crew:security`    | skill | Security rules: sign-in, sessions, CSRF, SQL, uploads, headers/CSP, secrets and personal data.                     |
| `crew:testing`     | skill | Vitest, smoke and Playwright conventions: layers, fixtures, live data, failure paths and flakes.                   |
| `crew:performance` | skill | Core Web Vitals, bundle, fonts, images/R2 pipeline and measuring before and after.                                |
| `crew:setup`       | skill | Sets up a project: plugin, hook, templates, scripts, port, `CLAUDE.md`, theme and the gate.                       |
| `crew:docs`        | skill | Checks `CLAUDE.md`, the gate and scripts, ports, theme values and owned templates against the code.               |

Built for Next.js (static export) + React + Bootstrap 5.3 from Sass + Motion, Cloudflare Pages Functions, D1 and R2, used mostly on phones.

## Install

In Claude Code:

```
/plugin marketplace add anujalamahewa/crew
/plugin install crew@crew-marketplace
```

To turn it on for everyone who opens a project, commit this to the project's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "crew-marketplace": {
      "source": { "source": "github", "repo": "anujalamahewa/crew" }
    }
  },
  "enabledPlugins": {
    "crew@crew-marketplace": true
  }
}
```

## Update

```
/plugin marketplace update crew-marketplace
/reload-plugins
```

`plugin.json` has no `version`, so every commit to `main` is a new version. In a project with `scripts/repo/update-crew.ps1`, `npm run update:crew` does both steps from the terminal and then copies the updated templates into the project (`check-crew.mjs --sync`); review them with `git diff` and run the project's checks.

## What a project provides

The agents and skills are generic. Each project keeps its own details:

- **`CLAUDE.md`**: stack, conventions, and the commands. The `build` agent looks for a **Checks** section (else the commands section, then `package.json` scripts, then the CI workflow): the gate command that runs everything (e.g. `npm run check`) and the single steps. Deployment and migration rules go here too. `CLAUDE.md` always wins over the plugin.
- **`.claude/theme.md`**: only the project's own theme values (colours, extra type tokens, anything that differs from the skill's shared theme), its components, motion and allowed exceptions (UI findings left for later go in the workspace `backlog.md`, in the folder above the repo). Start from [`skills/bootstrap/theme-template.md`](skills/bootstrap/theme-template.md).
- **A pull script** (`npm run db:pull`) when the project has a database: it replaces the local database (and files such as photos) with a fresh copy of production, read-only on production. Tests and screenshots always run on live data, never seeded samples; `build` writes the script if it's missing.
- **Playwright screenshots** (for `screenshots`): each run writes `e2e-screenshots-latest/<device>/`, a changed page replaces its kept `e2e/screenshots/<device>/` copy, the old one goes to `e2e-screenshots-previous/<device>/` and the change in red to `e2e-screenshots-diff/<device>/`. All four folders go in `.gitignore` (`/e2e/screenshots/`, `/e2e-screenshots-latest/`, `/e2e-screenshots-previous/`, `/e2e-screenshots-diff/`): the screenshots show the local database, so they never go in git.
- **SEO decisions** in `CLAUDE.md`: the site URL, where metadata and JSON-LD live, the share images, which pages are private. `crew:seo` checks the built `out/` with `scripts/seo/pages.mjs` (copied from crew's templates, no dependencies), run as `npm run seo:check` and included in the gate after the build. Starting points for a new site's metadata, JSON-LD, sitemap, robots and share card are in [`skills/seo/templates/`](skills/seo/templates/).
- **API and database decisions** in `CLAUDE.md`: the access map, error shape, database name and binding, migration and schema commands, a shared-database prefix and the rows that are never deleted. `crew:api`, `crew:database` and `crew:security` read them before touching a route or a table.
- **Project-only rules stay in `CLAUDE.md`** (and `.claude/theme.md`), not in a project agent. Every agent and skill lives here; a project that has its own `api`, `database` or other agent moves its project-specific rules into `CLAUDE.md` and deletes the copy.
- **Docs that match the code**: `crew:docs` checks the required `CLAUDE.md` sections, the gate and every `npm run` it names, the dev/test/API ports, `.claude/theme.md` against `src/`, and the files under `own` in `.claude/crew-templates.json`. Run it after a command, port, theme or route change. `crew:setup` walks through a new project end to end.

A project's old agent with the same name as a crew agent is a separate agent (`build` vs `crew:build`), so remove it when switching to the plugin.

### Local ports

Every project on my machine has its own port in 8790–8796, so they can all run at once without one project's pages reaching another's API. They're the only local addresses the Google sign-in client and the Maps browser key allow (exact `http://127.0.0.1:<port>/api/auth/callback` redirect URIs), so every local server, `npm run dev` included, listens on `127.0.0.1` and is opened at `127.0.0.1`, never `localhost`. A project's dev and test servers share its port, so stop `npm run dev` before a smoke or e2e run. If something already answers on the port when the e2e tests start, a public site (`SIGN_IN_AS` null) runs against it and leaves it running; a site with sign-in stops at once with an error, since that server doesn't know the run's `E2E_SECRET`.

| Port | Project                                                           | `dev:api` (internal) |
| ---- | ----------------------------------------------------------------- | -------------------- |
| 8790 | playground: `npm run dev`, smoke and e2e server                   | 8788                 |
| 8791 | playground: the smoke test's fake Telegram, Resend and weather    |                      |
| 8792 | where-is-ashani: `npm run dev` and e2e server                     | 8781                 |
| 8793 | anuja-lamahewa-app: `npm run dev`, smoke and e2e server on `out/` | (no API)             |
| 8794 | where-is-jess: `npm run dev` and e2e server on `out/`             | 8782                 |
| 8795 | manishka-jayasundera: `npm run dev`, smoke and e2e server on `out/` | (no API)             |
| 8796 | spare (exploring with an extra `wrangler pages dev`)              |                      |

A project sets its port in `package.json` (`"dev": "next dev -H 127.0.0.1 -p <port>"`) and `e2e/project.ts` (`PORT`). `next dev` proxies `/api` to the project's own `wrangler pages dev` (`dev:api` in `package.json`, the proxy in `next.config.ts`); that port is only used inside the machine, so it isn't in Google's lists. A new project takes the spare port, and its URI goes into the Google client first.

### Warn when crew isn't installed, or a copied file drifts

Committing `enabledPlugins` doesn't install the plugin: each machine still runs `/plugin install crew@crew-marketplace` once. Copy [`templates/.claude/hooks/check-crew.mjs`](templates/.claude/hooks/check-crew.mjs) to the project's `.claude/hooks/` and add a SessionStart hook to its `.claude/settings.json`. It never blocks the session. It checks `~/.claude/plugins/installed_plugins.json` for `crew@crew-marketplace` and, when it's missing, shows the install command and tells Claude. When it's installed, it compares the project's copies of the templates below with the installed plugin's and lists any that differ, or that are missing from a group the project uses (e2e, `scripts/db/`, `scripts/repo/`, `src/styles/`, `src/lib/sign-in/` and the components), so a fix made in one project's copy, or a template updated here, shows up at once. `scripts/seo/pages.mjs` is always expected (the gate runs `seo:check`); `scripts/preview/shot.mjs` is expected in a project with `playwright.config.ts`. A starter (`e2e/project.ts`, `scripts/db/pull.json`, `_headers`, `_redirects`, the API middleware, the deploy workflow, Dependabot and `.gitignore`) is never compared or copied: the project's copy is its own. `node .claude/hooks/check-crew.mjs --sync` copies crew's versions over the shared files (`npm run update:crew` runs it after updating the plugin). A file the project keeps its own version of on purpose goes under `own` in `.claude/crew-templates.json`, e.g. `{ "own": ["scripts/db/pull.mjs"] }`.

```json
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
```

Also say in the project's `CLAUDE.md` that the `crew:*` agents come from this plugin, so Claude asks for the install instead of recreating them.

## Templates

Shared baselines in [`templates/`](templates/), at the paths they take in a project, copied unchanged (each says so at the top). What's project-specific lives in a small settings file beside them (`e2e/project.ts`, `scripts/db/pull.json`, the project's `globals.scss`), so updating a project is copying the shared files again: `node .claude/hooks/check-crew.mjs --sync`. Playground is the reference project: a change that's good for it and generic goes here.

A few templates are starting points rather than shared copies: `_headers`, `_redirects`, the API middleware, the deploy workflow, `dependabot.yml` and `.gitignore`. They differ by project by design, so the hook never compares or copies them; copy one once, then it belongs to the project.

### Playwright screenshots: [`templates/e2e/`](templates/e2e/) and [`templates/playwright.config.ts`](templates/playwright.config.ts)

Every page, and every popup listed in `POPUPS`, in real browsers (by default iPhone 17 in WebKit, light and dark, the iPhone on its side for popups, the most used iPad at 820 × 1180, and a 1080p desktop in Chrome; the profiles are in `e2e/devices.ts`), each one checked for console errors, failed requests, sideways scrolling, tap targets under 24px (under 44px noted), broken images, and popups or their buttons off screen, then screenshotted. A screenshot replaces the kept `e2e/screenshots/<device>/<page>.png` only when the layout changed (a new size or over 1% of pixels); the old one goes to `e2e-screenshots-previous/` and the change in red to `e2e-screenshots-diff/`, for `crew:screenshots` to compare. Pages are found from `src/app`, so a new page is tested without listing it.

Settings: `e2e/project.ts` (port, devices, who to sign in as, the test server's bindings or a server of the project's own, queries and tabs that are screens of their own, live-data screens, a check before each screenshot, the popups). To set up a project:

1. Copy `templates/e2e/*` to `e2e/` and `templates/playwright.config.ts` to the root; fill in `e2e/project.ts`.
2. `npm install -D @playwright/test pixelmatch pngjs @types/pngjs`, then `npx playwright install webkit chromium`.
3. Scripts: `"e2e": "npm run db:pull && playwright test"`, and `"e2e:mobile"` with the phone devices. Gitignore `/e2e-screenshots-latest/`, `/e2e-screenshots-previous/`, `/e2e-screenshots-diff/`, `/test-results/`.
4. Add `e2e/` to knip's `entry` (`e2e/**/*.spec.mts`) and `project`.
5. `npm run build`, then `npm run e2e`.

It assumes a Next.js static export served by `wrangler pages dev` and a `session` cookie of `base64url({ email, exp })` plus its HMAC-SHA256 under `SESSION_SECRET` (`sessionToken()` in `e2e/server.ts`; a project's own `SERVER` must use `process.env.E2E_SECRET`). Popups are Bootstrap modals (`role="dialog"` or `"alertdialog"`, `.modal-content`) or native `<dialog>`s, each with a "Close" button; one can sit behind a tab (`tab`) or exist only on phones (`wide: null`).

### Theme: [`templates/src/styles/`](templates/src/styles/)

`_crew-variables.scss` (imported by `globals.scss` after the project's variables, before Bootstrap; every value `!default`) and `_crew-rules.scss` (right after Bootstrap): the shared type scale and tokens, 16px fields, corners, cards, shadows, status colours, soft buttons, `btn-touch`, press and hover feedback, touch-sized switches. The bootstrap skill describes them under "Shared theme"; a project's `.claude/theme.md` lists only what differs.

### Google sign-in: [`templates/src/lib/sign-in/`](templates/src/lib/sign-in/)

The security-critical part of Google sign-in on Pages Functions, so a fix reaches every project at once:

- `session.ts`: the `session` cookie (`base64url({ email, exp })` plus its HMAC-SHA256 under `SESSION_SECRET`, 30 days, `HttpOnly; Secure; SameSite=Lax`), `sessionEmail()` (signature and expiry only), and signing helpers for links.
- `google.ts`: `startSignIn()` for `GET /api/auth/login?next=`, `finishSignIn()` for the callback (checks the OAuth state, swaps the code for the verified email, with a 15 s timeout), `safeNext()`, `siteOrigin()`, `sameOrigin()`, `redirect()`.

A project keeps who may sign in and what they may open: its callback decides whether `finishSignIn()`'s email gets a session, and its own check runs on every request (playground: page access in D1; where-is-ashani: an admin list). Add `src/lib/sign-in/*.ts` to knip's `entry`, so the exports a project doesn't use aren't reported.

### Admin sign-in and API helpers (where-is-ashani, where-is-jess)

For a small site whose only sign-in is its admins'. Copy only the files the project uses; the check-crew hook keeps each copy in step.

- [`templates/src/components/sign-in-card/sign-in-card.tsx`](templates/src/components/sign-in-card/sign-in-card.tsx): `<SignInCard next="/admin" notAdminMessage="…">why</SignInCard>`, the Google sign-in card for `/admin`. It shows the callback's `?auth_error=` once (`not_admin` shows `notAdminMessage`, which has a plain default; anything else "didn't finish") and takes it out of the URL.
- [`templates/src/lib/use-json.ts`](templates/src/lib/use-json.ts): `useJson<T>(url, { refreshMs })` returns `[load, change]`: loading, error or ready, refreshed on the interval and when the tab comes back (only while it's visible), keeping the shown data when a refresh fails. Needs `getJson()` and `errorText()` from the project's `src/lib/client.ts`.
- [`templates/src/lib/server/http.ts`](templates/src/lib/server/http.ts): `json()` (never cached) and `readBody()` (the JSON body as an object, or null) for Pages Functions.

### Security headers, redirects and API middleware: starting points

Copy one when the project needs it; it isn't synced, because every project's origins, public paths and history are its own.

- [`templates/public/_headers`](templates/public/_headers): the security headers on `/*` (HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, CSP), the immutable cache for `/_next/static/*`, and `noindex` on the `*.pages.dev` copies. The CSP starts at `default-src 'self'`; add only the origins the built `out/` really loads (the security skill's checklist). Cloudflare Web Analytics and Google Maps are the two traps, and both are documented there.
- [`templates/public/_redirects`](templates/public/_redirects): the rule format, with a permanent move kept straight to the final URL.
- [`templates/functions/api/_middleware.ts`](templates/functions/api/_middleware.ts): deny-by-default JSON middleware for a project with crew's sign-in. A path and method missing from its `PUBLIC` map needs a signed-in admin; cross-site writes are refused; thrown errors and the Pages 404/405 become JSON, never cached; every response is `nosniff`, and JSON is `no-store`. `_headers` doesn't apply to Functions responses, so this is also where the API's headers belong. List the sign-in routes and the public reads before deploying, or the API locks everyone out.

### Deploy workflow, Dependabot and `.gitignore`: starting points

- [`templates/.github/workflows/deploy.yml`](templates/.github/workflows/deploy.yml): `npm ci` on Node 24, the Next.js cache, `npm run check`, then `wrangler pages deploy out` on `main` only. Pull requests (Dependabot's) run the checks without the deploy; `permissions: contents: read`, one deploy at a time. Set the Pages project name and keep a project's own extra steps.
- [`templates/.github/dependabot.yml`](templates/.github/dependabot.yml): monthly npm and GitHub Actions groups, a 7-day cooldown, majors in their own PR, Bootstrap pinned to 5.3.
- [`templates/.gitignore`](templates/.gitignore): build output, `.env*`/`.dev.vars`, generated types, local database copies (`database/downloads/`, `database/seeds/`), the four screenshot folders and `preview/`.

### December snow: [`templates/src/components/snow/`](templates/src/components/snow/)

`<Snow groundId="site-footer" meltAt={14} />` in the root layout: snowflakes (six-armed crystals, each turning slowly) on a fixed canvas over the page (taps pass through) that piles up on the bottom edge of the element with id `groundId` (the footer) while that edge is on screen, and melts away once the pile reaches `meltAt` px (default 28), then builds again. Give the footer at least `meltAt` of bottom padding so the pile stays under its text. It runs in December only (1 Dec 00:00 to 31 Dec 24:00, the visitor's local time, every year) and never under reduced motion, so screenshots don't change. `data-snow="off"` on `<html>` stops it and taking it away starts it again (`<Snowman>` uses this). Colours are `--snow-*` variables in `snow.module.css`: light, dark (`data-bs-theme="dark"`, or the system setting when `<html>` has no `data-bs-theme`). Copy both files; the check-crew hook keeps them in step.

### Snowman and Christmas music: [`templates/src/components/snowman/`](templates/src/components/snowman/)

Optional, beside `<Snow>`: `<Snowman />` in the root layout, after `<Snow>`. A small snowman in a bobble hat, fixed to the bottom-left corner, with a speech bubble on hover ("Merry Christmas! Tap me to stop the snow"). Tapping him stops the snow and the music (he sets `data-snow="off"` on `<html>`, which `<Snow>` follows), and tapping him again brings them back; the round button beside him plays or pauses the music alone. Both choices are kept in `localStorage` (`crew-snow-off`, `crew-music-off`). The music (`jingle.ts`) is made in the browser with the Web Audio API, no file: the "Jingle Bells" chorus (public domain) on a music box with a soft bass and sleigh bells, then a few seconds' rest, on a loop. It starts after the visitor's first tap or key press (browsers allow sound only after one) and pauses while the tab is hidden. To get that tap, a welcome popup ("Merry Christmas!", Bootstrap's modal look, so the site needs Bootstrap's modal styles) opens once per visit (`sessionStorage`, `crew-snow-welcomed`) unless the snow is off; closing it any way starts the music. Like the snow, December only and never under reduced motion; nothing is in the static HTML. He covers about 72px of the bottom-left corner: give the footer enough bottom padding on phones that its text clears him. Copy all three files; a project that has them is kept in step by the check-crew hook, and one that doesn't is left alone.

### Repo checks: [`templates/scripts/repo/`](templates/scripts/repo/)

- `check-repo.mjs` (`npm run lint:repo`): empty files, folders and config variables, CSS Module classes defined but unused or used but undefined (re-exports followed), raw font sizes in modules and inline styles, form fields under 16px. A file that must use raw sizes says `check-repo: raw font sizes allowed` in a comment.
- `update-crew.ps1` (`npm run update:crew`): updates or installs the plugin for the project, then syncs the templates.

### SEO check: [`templates/scripts/seo/pages.mjs`](templates/scripts/seo/pages.mjs)

`npm run seo:check`, after the build: `"seo:check": "node scripts/seo/pages.mjs out"`. It reads every page in `out/` the way a crawler does (no JavaScript), prints its title, description, canonical, robots, h1, share card, JSON-LD and images, then checks the sitemap and robots.txt against them. It exits 1 on a blocking problem. Add it to the gate after the build and before smoke, so CI catches it too. `--json` prints the raw data.

### Docs check: [`skills/docs/check.mjs`](skills/docs/check.mjs)

`node skills/docs/check.mjs <project> --crew .` (or the `docs` skill) checks the mechanical parts of a project's docs against its code: the required `CLAUDE.md` sections, the gate and every `npm run` it names, `dev`/`e2e/project.ts`/`dev:api`/Next-proxy ports, every hex and `--app-*` token in `.claude/theme.md` against `src/`, the files listed under `own` in `.claude/crew-templates.json`, and (with `--crew`) the project's row in the Local ports table. Read-only; exits 1 on a problem. A colour Bootstrap computes is skipped when its line says computed, derived or automatically.

### One-page preview: [`templates/scripts/preview/shot.mjs`](templates/scripts/preview/shot.mjs)

`node scripts/preview/shot.mjs /offers --device=phone --dark` screenshots one page against the running dev or smoke server, to `preview/` (gitignored), and prints console errors and failed requests. `--full`, `--browser=webkit`, `--width`/`--height`, `--wait` and `--strict` (exit 1 on a browser problem) are there for a quick check before the full e2e run.

### Smoke test: [`templates/scripts/smoke/site.mjs`](templates/scripts/smoke/site.mjs)

`npm run smoke`, the last step of `npm run check`, after the build (`"smoke": "node scripts/smoke/site.mjs"`, with `npm run db:migrate:local && ` first in a project with a database). It serves `out/` with `wrangler pages dev` on the project's `PORT` (from `e2e/project.ts`; functions, `_headers` and `_redirects` included; a local database, never production) and checks that every page in `out/` answers 200 as HTML with exactly one `<h1>` and JSON-LD that parses, that every local file a page links (`src`, `href`, `srcset`) answers, and that every file in `public/` and `out/`'s top level answers without being an HTML page. Project-specific checks go in `scripts/smoke/site.json` (optional): `{ "expect": { "/": ["text"] }, "noH1": ["/path"], "api": ["/api/path"] }`. Playground keeps its own, larger smoke test (`scripts/smoke/run.mjs`).

### Live data: [`templates/scripts/db/pull.mjs`](templates/scripts/db/pull.mjs)

`npm run db:pull` replaces the local D1 database, and the R2 files its pages show, with a fresh copy of production: it exports production (read-only), saves the local tables to `database/downloads/<database>-local-backup.sql` and drops them, imports the export, applies local migrations, then copies the listed R2 objects over the local ones. It works while `wrangler pages dev` is running. Tests and screenshots always run on this, never on seeded samples.

Settings: `scripts/db/pull.json` (the database name, a `tablePrefix` when the database is shared with other projects, and the R2 buckets with a query listing the keys to copy). Add `"db:pull": "node scripts/db/pull.mjs"` and gitignore `/database/downloads/` (personal data).

## Commit identity hooks

My personal repos must commit and push only as my personal GitHub user, never with the work email that's this machine's global git default. [`githooks/`](githooks/) holds two git hooks that enforce it:

- **pre-commit** stops a commit whose author or committer isn't my personal noreply email.
- **pre-push** stops a push to a repo that isn't mine, an HTTPS remote that isn't pinned to my account (`https://anujalamahewa@github.com/...`), or any new commit by someone else.

Each stop explains the fix. To go ahead anyway, confirm it for one command: `ALLOW_OTHER_IDENTITY=1 git commit ...` or `ALLOW_OTHER_IDENTITY=1 git push ...`. Claude is told to ask before doing that.

Install into a repo (copies the hooks into `.git/hooks/`, sets the repo's `user.name` and `user.email`, and pins `origin` to my account):

```sh
sh githooks/install.sh /path/to/repo
```

Hooks live in `.git/`, which git doesn't copy, so run it again after a fresh clone. The name, email and GitHub user are in [`githooks/identity.sh`](githooks/identity.sh).

On my machine a global rule does all of this for every repo under `D:\GitHubPersonal`, new clones included, so the installer isn't needed there. `~/.gitconfig` loads a personal file only for that folder:

```ini
# ~/.gitconfig
[includeIf "gitdir/i:D:/GitHubPersonal/"]
	path = ~/.gitconfig-personal

# ~/.gitconfig-personal
[user]
	name = Anuja Lamahewa
	email = 12027102+anujalamahewa@users.noreply.github.com
[core]
	hooksPath = D:/GitHubPersonal/crew/githooks
[url "https://anujalamahewa@github.com/anujalamahewa/"]
	insteadOf = https://github.com/anujalamahewa/
```

Repos elsewhere keep the global (work) identity. With `core.hooksPath` pointing here, editing `githooks/` changes the hooks for every personal repo at once, and moving or deleting this repo turns them off.

## Develop

```
claude plugin validate .
claude --plugin-dir .      # try local changes without pushing
```

CI (`.github/workflows/ci.yml`) runs `claude plugin validate .` and `node --check` on every Node script under `templates/` and `skills/` on each push and pull request. A warning such as the missing version or LICENSE doesn't fail it; a broken frontmatter, missing file or invalid JSON does.
