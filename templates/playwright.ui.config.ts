// The UI audit's Playwright config: the same local server and devices as
// playwright.config.ts, but it runs only scripts/ui/ and writes
// e2e-ui/<device>/ instead of the e2e screenshots. Run it after a build:
//
//   npm run ui:audit
//   npm run ui:audit -- --project=mobile --project=mobile-dark
//
// Beside the project's own devices it has `mobile-dark`, the phone in dark
// mode, so contrast is measured in both. A site that is only ever dark
// (data-bs-theme="dark" in its layout) has no need of it: every device is.
//
// It is not part of `npm run e2e` or the gate: it needs a build, a browser
// and (for signed-in pages) a local database copy. crew:bootstrap runs it
// before a UI review.
// Shared baseline from crew's templates: project settings are in
// e2e/project.ts.

import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { defineConfig, type Project } from "@playwright/test";
import { PHONE } from "./e2e/devices";
import { DEVICES, PORT } from "./e2e/project";

// The same secret for the server (e2e/global-setup.mts) and the audit's
// signed-in session cookie.
process.env.E2E_SECRET ??= `ui-${randomUUID()}`;

const LAYOUT = "src/app/layout.tsx";
const alwaysDark =
  existsSync(LAYOUT) &&
  readFileSync(LAYOUT, "utf8").includes('data-bs-theme="dark"');
const DARK: Project[] =
  alwaysDark || DEVICES.some((device) => device.name === "mobile-dark")
    ? []
    : [{ name: "mobile-dark", use: { ...PHONE, colorScheme: "dark" } }];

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
    navigationTimeout: 45_000,
  },
  projects: [...DEVICES, ...DARK],
});
