---
name: testing
description: Testing conventions for these Next.js + Cloudflare projects - Vitest unit tests for pure logic and validation, the smoke test for the built site and API, Playwright for browser screens and screenshots, test data and local D1, fakes for external services, what to cover (auth, boundaries, idempotency, errors, dates), and rules such as no data-testid, no fixed sleeps and no e2e in the gate. Use when adding or changing a test, deciding which layer a case belongs to, fixing a flaky test, or reviewing test coverage.
---

# Testing

Shared rules for the projects in this workspace. Tests are there to catch a real regression, not to raise a number: a small, deterministic suite at the right layer is worth more than a large, flaky one. There are a few layers, and each has one job.

**The project comes first.** `CLAUDE.md` names the test commands, the gate and any project-specific helpers; it wins over this skill. If a project has no unit tests, don't invent a framework: start with the smoke test, and add Vitest only when there's pure logic worth pinning.

## The layers

- **Unit (Vitest):** pure functions, validation, formatting, date/currency logic, state reducers, access rules, SQL-building helpers. Fast, no browser, no network, no real database unless a helper explicitly gives one. Run by `npm test`, in the gate.
- **Smoke (Node):** the built `out/` and the Pages Functions, served by `wrangler pages dev` on the project's port with a local database. Every page answers as HTML with one `<h1>` and parsable JSON-LD; every local file a page points at answers; `_headers` is applied; project checks in `scripts/smoke/site.json` (`expect`, `noH1`, `api`). In the gate, after the build.
- **Frame check (Playwright, `npm run frame:check`):** every page at every device's size, signed in as `SIGN_IN_AS` and, on a site with a sign-in, signed out as a visitor, in one Chromium, held to the frame every site shares (`e2e/frame.ts`: side margins, the space above the content and under the title, header (its height, and that it stays on screen), footer, title size, body text). The last gate step and the only one in a browser: about a minute, no fresh data, no pictures unless a page fails (`e2e-failures/frame/`). It works on an empty database, as on GitHub, so test data a project's `SERVER` adds must too.
- **E2E (Playwright):** every page and popup in real WebKit/Chromium, signed in as an admin, checked for console errors, failed requests, sideways scrolling, tap targets, broken images, images not the shape their CSS asks for, uneven cards in a grid row, and the frame every site shares (side margins, the space above the content and under the title, header, footer, title size, body text), with a picture of each page that fails. Manual: never in the gate, never run unless the user asks. It uses local data pulled from production (`npm run db:pull`) and a test `session` cookie.
- **UI audit (Playwright, `npm run ui:audit`):** the rendered review `crew:bootstrap` uses: the same frame, contrast, clipped text, overlap, grids, tap targets, focus and axe, annotated screenshots and a comparison of the pages' titles, gaps and grids, written to `e2e-ui/<device>/`. It reports, never fails a build, and is manual like e2e. It is not a second e2e suite: e2e proves the site works, the audit measures how it looks.
- **Bug hunt (Playwright, `crew:bug-hunter`):** exploring, not a suite: throwaway scripts in `e2e-bugs/` that use the site (fill in, save, go Back, lose the connection) on a server with none of the project's real keys (`playwright.bugs.config.ts`). Manual, only when the user asks. A bug it finds gets a lasting test at the lowest layer that can hold it.

Pick the lowest layer that can prove the behaviour. A validation rule is a unit test; an endpoint's status and shape are a smoke check; a dialog's focus trap or a tab's keyboard order is e2e or a manual check. Don't test pure logic through the browser.

## Unit tests

- **Shape:** `tests/` mirrors `src/` (`tests/lib/validate.test.ts`, `tests/app/exchange/format.test.ts`). Import through the project's `@/` alias. Vitest's `describe`/`it`/`expect`; no global setup unless the project has one.
- **A test is a behaviour:** its name says what holds ("defaults to GBP, three months, page 1"), not which function it calls. One behaviour per `it`; several `expect`s that describe the same result are fine.
- **Fixtures:** build small typed fixtures at the top (`const rate = (...) => ...`) instead of a giant JSON blob. A fixture factory with overridable defaults keeps each case readable. Put shared fixtures in `tests/**/fixtures.ts` or `tests/helpers/`.
- **Pure and deterministic:** no `Date.now()` in the assertion unless the function takes the date; inject the clock, the random source or the fetch. No real network, no real timers, no reading `process.env` in the test unless the helper sets it.
- **Fakes:** `fake-fetch.ts`, `fake-storage.ts` and `d1.ts` are the patterns: a fake `fetch` that records the request and returns a typed response, an in-memory storage, a local D1 that applies the migrations. Test the failure path (non-2xx, bad JSON, timeout) as well as the happy one.
- **What to cover:** empty/null input, boundaries (0, 1, max, max+1), `NaN`/infinity, long strings, invalid enum/date, duplicate writes, sorting ties, timezone/DST, currency rounding, error mapping, an access rule (signed out, member, admin), a pagination edge (last page, empty page).
- **Don't:** snapshot markup, assert a private helper, mock the function under test, test a React component's internals, or keep a test that only proves the framework works.

