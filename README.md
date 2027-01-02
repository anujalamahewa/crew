# crew

A pit crew for my projects: shared [Claude Code](https://code.claude.com) agents and skills, kept in one place so every project gets the same fixes.

## What it is

crew is a Claude Code plugin. Install it in a project and Claude gets a small team of specialists that check, review and ship the work, the way a pit crew services every car that comes in:

- **build** runs every check CI would run, fixes what fails, then commits and pushes.
- **review** reads a change before it ships, reports what is wrong with a file and line, and never edits or runs the gate.
- **screenshots** looks at the pages whose layout changed in the last Playwright run and says what changed, ignoring changes that are only data, then looks at every page as it is now for what looks wrong even when nothing changed.
- **bootstrap** reviews UI from the rendered page, not the source alone: a Playwright audit of the built `out/` measures the DOM, contrasts colours, checks focus and axe, and compares each page's frame with the site's other pages, with an annotated screenshot per finding.
- **bug-hunter** uses the running site like an exploratory tester when you ask for a bug hunt: real tasks, then the mistakes people make (double taps, Back, a lost connection, odd input, someone else's id), on local data with every outside service switched off. Each bug comes with steps, a picture, a script that repeats it and its cause.
- **seo** knows the search, sharing and AI-search rules (metadata, canonicals, share cards, JSON-LD, sitemap, images, AI crawlers) and reviews or fixes pages against them, reading the built site the way a crawler does.
- **performance** measures the built site (Core Web Vitals, bundle, fonts, images) before and after a change instead of guessing.

Two commands wrap the common runs: `/crew:ui <route>` is the rendered UI audit, and `/crew:ship` is review → UI audit → gate → deploy check. For a whole site rather than a change, `/crew:site-audit` runs the lot: audit, safe fixes, ship, report. Add `report only` to change nothing, `all` for every site, and `full` for the browser runs too (e2e, the UI audit and a bug hunt).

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
| `crew:build`       | agent | Runs every check CI runs (audit, format, types, lint, tests, build, built-output, SEO, CSP, smoke), fixes what fails, commits, pushes and looks at the deployed change. |
| `crew:review`      | agent | Read-only review of a change: logic, data, errors, API/security, UI states, tests and unintended changes.         |
| `crew:screenshots` | agent | Reads the last Playwright run: the pictures of what failed, each beside a page with nothing wrong, the layouts that changed (ignoring data changes), and the pages not spaced like the others. |
| `crew:bootstrap`   | agent | Renders the built site (screenshots, DOM metrics, contrast, focus, axe) and compares pages' frames; reports and fixes UI. |
| `crew:bug-hunter`  | agent | Explores the built site in a browser for what breaks when it's used: forms, saves, navigation, dates, access. Reports proven bugs in `e2e-bugs/report.md`; only when asked, never fixes. |
| `crew:seo`         | agent | Reviews pages against the seo rules by reading the built `out/`; fixes them when asked.                           |
| `crew:api`         | agent | Builds, reviews and tests the Pages Functions API, its validation and its access map. For projects with `functions/`. |
| `crew:database`    | agent | Manages D1 migrations, schema and data health; read-only on production. For projects with a D1 binding.           |
| `crew:security`    | agent | Reviews auth, access, input, uploads, headers/CSP (including what the CSP blocks), secrets and dependencies; fixes them when asked. |
| `crew:performance` | agent | Measures LCP, CLS, INP, the bundle, fonts and images on the built site, reports findings and fixes them when asked. |
| `/crew:ui`         | command | Runs `crew:bootstrap`'s rendered UI audit for one route or the whole site; `/crew:ui walk add a bill` does the task on a phone and counts the taps. |
| `/crew:ship`       | command | Review, UI audit when the change is visual, the gate, then a look at the deployed result.                        |
| `crew:bootstrap`   | skill | Bootstrap 5.3 (Sass), Motion, light/dark, layout, accessibility and design rules for building UI.                 |
| `crew:a11y`        | skill | WCAG 2.2 AA: dialogs, forms, live regions, keyboard, contrast, zoom/reflow, reduced motion and target sizes.      |
| `crew:seo`         | skill | Search, sharing and AI-search rules: metadata, canonicals, Open Graph, JSON-LD, sitemap, images, AI crawlers.     |
| `crew:d1`          | skill | D1 and Wrangler rules: bindings, batches, migrations, schema, backups, shared databases and production safety.    |
| `crew:cloudflare`  | skill | Pages Functions, D1, R2, Workers, Wrangler, secrets, `_headers`/`_redirects`, caching, deploy and debugging.      |
| `crew:nextjs`      | skill | Next.js 16 App Router and static export: boundaries, routes, metadata, images, fonts, Turbopack and errors.        |
| `crew:security`    | skill | Security rules: sign-in, sessions, CSRF, SQL, uploads, headers/CSP, secrets and personal data.                     |
| `crew:testing`     | skill | Vitest, smoke and Playwright conventions: layers, fixtures, live data, failure paths and flakes.                   |
| `crew:systematic-debugging` | skill | Find the root cause before fixing: reproduce, trace, test one theory at a time, then a failing test and one fix. From [superpowers](https://github.com/obra/superpowers) (MIT). |
| `crew:performance` | skill | Core Web Vitals, bundle, fonts, images/R2 pipeline and measuring before and after.                                |
| `crew:setup`       | skill | Sets up a project: plugin, hook, templates, scripts, port, `CLAUDE.md`, theme and the gate.                       |
| `crew:docs`        | skill | Checks `CLAUDE.md`, the gate and scripts, ports, theme values and owned templates against the code.               |
| `crew:site-audit`  | skill | Audits a whole site, or all of them, when asked: hands each area to its agent, checks the wording, live site, links and Unicode itself, holds it to a best-practice checklist, fixes what's safe, ships and writes a report. |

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
- **`.claude/theme.md`**: only the project's own theme values (colours, extra type tokens, anything that differs from the skill's shared theme), its components, motion and allowed exceptions (UI findings left for later go in the workspace `backlog.md`, in the folder above the repo). Start from [`skills/bootstrap/theme-template.md`](skills/bootstrap/theme-template.md). A normal page uses the project's page header (`PageHeader` from `templates/src/components/page-header/`, copied once and then the project's own); every page shares the same `<h1>`, description line and `.container` width.
- **A pull script** (`npm run db:pull`) when the project has a database: it replaces the local database (and files such as photos) with a fresh copy of production, read-only on production. Tests and screenshots always run on live data, never seeded samples; `build` writes the script if it's missing.
- **Playwright tests** (for `screenshots`): each run draws what failed in `e2e-failures/<device>/` and writes each page's measurements to `e2e-screenshots-latest/<device>/<page>.layout.json`; a changed page's replace its kept ones in `e2e/screenshots/<device>/`, the old ones go to `e2e-screenshots-previous/<device>/` and what moved to `e2e-screenshots-diff/<device>/`. All five folders go in `.gitignore` (`/e2e-failures/`, `/e2e/screenshots/`, `/e2e-screenshots-latest/`, `/e2e-screenshots-previous/`, `/e2e-screenshots-diff/`): they show the local database, so they never go in git.
- **Search: only anuja-lamahewa is open to search engines.** Every other project is `noindex` with no sitemap or JSON-LD, reached by typing its URL ([`skills/seo/SKILL.md`](skills/seo/SKILL.md)).
- **SEO decisions** in anuja-lamahewa's `CLAUDE.md`: the site URL, where metadata and JSON-LD live, the share images, which pages are private. `crew:seo` checks the built `out/` with `scripts/seo/pages.mjs` (copied from crew's templates, no dependencies), run as `npm run seo:check`, in the gate after the build. Starting points for a new site's metadata, JSON-LD, sitemap, robots and share card are in [`skills/seo/templates/`](skills/seo/templates/).
- **API and database decisions** in `CLAUDE.md`: the access map, error shape, database name and binding, migration and schema commands, a shared-database prefix and the rows that are never deleted. `crew:api`, `crew:database` and `crew:security` read them before touching a route or a table.
- **Project-only rules stay in `CLAUDE.md`** (and `.claude/theme.md`), not in a project agent. Every agent and skill lives here; a project that has its own `api`, `database` or other agent moves its project-specific rules into `CLAUDE.md` and deletes the copy.
- **Docs that match the code**: `crew:docs` checks the required `CLAUDE.md` sections, the gate and every `npm run` it names, the dev/test/API ports, `.claude/theme.md` against `src/` (including that every component it names still exists), and the files under `own` in `.claude/crew-templates.json`. Run it after a command, port, theme or route change. `crew:setup` walks through a new project end to end.

