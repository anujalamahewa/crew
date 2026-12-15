// @ts-check
// One page, one screenshot, for a quick look before the full e2e run.
// It opens a local URL (the dev server or `wrangler pages dev` must already be
// running) and writes preview/<page>-<device>-<light|dark>.png, printing any
// console errors and failed requests (CSP blocks show up there).
//
//   node scripts/preview/shot.mjs /offers
//   node scripts/preview/shot.mjs /offers --device=desktop --dark --full
//   node scripts/preview/shot.mjs https://example.com --browser=webkit
//
// Options: --device=phone|phone-landscape|tablet|desktop (default phone),
// --dark, --full, --browser=chromium|webkit, --width=<px>, --height=<px>,
// --wait=<ms>, --strict (exit 1 on a console error or failed request).
// Shared baseline from crew's templates: don't edit per project.

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit } from "@playwright/test";

const root = process.cwd();
const outDir = join(root, "preview");

const options = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith("--"))
    .map((arg) => {
      const [key, value] = arg.slice(2).split("=");
      return [key, value ?? true];
    }),
);
const target = process.argv.slice(2).find((arg) => !arg.startsWith("--"));

if (!target) {
  console.error(
    "Usage: node scripts/preview/shot.mjs <path-or-url> [--device=phone] [--dark] [--full]",
  );
  process.exit(1);
}

/** The project's port: e2e/project.ts, else the dev script, else 3000. */
function port() {
  const project = join(root, "e2e", "project.ts");
  if (existsSync(project)) {
    const match = readFileSync(project, "utf8").match(
      /export const PORT = (\d+)/,
    );
    if (match) return Number(match[1]);
  }
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    const dev = pkg.scripts?.dev ?? "";
    const match = dev.match(/(?:--port|-p)\s+(\d+)/);
    if (match) return Number(match[1]);
  } catch {
    // no package.json
  }
  return 3000;
}

const devices = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true },
  "phone-landscape": {
    width: 844,
    height: 390,
    deviceScaleFactor: 2,
    isMobile: true,
  },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 2, isMobile: true },
  desktop: { width: 1360, height: 900, deviceScaleFactor: 1, isMobile: false },
};

const deviceName = String(options.device ?? "phone");
const device = devices[deviceName];
if (!device) {
  console.error(
    `Unknown --device=${deviceName}. Use ${Object.keys(devices).join(", ")}.`,
  );
  process.exit(1);
}

const url = /^https?:\/\//.test(target)
  ? target
  : `http://127.0.0.1:${port()}${target.startsWith("/") ? "" : "/"}${target}`;

const pageName =
  new URL(url).pathname.replace(/^\/|\/$/g, "").replace(/\//g, "-") || "home";
const scheme = options.dark ? "dark" : "light";
const browserName = String(options.browser ?? "chromium");
const browserType = browserName === "webkit" ? webkit : chromium;
const wait = Number(options.wait ?? 800);

mkdirSync(outDir, { recursive: true });

const browser = await browserType.launch();
const context = await browser.newContext({
  viewport: {
    width: Number(options.width ?? device.width),
    height: Number(options.height ?? device.height),
  },
  deviceScaleFactor: Number(options.width ?? options.height)
    ? 1
    : device.deviceScaleFactor,
  isMobile: device.isMobile,
  hasTouch: device.isMobile,
  colorScheme: scheme,
  reducedMotion: "reduce",
  locale: "en-GB",
});

const problems = [];
const page = await context.newPage();
page.on("console", (message) => {
  if (message.type() === "error") problems.push(`console: ${message.text()}`);
});
page.on("pageerror", (error) => problems.push(`page: ${error.message}`));
page.on("requestfailed", (request) =>
  problems.push(
    `request failed: ${request.url()} (${request.failure()?.errorText})`,
  ),
);

try {
  const response = await page.goto(url, { waitUntil: "load", timeout: 45_000 });
  // Screenshots are of the page as it settles, not its first paint: let the
  // fonts, data and entrance animations finish (reduced motion keeps them out).
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  if (wait) await page.waitForTimeout(wait);

  const file = join(outDir, `${pageName}-${deviceName}-${scheme}.png`);
  await page.screenshot({ path: file, fullPage: Boolean(options.full) });
  console.log(`${url} -> ${file}`);

  if (response && !response.ok()) {
    console.log(`HTTP ${response.status()} ${response.statusText()}`);
  }
  if (problems.length) {
    console.log(`\n${problems.length} browser problem(s):`);
    for (const problem of problems) console.log(`  ${problem}`);
    if (options.strict) process.exitCode = 1;
  }
} catch (error) {
  console.error(
    `Couldn't open ${url}: ${error instanceof Error ? error.message : error}`,
  );
  console.error(
    "Is the server running? Start `npm run dev`, or build and run `npm run smoke`.",
  );
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