## Smoke tests

- `scripts/smoke/site.mjs` is the shared baseline; don't edit it per project. Project-specific expectations go in `scripts/smoke/site.json`:

```json
{
  "expect": { "/": ["text the page must contain"] },
  "noH1": ["/path without an h1"],
  "api": ["/api/path that answers JSON"]
}
```

- A project with an API and writes has its own `scripts/smoke/<area>.mjs` (playground's `run.mjs`) for the parts `site.mjs` can't know: sign in as an admin, create a row, read it, update it, delete it, and undo every write. The smoke test runs on a local database, never production.
- Check the error paths too: signed out is 401, a member without access is 403, bad input is 400 with `{ error }`, an unknown id is 404. A test that writes must clean up even when an assertion fails (`try/finally`).
- Smoke tests use the project's port and `wrangler pages dev` on `out/`; a build is required first. `next dev` doesn't apply `_headers` or serve `functions/`, so it can't replace smoke.
- A new page or endpoint needs its smoke expectation in the same change. If `CLAUDE.md` says so, add it; `crew:build` checks for new paths.

## E2E and screenshots

- **Locators:** the user's view, not the DOM: `getByRole("button", { name: "Save" })`, `getByLabel("Email")`, `getByText("...")` for visible copy. No `data-testid`, no CSS class, no `nth-child`. The accessible name is the contract; if it changes, the test should change with it. A link and a button with the same text are different roles.
- **Stability:** wait for a state (`expect(locator).toBeVisible()`, `document.fonts.ready`, `openScreen()` in `e2e/inspect.ts` for a page's data; not `networkidle`, which never comes in desktop Chromium on a Windows build), never a fixed `waitForTimeout` to "let it settle". `e2e/checks.ts` already waits for images and fonts. A retry is for a known slow external site, not for a race in the app.
- **Data:** `npm run db:pull` copies production read-only into the local database and R2 before the run, so tests see real shapes. Tests never write to production, never assert an exact live number unless it's a `DATA_SCREEN`, and never commit a screenshot or a downloaded database.
- **Screens:** `e2e/routes.ts` finds pages from `src/app`; `e2e/project.ts` lists `QUERIES`, `TABS`, `DATA_SCREENS`, `FRAME_EXCEPTIONS`, `POPUPS` and `EXPECTED_FAILURES`. A new dynamic route needs an example path in `QUERIES`, or `{}` to skip it. A new popup needs a `POPUPS` entry with its route, trigger text and the way to close it (never confirm a destructive action).
- **The frame:** `e2e/frame.ts` holds every page to crew's numbers, not to the site's other pages. A page that breaks a rule on purpose goes in `FRAME_EXCEPTIONS` with that rule and why; the other rules still apply to it.
- **Pictures:** only what failed is drawn, in `e2e-failures/<device>/`: the page beside one with nothing wrong, at real size, with lines where its edges should be, and a `-plain` copy with nothing drawn on it. Every page's measurements are kept (`<page>.layout.json`), and a box that moves by more than 2px is reported as a layout change. `E2E_PICTURES=all npm run e2e` takes and compares every page's picture too, for a change numbers can't show (a colour, a missing icon). `crew:screenshots` reads all of it.
- **Manual:** don't run e2e, the UI audit, a bug hunt or Playwright unless the user asked for it in that request. A change ships on `npm run check`; e2e and the audit are separate reviews.

## Test data and secrets

- Local database copies (`database/downloads/`), seeds and screenshots are gitignored and never committed; they may contain personal data.
- A unit test fixture is invented data, not a redacted production row. Never copy an email, phone, address or health value into a test.
- Secrets in tests: `E2E_SECRET` signs the test session; `.dev.vars` supplies local keys; a fake external service listens on a local port (playground's 8791). Never print a secret or put a real one in a fixture.
- Time, locale and timezone: assert in the project's locale (`en-GB`) and a fixed timezone where the test depends on it; don't rely on the machine's clock or `TZ`.

## When a test fails

1. Read the assertion and the code path; reproduce with the smallest command (`npx vitest run tests/...`, `npm run smoke`, one Playwright project).
2. Decide which is wrong: the code, the test's assumption, or the data. Don't weaken the assertion to make it green, and don't add a retry to hide a race.
3. A flaky test is a bug: a missing await, a shared mutable fixture, a real network/clock, an order dependency. Fix the cause or delete the test with a reason.
4. After a fix, run the layer you changed and the project's lint/type check; the full gate is `crew:build`.

## Rules for you

- Don't add a test framework, a dependency or a config the project doesn't already use without asking.
- Don't test implementation details, snapshots of markup, or a library's own behaviour.
- Don't use `data-testid`, fixed sleeps, `waitForTimeout` as a synchronisation tool, or a selector by class/index.
- Don't run e2e, Playwright, a build or a production write unless the request says so. Don't commit screenshots or local data.
- Report what you covered, what you couldn't (a real device, a screen reader, an external service), and any test you skipped and why.
