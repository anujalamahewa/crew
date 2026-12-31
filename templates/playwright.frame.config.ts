// The frame check's Playwright config: `npm run frame:check`, the last step of
// `npm run check`. The same local server as playwright.config.ts, but only
// e2e/frame.spec.mts: every page's side margins, title gap, bars and body text
// against the ones every site shares, in a fraction of the full run's time.
// Needs a build.
// It downloads nothing: Playwright's own Chromium when it's installed, else the
// computer's Chrome, which GitHub's runners have. No page reaches the internet
// (a map, a bank's logos), so the check never waits on another site or fails
// with it.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chromium, defineConfig } from "@playwright/test";
import { PORT } from "./e2e/project";

// One SESSION_SECRET for the server (e2e/global-setup.mts) and the test
// workers, which inherit it from here.
process.env.E2E_SECRET ??= `frame-${randomUUID()}`;

export default defineConfig({
  testDir: "e2e",
  testMatch: "frame.spec.mts",
  globalSetup: "./e2e/global-setup.mts",
  // One test, which opens a few pages at a time in one browser.
  workers: 1,
  timeout: 600_000,
  forbidOnly: !!process.env.CI,
  reporter: [["dot"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Colombo",
    // The first pages wait on a cold wrangler server (about 20 s each).
    navigationTimeout: 60_000,
    ...(existsSync(chromium.executablePath()) ? {} : { channel: "chrome" }),
    launchOptions: {
      args: [
        // Scrollbars over the page, as on a phone: they take no width.
        "--enable-features=OverlayScrollbar",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      ],
    },
  },
  projects: [{ name: "frame" }],
});