A project's old agent with the same name as a crew agent is a separate agent (`build` vs `crew:build`), so remove it when switching to the plugin.

### Local ports

Every project on my machine has its own port in 8790–8799, so they can all run at once without one project's pages reaching another's API. They're the only local addresses the Google sign-in client and the Maps browser key allow (exact `http://127.0.0.1:<port>/api/auth/callback` redirect URIs), so every local server, `npm run dev` included, listens on `127.0.0.1` and is opened at `127.0.0.1`, never `localhost`. A project's dev and test servers share its port, so stop `npm run dev` before a smoke or e2e run. If something already answers on the port when the e2e tests start, a public site (`SIGN_IN_AS` null) runs against it and leaves it running; a site with sign-in stops at once with an error, since that server doesn't know the run's `E2E_SECRET`.

| Port | Project                                                           | `dev:api` (internal) |
| ---- | ----------------------------------------------------------------- | -------------------- |
| 8790 | playground: `npm run dev`, smoke and e2e server                   | 8788                 |
| 8791 | playground: the smoke test's fake Telegram, Resend and OpenAI     |                      |
| 8792 | unlisted site A: `npm run dev` and e2e server                     | 8781                 |
| 8793 | anuja-lamahewa: `npm run dev`, smoke and e2e server on `out/`     | (no API)             |
| 8794 | unlisted site B: `npm run dev` and e2e server on `out/`           | 8782                 |
| 8795 | unlisted site C: `npm run dev`, smoke and e2e server on `out/`    | (no API)             |
| 8796 | template (the starting point for a new site): `npm run dev`, smoke and e2e server on `out/`; also the spare, for exploring with an extra `wrangler pages dev` | (no API)             |
| 8799 | games: `npm run dev`, smoke and e2e server on `out/` (its Imposter and Gloomhaven smoke tests use 8797 and 8798) | (same port)          |

