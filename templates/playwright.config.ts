// End-to-end tests in real browsers (e2e/), against a local server:
// wrangler pages dev on the built out/ folder with local D1 and R2, never
// production. Needs `npm run build` first. Run: npm run e2e, or one device:
// npm run e2e -- --project=mobile (the devices are DEVICES in e2e/project.ts).
// Each page's measurements go to e2e-screenshots-latest/<device>/, and what
// failed is drawn in e2e-failures/<device>/ beside a page with nothing wrong
// (e2e/failures.ts). Every page's picture: E2E_PICTURES=all
// (e2e/screenshots.ts). The crew:screenshots agent reads them.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { DEVICES, PORT } from "./e2e/project";

// One SESSION_SECRET for the server (e2e/global-setup.mts) and the test
// workers, which inherit it from here.
process.env.E2E_SECRET ??= `e2e-${randomUUID()}`;
// When this run began, for the workers: which measurements are its own.
process.env.E2E_STARTED ??= String(Date.now());

export default defineConfig({
  testDir: "e2e",
  // The gate's own check (playwright.frame.config.ts): pages.spec.mts does it.
  testIgnore: "frame.spec.mts",
  globalSetup: "./e2e/global-setup.mts",
  fullyParallel: true,
  // The first pages wait on a cold wrangler server (about 20 s each).
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Colombo",
  },
  projects: DEVICES,
});
