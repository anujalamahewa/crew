// End-to-end tests in a real browser (e2e/), against a local server:
// wrangler pages dev on the built out/ folder with local D1 and R2, never
// production. Needs `npm run build` first. Run: npm run e2e.
// Screenshots go to e2e-screenshots-latest/<device>/; one replaces the
// committed e2e/screenshots/<device>/ copy only when the layout changed (see
// e2e/screenshots.ts). The crew:screenshots agent compares them.
// Shared baseline from crew's templates/e2e: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { PORT } from "./e2e/project";

// One SESSION_SECRET for the server (e2e/global-setup.mts) and the test
// workers, which inherit it from here.
process.env.E2E_SECRET ??= `e2e-${randomUUID()}`;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.mts",
  fullyParallel: true,
  // The first pages wait on a cold wrangler server.
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    reducedMotion: "reduce",
    timezoneId: "Asia/Colombo",
  },
  // Phones: visitors are on iPhones (Safari, so WebKit). Add tablet or
  // desktop projects here when a project needs them.
  projects: [
    { name: "mobile", use: { ...devices["iPhone 15"] } },
    {
      name: "mobile-dark",
      use: { ...devices["iPhone 15"], colorScheme: "dark" },
    },
  ],
});
