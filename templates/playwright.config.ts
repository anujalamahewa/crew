// End-to-end tests in real browsers (e2e/), against a local server:
// wrangler pages dev on the built out/ folder with local D1 and R2, never
// production. Needs `npm run build` first. Run: npm run e2e, or one device:
// npm run e2e -- --project=mobile (the devices are DEVICES in e2e/project.ts).
// Screenshots go to e2e-screenshots-latest/<device>/; one replaces the kept
// e2e/screenshots/<device>/ copy (gitignored) only when the layout changed
// (see e2e/screenshots.ts). The crew:screenshots agent compares them.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { DEVICES, PORT } from "./e2e/project";

// One SESSION_SECRET for the server (e2e/global-setup.mts) and the test
// workers, which inherit it from here.
process.env.E2E_SECRET ??= `e2e-${randomUUID()}`;

export default defineConfig({
  testDir: "e2e",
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
