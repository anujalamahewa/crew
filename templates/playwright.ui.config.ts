// The UI audit's Playwright config: the same local server and devices as
// playwright.config.ts, but it runs only scripts/ui/ and writes
// e2e-ui/<device>/ instead of the e2e screenshots. Run it after a build:
//
//   npm run ui:audit
//   npm run ui:audit -- --project=mobile-dark
//
// It is not part of `npm run e2e` or the gate: it needs a build, a browser
// and (for signed-in pages) a local database copy. crew:bootstrap runs it
// before a UI review.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { DEVICES, PORT } from "./e2e/project";

// The same secret for the server (e2e/global-setup.mts) and the audit's
// signed-in session cookie.
process.env.E2E_SECRET ??= `ui-${randomUUID()}`;

export default defineConfig({
  testDir: "scripts/ui",
  testMatch: "**/*.spec.mts",
  globalSetup: "./e2e/global-setup.mts",
  fullyParallel: false,
  workers: 1,
  timeout: 900_000,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  outputDir: "e2e-ui/.playwright",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Colombo",
  },
  projects: DEVICES,
});