This repo is public, so a site about or for someone else is never named in this README: it's an "unlisted site", and its own `CLAUDE.md` gives its port.

A project sets its port in `package.json` (`"dev": "next dev -H 127.0.0.1 -p <port>"`) and `e2e/project.ts` (`PORT`). `next dev` proxies `/api` to the project's own `wrangler pages dev` (`dev:api` in `package.json`, the proxy in `next.config.ts`); that port is only used inside the machine, so it isn't in Google's lists. A new project takes the spare port, and its URI goes into the Google client first.

### Warn when crew isn't installed, or a copied file drifts

Committing `enabledPlugins` doesn't install the plugin: each machine still runs `/plugin install crew@crew-marketplace` once. Copy [`templates/.claude/hooks/check-crew.mjs`](templates/.claude/hooks/check-crew.mjs) to the project's `.claude/hooks/` and add a SessionStart hook to its `.claude/settings.json`. It never blocks the session. It checks `~/.claude/plugins/installed_plugins.json` for `crew@crew-marketplace` and, when it's missing, shows the install command and tells Claude. When it's installed, it compares the project's copies of the templates below with the installed plugin's and lists any that differ, or that are missing from a group the project uses (e2e, `playwright.ui.config.ts`/`scripts/ui/`, `scripts/db/`, `scripts/repo/`, `src/styles/`, `src/lib/sign-in/` and the components), so a fix made in one project's copy, or a template updated here, shows up at once. `scripts/seo/pages.mjs` is optional: kept up to date where a project has it, never added; `scripts/preview/shot.mjs` is expected in a project with `playwright.config.ts`, and `scripts/ui/` in one that uses the UI audit. A starter (`e2e/project.ts`, `scripts/db/pull.json`, `_headers`, `_redirects`, the API middleware, the deploy workflow, Dependabot, `.gitignore` and the `src/components/page-header/` and `src/components/site-footer/` starters) is never compared or copied: the project's copy is its own. `node .claude/hooks/check-crew.mjs --sync` copies crew's versions over the shared files (`npm run update:crew` runs it after updating the plugin). A file the project keeps its own version of on purpose goes under `own` in `.claude/crew-templates.json`, e.g. `{ "own": ["scripts/db/pull.mjs"] }`.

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

A few templates are starting points rather than shared copies: `_headers`, `_redirects`, the API middleware, the deploy workflow, `dependabot.yml`, `.gitignore`, `src/components/page-header/` and `src/components/site-footer/`. They differ by project by design, so the hook never compares or copies them; copy one once, then it belongs to the project.

### Playwright tests: [`templates/e2e/`](templates/e2e/) and [`templates/playwright.config.ts`](templates/playwright.config.ts)

Every page, and every popup listed in `POPUPS`, in real browsers (by default iPhone 17 in WebKit, upright and on its side, the most used iPad at 820 × 1180, and a 1080p desktop in Chrome, in light mode only for now; the profiles are in `e2e/devices.ts`), each one checked for console errors, failed requests, sideways scrolling, tap targets under 24px (under 44px noted), broken images, images not the shape their CSS `aspect-ratio` asks for, a card over 1.5 times another's height in a row of equal columns, and popups or their buttons off screen. Pages are found from `src/app`, so a new page is tested without listing it.

