// The bug hunt's Playwright config, for crew:bug-hunter: it runs the scripts
// the hunt writes in e2e-bugs/ (gitignored, with its report and pictures), on
// the same local server and devices as playwright.config.ts.
//
//   npx playwright test -c playwright.bugs.config.ts
//   npx playwright test -c playwright.bugs.config.ts B1 --project=mobile
//
// A hunt saves and sends things, so its server gets none of the project's real
// keys (e2e/keys.ts): no email or message leaves the computer. A project with a
// SERVER of its own in e2e/project.ts sets up its own fakes.
// Needs `npm run build` first. Not part of `npm run e2e` or the gate: it runs
// only when the user asks for a bug hunt.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { DEVICES, PORT } from "./e2e/project";

// One SESSION_SECRET for the server (e2e/global-setup.mts) and the scripts,
// which inherit it from here.
process.env.E2E_SECRET ??= `bugs-${randomUUID()}`;
// The server starts with the project's keys blank (e2e/server.ts), and one
// that's already running, which has them, is refused (e2e/global-setup.mts).
process.env.E2E_NO_KEYS = "1";

export default defineConfig({
  testDir: "e2e-bugs",
  // Plain JavaScript: tsc would type-check throwaway .ts files in the gate.
  testMatch: "**/*.spec.mjs",
  globalSetup: "./e2e/global-setup.mts",
  // One at a time: the scripts share one local database.
  workers: 1,
  // The first pages wait on a cold wrangler server (about 20 s each).
  timeout: 120_000,
  reporter: [["list"]],
  outputDir: "e2e-bugs/.playwright",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    timezoneId: "Asia/Colombo",
    actionTimeout: 10_000,
    navigationTimeout: 60_000,
  },
  projects: DEVICES,
});
