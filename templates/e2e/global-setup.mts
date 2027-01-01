// Starts the local server before the tests (SERVER in e2e/project.ts, else
// e2e/server.ts's); the returned teardown stops it. The tests read the local
// database and photos, which `npm run e2e` has just replaced with a fresh
// copy of production (npm run db:pull).
// If something already answers on PORT, a public site (SIGN_IN_AS null) uses
// it and leaves it running; a site with sign-in stops with an error instead,
// as that server doesn't know this run's E2E_SECRET. So does a bug hunt on any
// site: that server has the project's real keys (e2e/keys.ts).
// After the run (passed or failed), the pages' spacing is compared with each
// other's: a title at another height, or cards another gap apart, is printed and
// listed in e2e-screenshots-latest/spacing.json, and the pages with no gap under
// a title to measure are printed with why (e2e/spacing.ts). The pictures
// of what failed are listed (e2e/failures.ts), and with E2E_PICTURES=all each
// device's screenshots are merged into one image,
// e2e-screenshots-latest/<device>.png (e2e/flow.ts). The UI audit shares this
// setup but measures for itself, so it gets none of these here.
// Shared baseline from crew's templates: don't edit per project.

import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { FullConfig } from "@playwright/test";
import { buildFlowStrips } from "./flow";
import type { Layout } from "./layout";
import { FRAME_EXCEPTIONS, PORT, SERVER, SIGN_IN_AS } from "./project";
import { SCREENS } from "./routes";
import { answers, startServer, stopServer } from "./server";
import {
  compareSpacing,
  excused,
  type SpacedScreen,
  unmeasuredGaps,
} from "./spacing";

/** Merges the run's screenshots; a failure is reported, not thrown. */
async function flowStrips(config: FullConfig, since: number) {
  try {
    await buildFlowStrips(config, since);
  } catch (err) {
    console.warn(`Couldn't merge the screenshots into flow images: ${err}`);
  }
}

/**
 * Compares the spacing of the pages this run took, on each device, from the
 * layouts beside their screenshots. A failure is reported, not thrown.
 */
function pageSpacing(config: FullConfig, since: number) {
  try {
    const root = config.configFile ? dirname(config.configFile) : process.cwd();
    const latest = join(root, "e2e-screenshots-latest");
    const report: Record<string, string[]> = {};
    /** What had no title gap to measure, and on which devices. */
    const unmeasured = new Map<string, string[]>();
    for (const { name: device } of config.projects) {
      const screens = SCREENS.flatMap(({ name, route }): SpacedScreen[] => {
        // Its title or gaps differ on purpose.
        if (excused(route, FRAME_EXCEPTIONS).has("spacing")) return [];
        const file = join(latest, device, `${name}.layout.json`);
        // A second's slack for file systems that round modification times.
        if (!existsSync(file) || statSync(file).mtimeMs < since - 1000)
          return [];
        const { spacing } = JSON.parse(readFileSync(file, "utf8")) as Layout;
        return [{ screen: name, route, spacing: spacing ?? null }];
      });
      if (screens.length) report[device] = compareSpacing(screens);
      for (const gap of unmeasuredGaps(screens))
        unmeasured.set(gap, [...(unmeasured.get(gap) ?? []), device]);
    }
    if (!Object.keys(report).length) return;
    writeFileSync(
      join(latest, "spacing.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    );
    const found = Object.entries(report).flatMap(([device, notes]) =>
      notes.map((note) => `  ${device}: ${note}`),
    );
    if (found.length)
      console.warn(
        `Pages not spaced like the others (${found.length}):\n${found.join("\n")}`,
      );
    else
      process.stdout.write(
        "Spacing: the titles and cards line up on every page\n",
      );
    if (unmeasured.size)
      process.stdout.write(
        `No gap under the title to measure:\n${[...unmeasured]
          .map(([gap, devices]) => `  ${devices.join(", ")}: ${gap}\n`)
          .join("")}`,
      );
  } catch (err) {
    console.warn(`Couldn't compare the pages' spacing: ${err}`);
  }
}

/** Says where the pictures of what failed are. */
function failurePictures(config: FullConfig, since: number) {
  const root = config.configFile ? dirname(config.configFile) : process.cwd();
  const found = config.projects.flatMap(({ name: device }) => {
    const folder = join(root, "e2e-failures", device);
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((file) => file.endsWith(".png") && !file.endsWith("-plain.png"))
      .filter((file) => statSync(join(folder, file)).mtimeMs >= since - 1000)
      .map((file) => `  e2e-failures/${device}/${file}`);
  });
  if (found.length)
    console.warn(`What failed, drawn (${found.length}):\n${found.join("\n")}`);
}

/** What follows every run, passed or failed. */
async function afterRun(config: FullConfig, since: number) {
  pageSpacing(config, since);
  failurePictures(config, since);
  await flowStrips(config, since);
}

export default async function globalSetup(config: FullConfig) {
  const started = Date.now();
  const url = `http://127.0.0.1:${PORT}/`;
  if (await answers(url)) {
    if (SIGN_IN_AS)
      throw new Error(
        `Something is already serving ${url} (npm run dev, or an earlier ` +
          "test server?). Stop it: the tests sign in with a secret only the " +
          "server they start knows.",
      );
    if (process.env.E2E_NO_KEYS)
      throw new Error(
        `Something is already serving ${url} (npm run dev?). Stop it: a bug ` +
          "hunt runs only on the server it starts, which has none of the " +
          "project's real keys.",
      );
    console.warn(
      `Using the server already running on ${url}, left running afterwards. ` +
        "If it's npm run dev, the tests check the dev build, not out/.",
    );
    return () => afterRun(config, started);
  }
  const server = SERVER ?? { start: startServer, stop: stopServer };
  try {
    await server.start();
  } catch (err) {
    server.stop();
    throw err;
  }
  return async () => {
    server.stop();
    await afterRun(config, started);
  };
}