**The frame.** Every page is also held to the frame all the sites share (`e2e/frame.ts`): the header, the content and the footer start and end on the same edges, the content starts 24px under the header, what follows a page's title starts 24px under it, the header and footer are 61px tall (a phone's header 105px when its links need a row), the header stays at the top while the page scrolls (of two rows, the links'; on a screen under 480px tall, a phone on its side, it scrolls away), a page's title is 36px (30px on phones), on the home page too, and body text is 14px. A page that shows no title fails. The numbers are crew's, the same as `_crew-layout.scss` and `_crew-rules.scss`, not the site's own majority, so a site that's off everywhere fails too. A page that breaks a rule on purpose says which and why in `FRAME_EXCEPTIONS`; the other rules still hold it.

**The frame, in the gate.** `npm run frame:check` ([`templates/playwright.frame.config.ts`](templates/playwright.frame.config.ts), `e2e/frame.spec.mts`) is the last step of `npm run check`, so a page can't leave the frame between two e2e runs. It opens each page once as `SIGN_IN_AS` and, on a site with a sign-in, once more signed out, as its visitors see it (a private page's sign-in, a public page without the admin's tools), a few at a time in one Chromium, and resizes it to every device in `DEVICES` instead of opening it again on each: 45 pages, both ways and at five sizes, take about a minute. It downloads nothing (Playwright's Chromium when it's installed, else the computer's Chrome, which GitHub's runners have), lets no page reach the internet, and passes on an empty database, as on GitHub, so test data a project's own `SERVER` adds has to go into one too. A page that's off is opened a second time before it counts, because on a busy computer one can be measured before its scripts have run; what was wrong only the first time is printed. When it fails it lists each page, what's off and by how much, and draws the first five in `e2e-failures/frame/`.

**Pictures of what failed.** A page or popup that fails is drawn in `e2e-failures/<device>/<page>.png` (`e2e/failures.ts`), beside one with nothing wrong (above it on a wide screen), both at real size, with green lines where the frame's edges should be, red boxes round what's wrong and the problems in words; `<page>-plain.png` is the same part with nothing drawn on it. A page that passes again takes its pictures away. Nothing else is photographed: every page's measurements are kept in `<page>.layout.json` instead, and one whose boxes moved by more than 2px since the last layout change is noted, with what moved in `e2e-screenshots-diff/`.

**Every page's picture,** for a change numbers can't show (a colour, a missing icon): `E2E_PICTURES=all npm run e2e` (PowerShell: `$env:E2E_PICTURES="all"; npm run e2e`). A picture replaces the kept `e2e/screenshots/<device>/<page>.png` only when the layout changed (a new size, over 1% of pixels, or a box that moved), the old one goes to `e2e-screenshots-previous/` and the change in red to `e2e-screenshots-diff/`. A new outline style (`OUTLINES` in `e2e/screenshots.ts`) replaces every kept picture on the next such run, marked as a style change. Every picture, the failures' too, has its elements outlined (blue boxes, orange links, buttons, fields and tabs; text none), drawn as outlines that take no space, so misalignment shows and the layout is the page's own.

**Notes.** Beside the boxes, each `<page>.layout.json` has an `alignment` list measured in the browser (`alignmentOf` in `e2e/layout.ts`): controls in one row of different heights or off one line, neighbours whose edges miss lining up by 3 to 8px, an element sticking out of its parent, each with the elements' names and position. They are notes, never compared and never failing a test, so `crew:screenshots` can find alignment problems without opening every image. `e2e/alignment.spec.mts` tests these rules, the frame's, and the UI audit's card heights, keyboard pass and frame on every device against small pages with a known fault each, and against layouts made that way on purpose that must give no notes (a row of chips that scrolls, an icon beside text, a badge over a corner), so a run with no notes means the pages are clean, not that a rule broke. The pages are also compared with each other, which no page's own last screenshot can do: at the end of the run `e2e/spacing.ts` prints every page whose title is at another height than on the pages like it (nothing above it, the same Back button, centred), or whose cards are another gap apart than on most pages, by more than 2px, and lists them per device in `e2e-screenshots-latest/spacing.json`. That reports, never fails. The gap under the title is part of the frame above, so it does fail: from the title and the lines with it (its `<header>`, or the `<h1>` and the paragraphs just under it) to the next thing, on the page or in the panel the title is in. The pages with nothing there to measure are printed, so they aren't taken for pages that are right. A page that differs on purpose from any of these goes in `FRAME_EXCEPTIONS` with the rule `spacing`.

After a run with every page's picture (passed or failed), `e2e/flow.ts` merges each device's screenshots from that run into one image, `e2e-screenshots-latest/<device>.png` (`mobile.png` for the phone): every screen side by side under its name, in the order a visitor goes through the site (`FLOW` in `e2e/project.ts`, then other pages A to Z, then popups). A run too wide for one image wraps into more rows, read left to right then top to bottom, and a strip over 100 million pixels is scaled down to fit. Only screenshots that run took count, so `npm run e2e -- --project=mobile` gives just `mobile.png`.

Settings: `e2e/project.ts` (port, devices, who to sign in as, the test server's bindings or a server of the project's own, queries and tabs that are screens of their own, the flow order for the merged image, live-data screens, pages that leave the shared frame on purpose, a check on each page before it's drawn, the popups). To set up a project:

1. Copy `templates/e2e/*` to `e2e/`, `templates/playwright.config.ts`, `templates/playwright.frame.config.ts`, `templates/playwright.bugs.config.ts` and `templates/playwright.ui.config.ts` to the root, and `templates/scripts/ui/*` to `scripts/ui/`; fill in `e2e/project.ts`.
2. `npm install -D @playwright/test pixelmatch pngjs @types/pngjs`, then `npx playwright install webkit chromium`. Add `@axe-core/playwright` for the audit's accessibility pass (optional; it says so when missing).
3. Scripts: `"e2e": "npm run db:pull && playwright test"`, `"e2e:mobile"` with the phone devices, `"ui:audit": "playwright test -c playwright.ui.config.ts"`, and `"frame:check": "playwright test -c playwright.frame.config.ts"`, last in `check`. Gitignore `/e2e-failures/`, `/e2e/screenshots/`, `/e2e-screenshots-latest/`, `/e2e-screenshots-previous/`, `/e2e-screenshots-diff/`, `/e2e-ui/`, `/e2e-bugs/`, `/test-results/`.
4. Add `e2e/` to knip's `entry` (`e2e/**/*.spec.mts`), `scripts/ui/` (`scripts/ui/**/*.spec.mts`) and `project`.
5. `npm run build`, then `npm run e2e` and `npm run ui:audit`.

It assumes a Next.js static export served by `wrangler pages dev` and a `session` cookie of `base64url({ email, exp })` plus its HMAC-SHA256 under `SESSION_SECRET` (`sessionToken()` in `e2e/server.ts`; a project's own `SERVER` must use `process.env.E2E_SECRET`). Popups are Bootstrap modals (`role="dialog"` or `"alertdialog"`, `.modal-content`) or native `<dialog>`s, each with a "Close" button; one can sit behind a tab (`tab`) or exist only on phones (`wide: null`).

### Bug hunt: [`templates/playwright.bugs.config.ts`](templates/playwright.bugs.config.ts)

What `crew:bug-hunter` drives the browser with. Ask for it in words ("hunt for bugs in the expenses calendar", "bug hunt the whole site"); it never runs otherwise, and isn't in the gate. It writes its own small scripts in `e2e-bugs/` (gitignored: they, the report and the pictures show the local database) and runs them with this config, on the e2e tests' server and devices: `npx playwright test -c playwright.bugs.config.ts B1 --project=mobile` repeats bug B1, and fails until it's fixed.

A hunt presses Save and Send, and wrangler gives the local server every key in `.dev.vars`, so this config starts it with all of them blank (`E2E_NO_KEYS`, `e2e/keys.ts`): no email or Telegram message can reach anyone, and a server that's already running, which has the real keys, is refused. Those features then fail as "not set up", and the report lists them as not tested. A project with a `SERVER` of its own (playground's has fakes) decides for itself. What the hunt saves is local, and `npm run db:pull` puts the local database back.

### UI audit: [`templates/scripts/ui/`](templates/scripts/ui/) and [`templates/playwright.ui.config.ts`](templates/playwright.ui.config.ts)

The rendered UI review behind `crew:bootstrap` and `/crew:ui`, separate from the e2e suite because it reports instead of failing. For every screen and popup, per device, it holds the page to the frame all the sites share (`e2e/frame.ts`, the e2e tests' own check), records its title, description line, grid columns, buttons and smallest target, measures text contrast in the device's colour mode, finds clipped text, sideways scroll, overlapping siblings, unequal cards and tiny targets, runs the keyboard pass (a stop with no focus ring, on the control or wherever it's drawn for it, on something invisible, or that loses the focus) and axe (when installed), and reports failed requests and broken images. It writes `e2e-ui/<device>/report.md` and `report.json`, plus `<screen>.png` with each finding outlined and numbered. It then compares the pages and lists those whose description line or grid isn't what most have, or whose title height or gap between cards differs from most pages' by more than 2px (`e2e/spacing.ts`, as in the e2e run), and the ones with no gap under the title to measure; a page excused from `spacing` in `FRAME_EXCEPTIONS` (`e2e/project.ts`) is left out. Cards side by side should be as tall as each other; a grid's second row may be taller than its first. `UI_ROUTES=/offers npm run ui:audit` limits a run to one route.

Beside the project's `DEVICES` it runs `mobile-dark`, the phone in dark mode (left out on a site that is always dark, where every device already is), so contrast is measured in both modes: `npm run ui:audit -- --project=mobile --project=mobile-dark`.

### Theme: [`templates/src/styles/`](templates/src/styles/)

`_crew-layout.scss` is the frame every site shares: the page's width and side margins (`$crew-page-width`: standard or narrow), the space above and below its content (`page-space`), the header's and footer's height, and the header staying at the top while the page scrolls (`id="site-header"`; `$crew-header-two-rows` where a phone's links have a row of their own; `--header-stays`, how much of the screen it keeps, for what sticks under it). `_crew-rules.scss` imports it; a site with its own theme (anuja-lamahewa) imports only that file and `_crew-digits.scss`, right after Bootstrap, and lists the other two under `own` in `.claude/crew-templates.json`. The numbers are also in `e2e/frame.ts`, which checks them on every page: change both together.

`_crew-variables.scss` (imported by `globals.scss` after the project's variables, before Bootstrap; every value `!default`) and `_crew-rules.scss` (right after Bootstrap): the shared type scale and tokens, 16px fields, corners, cards, shadows, status colours, soft buttons, `btn-touch`, motion's durations and curves, press and hover feedback, touch-sized switches. The bootstrap skill describes them under "Shared theme"; a project's `.claude/theme.md` lists only what differs.

`_crew-digits.scss` is `.tabular-nums`, for numbers that line up or change in place. Poppins has no equal-width digits, so the class takes them from [`poppins-digits/`](templates/src/styles/poppins-digits/): Poppins' own ten digits, each as wide as its 0, about 1 KB a weight. [`scripts/poppins-digits.py`](scripts/poppins-digits.py) makes them from the original fonts. They are under the SIL Open Font License, like Poppins (`OFL.txt` beside them), not crew's MIT licence. `_crew-rules.scss` imports it.

### Motion: [`presets.ts`](templates/src/components/motion/presets.ts), [`popup-panel/`](templates/src/components/popup-panel/), [`swipe/`](templates/src/components/swipe/), [`count-up/`](templates/src/components/count-up/) and [`morph/`](templates/src/components/morph/)

The movement every site shares, described in the bootstrap skill's rule 11; CSS has the same in `_crew-rules.scss` (`--motion-*`, `--ease-*`). Copy only the ones the project uses; each is kept in step where a project has it, never added on its own.

- `src/components/motion/presets.ts`: `spring`, `bouncy`, `leave` (exits), `menuMotion` (dropdown menus), `stagger(index)`, and `swiped()` and `thrown()` for a drag let go. A project's own presets go in `motion.tsx` beside it. Add `src/components/motion/presets.ts` to knip's `entry`, so the ones a project doesn't use aren't reported.
- `src/components/popup-panel/popup-panel.tsx`: `<PopupPanel className="modal-dialog modal-dialog-centered">`, the moving part of a sheet or dialog, inside a `.modal` in an `<AnimatePresence>`. It grows out of the tap that opened it, and taps reach the page as soon as it starts to close. With `onClose`, Back (or an iPhone's edge swipe) closes the popup instead of leaving the page, and the page behind is `inert`, except its live regions (toasts); `popup-stack.ts` beside it does both. Focus, Escape and the backdrop stay in the dialog. Needs `presets.ts`.
- `src/components/sheet/`: `<Sheet open title footer onClose>` and `<SheetFooter>`, the popup for forms and details. It stays centred above an iPhone's keyboard without the page jumping, keeps its title and buttons in view while its body scrolls, traps focus, and presses its main action on Enter. Needs `popup-panel/`, and the project's own `<Portal>` (`src/components/portal/`), `<Spinner>` (`src/components/spinner/`), and `shake()` and `PROBLEM_EVENT` in `src/components/motion/motion.tsx`; copy those from playground.
- `src/components/swipe/`: `<Swipe view={photo.id} position={index} onPrevious={…} onNext={…}>`, one of a row of views, stepped by a swipe that carries on at the finger's speed. The page keeps its own buttons and arrow keys, which slide the same way. Needs `presets.ts`.
- `src/components/count-up/count-up.tsx`: `<CountUp value={n} format={formatMoney} />`, a number that rolls to its new value once it's on screen; `suffix="+"` for "5,000+"; `initial={false}` starts at the value and only rolls when it changes.
- `src/components/morph/morph.tsx`: `<Morph name="player-3">` round the same thing on two pages, which glides between them (React's `<ViewTransition>`; its CSS is in `_crew-rules.scss`).

### Links within a page: [`templates/src/components/jump-link/`](templates/src/components/jump-link/)

`<JumpLink to="content">Skip to content</JumpLink>` for the skip link and any other link to a part of the same page. A plain `<a href="#content">` leaves a history entry Next's router doesn't know, so after going on to another page Back changes the address and not the page. Copy it once; after that the hook keeps it in step.

### Back to top: [`templates/src/components/back-to-top/`](templates/src/components/back-to-top/)

`<BackToTop />`, between the page and the footer in the root layout: a 48px rounded square with a bold arrow, at the bottom right once a page has scrolled down 900px. It is a `btn-primary`, so it takes each site's own button colour and corners. It stays on screen, and where the page ends it rests on the footer's top edge, so it never covers the footer's words or the page's last line; on a big desktop it sits beside the page (`--floating-end` in `_crew-layout.scss`). Plain CSS, no Motion; a site without `_crew-rules.scss` sets `--motion-base` and `--ease-spring` itself. Copy it once; after that the hook keeps it in step.

### Page header: [`templates/src/components/page-header/`](templates/src/components/page-header/)

The starter every normal page uses so pages line up: `<PageHeader title="Offers" subtitle="What's on this month" aside={<Link …>}>` renders the page's one `<h1>`, a short `text-body-secondary` description line and an optional action, then a slot for the project's tabs, on the full width of `.container`. `wrap` (default) drops the action under the title when there's no room; the row is tall enough for a button, so tabs with and without an action have the same header height. It's a starter, not a shared copy: copy both files once, adapt it to the project (a motion reveal, a different spacing) and add it under **Components** in `.claude/theme.md`; the check-crew hook never syncs or overwrites it.

### Site footer: [`templates/src/components/site-footer/`](templates/src/components/site-footer/)

The starter for the footer under every page, as the bootstrap skill describes it: `<footer id="site-footer">` centred on every screen, its parts (the site's name and year, any line of its own, the credit) each a `d-block d-md-inline` span, so it is one line on iPad and desktop and one line per part on phones. The credit, `Built by Anuja Lamahewa.`, links to anujalamahewa.com in the same tab, with no arrow. It reads the name from `src/lib/site.ts` (the seo skill's template). Its height, padding and text size are in `_crew-layout.scss` (`#site-footer`), so they're the same on every site. It's a starter: copy it once and change the words; the check-crew hook never syncs it, and `check-repo.mjs` fails a footer with the credit that isn't centred, keeps the arrow or `target="_blank"`, or doesn't stack its parts on phones.

### Google sign-in: [`templates/src/lib/sign-in/`](templates/src/lib/sign-in/)

The security-critical part of Google sign-in on Pages Functions, so a fix reaches every project at once:

- `session.ts`: the `session` cookie (`base64url({ email, exp })` plus its HMAC-SHA256 under `SESSION_SECRET`, 30 days, `HttpOnly; Secure; SameSite=Lax`), `sessionEmail()` (signature and expiry only), and signing helpers for links.
- `google.ts`: `startSignIn()` for `GET /api/auth/login?next=`, `finishSignIn()` for the callback (checks the OAuth state, swaps the code for the verified email, with a 15 s timeout), `safeNext()`, `siteOrigin()`, `sameOrigin()`, `redirect()`.

A project keeps who may sign in and what they may open: its callback decides whether `finishSignIn()`'s email gets a session, and its own check runs on every request (playground: page access in D1; unlisted site A: an admin list). Add `src/lib/sign-in/*.ts` to knip's `entry`, so the exports a project doesn't use aren't reported.

### Admin sign-in and API helpers (unlisted sites A and B)

For a small site whose only sign-in is its admins'. Copy only the files the project uses; the check-crew hook keeps each copy in step.

- [`templates/src/components/sign-in-card/sign-in-card.tsx`](templates/src/components/sign-in-card/sign-in-card.tsx): `<SignInCard next="/admin" notAdminMessage="…">why</SignInCard>`, the Google sign-in card for `/admin`. It shows the callback's `?auth_error=` once (`not_admin` shows `notAdminMessage`, which has a plain default; anything else "didn't finish") and takes it out of the URL.
- [`templates/src/lib/use-json.ts`](templates/src/lib/use-json.ts): `useJson<T>(url, { refreshMs })` returns `[load, change]`: loading, error or ready, refreshed on the interval and when the tab comes back (only while it's visible), keeping the shown data when a refresh fails, and never letting an answer asked for before a change put the old data back. Needs `getJson()` and `errorText()` from the project's `src/lib/client.ts`.
- [`templates/src/lib/server/http.ts`](templates/src/lib/server/http.ts): `json()` (never cached) and `readBody()` (the JSON body as an object, or null) for Pages Functions.

### Security headers, redirects and API middleware: starting points

Copy one when the project needs it; it isn't synced, because every project's origins, public paths and history are its own.

- [`templates/public/_headers`](templates/public/_headers): the security headers on `/*` (HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, CSP), the immutable cache for `/_next/static/*`, and `noindex` (the whole site, except for anuja-lamahewa, which has it only on its `*.pages.dev` copies). The CSP starts at `default-src 'self'`; add only the origins the built `out/` really loads (the security skill's checklist). Cloudflare Web Analytics and Google Maps are the two traps, and both are documented there.
- [`templates/public/_redirects`](templates/public/_redirects): the rule format, with a permanent move kept straight to the final URL.
- [`templates/functions/api/_middleware.ts`](templates/functions/api/_middleware.ts): deny-by-default JSON middleware for a project with crew's sign-in. A path and method missing from its `PUBLIC` map needs a signed-in admin; cross-site writes are refused; thrown errors and the Pages 404/405 become JSON, never cached; every response is `nosniff`, and JSON is `no-store`. `_headers` doesn't apply to Functions responses, so this is also where the API's headers belong. List the sign-in routes and the public reads before deploying, or the API locks everyone out.

### Deploy workflow, Dependabot and `.gitignore`: starting points

- [`templates/.github/workflows/deploy.yml`](templates/.github/workflows/deploy.yml): `npm ci` on Node 24, the Next.js cache, `npm run check`, then `wrangler pages deploy out` on `main` only. Pull requests (Dependabot's) run the checks without the deploy; `permissions: contents: read`, one deploy at a time. Set the Pages project name and keep a project's own extra steps.
- [`templates/.github/dependabot.yml`](templates/.github/dependabot.yml): monthly npm and GitHub Actions groups, a 7-day cooldown, majors in their own PR, Bootstrap pinned to 5.3.
- [`templates/.gitignore`](templates/.gitignore): build output, `.env*`/`.dev.vars`, generated types, local database copies (`database/downloads/`, `database/seeds/`), the four screenshot folders, `e2e-ui/`, `e2e-bugs/` and `preview/`.

### Repo checks: [`templates/scripts/repo/`](templates/scripts/repo/)

- `check-repo.mjs` (`npm run lint:repo`): empty files, folders and config variables; CSS Module classes defined but unused or used but undefined (re-exports followed); raw font sizes; form fields under 16px; and the mechanical half of the UI rules - Bootstrap JS attributes, v4/deprecated class names (matched as whole tokens, so `btn-danger-soft` is not `btn-danger`), fixed theme colours, raw hex, `motion.*`, literal inline styles, `!important`, removed outlines, clickable non-buttons, shrunk fields and page-narrowing columns. A real exception opts out on its line with `check-repo: allow -- why` in a comment (`//` in source, `/* ... */` in JSX or CSS), or for a whole file with `check-repo: <rule> allowed` (and `check-repo: raw font sizes allowed` / `check-repo: raw hex allowed` for those).
- `check-out.mjs` (`npm run lint:out`, after the build): reads every page in `out/` for Bootstrap JS attributes and v4/deprecated classes that only appear once React has rendered, and every client chunk for Bootstrap's JS bundle. It has no allow comments: the built output is what ships.
- `check-csp.mjs` (`npm run csp:check`, after the build, when the project has a CSP): compares `public/_headers`' policy with the external scripts, styles, images, fonts, frames and media in `out/`, the CSS `url()`s, and the inline scripts/styles. A missing origin fails here instead of in a visitor's console; an allowed origin that isn't in the static pages is noted for a runtime check.
- `update-crew.ps1` (`npm run update:crew`): updates or installs the plugin for the project, then syncs the templates.

### SEO check: [`templates/scripts/seo/pages.mjs`](templates/scripts/seo/pages.mjs)

`npm run seo:check`, after the build: `"seo:check": "node scripts/seo/pages.mjs out"`. It reads every page in `out/` the way a crawler does (no JavaScript), prints its title, description, canonical, robots, h1, share card, JSON-LD and images, then checks the sitemap and robots.txt against them, that neither `robots.txt` nor `_headers` hides a page's canonical address, and that each share image exists. It exits 1 on a blocking problem. Only for anuja-lamahewa, the one site in search: the script is added to the gate after the build and before smoke, so CI catches it too. `--json` prints the raw data.

### Docs check: [`skills/docs/check.mjs`](skills/docs/check.mjs)

`node skills/docs/check.mjs <project> --crew .` (or the `docs` skill) checks the mechanical parts of a project's docs against its code: the required `CLAUDE.md` sections, the gate and every `npm run` it names, `dev`/`e2e/project.ts`/`dev:api`/Next-proxy ports, every hex and `--app-*` token in `.claude/theme.md` against `src/`, every component the theme lists against `src/components/`, the files listed under `own` in `.claude/crew-templates.json`, and (with `--crew`) the project's row in the Local ports table. Read-only; exits 1 on a problem. A colour Bootstrap computes is skipped when its line says computed, derived or automatically.

### One-page preview: [`templates/scripts/preview/shot.mjs`](templates/scripts/preview/shot.mjs)

`node scripts/preview/shot.mjs /offers --device=phone --dark` screenshots one page against the running dev or smoke server, to `preview/` (gitignored), and prints console errors and failed requests. `--full`, `--browser=webkit`, `--width`/`--height`, `--wait` and `--strict` (exit 1 on a browser problem) are there for a quick check before the full e2e run.

### Smoke test: [`templates/scripts/smoke/site.mjs`](templates/scripts/smoke/site.mjs)

`npm run smoke`, the last step of `npm run check`, after the build (`"smoke": "node scripts/smoke/site.mjs"`, with `npm run db:migrate:local && ` first in a project with a database). It stops with an error when something already answers on the port, so it never tests another server. It serves `out/` with `wrangler pages dev` on the project's `PORT` (from `e2e/project.ts`; functions, `_headers` and `_redirects` included; a local database, never production) and checks that every page in `out/` answers 200 as HTML with exactly one `<h1>` and JSON-LD that parses, that every local file a page links (`src`, `href`, `srcset`) answers, and that every file in `public/` and `out/`'s top level answers without being an HTML page. Project-specific checks go in `scripts/smoke/site.json` (optional): `{ "expect": { "/": ["text"] }, "noH1": ["/path"], "api": ["/api/path"] }`. Playground keeps its own, larger smoke test (`scripts/smoke/run.mjs`).

### Live data: [`templates/scripts/db/pull.mjs`](templates/scripts/db/pull.mjs)

`npm run db:pull` replaces the local D1 database, and the R2 files its pages show, with a fresh copy of production: it reads production with plain queries (read-only: the tables, their indexes, triggers and views, and every row; never `wrangler d1 export`, which makes the whole database refuse queries while it runs, every site on a shared one, and leaves out the indexes and triggers of an export of some tables), saves the local tables the same way to `database/downloads/<database>-local-backup.sql`, replaces them with production's in one all-or-nothing step, applies local migrations, then copies the listed R2 objects over the local ones. It works while `wrangler pages dev` is running. Tests and screenshots always run on this, never on seeded samples.

Settings: `scripts/db/pull.json` (the database name, a `tablePrefix` when the database is shared with other projects (one prefix or a list), and the R2 buckets with a query listing the keys to copy; `"optional": true` on a bucket entry skips keys production doesn't have, such as an older format only some rows use). Add `"db:pull": "node scripts/db/pull.mjs"` and gitignore `/database/downloads/` (personal data). A project that wants live data before every local build starts its build with it: `"build": "node scripts/db/pull.mjs --build && ..."`. With `--build` it is skipped in CI, and a failure (offline, no Cloudflare login) only warns, so the build goes on.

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
node --test "tests/*.test.mjs"         # the check scripts against fixtures
```

CI (`.github/workflows/ci.yml`) runs `claude plugin validate .`, `node --check` on every Node script under `templates/`, `skills/` and `tests/`, and `node --test "tests/*.test.mjs"` on each push and pull request. The tests build a throwaway project with git, copy a check script to the path it takes in a project, and assert that a clean fixture passes, a violation is reported, and an allow comment silences it, so a rule that stops matching fails here rather than in a project. A warning such as the missing version doesn't fail it; a broken frontmatter, missing file or invalid JSON does. The project is MIT licensed ([`LICENSE`](LICENSE)).
