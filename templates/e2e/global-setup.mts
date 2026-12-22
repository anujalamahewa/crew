// Starts the local server before the tests (SERVER in e2e/project.ts, else
// e2e/server.ts's); the returned teardown stops it. The tests read the local
// database and photos, which `npm run e2e` has just replaced with a fresh
// copy of production (npm run db:pull).
// If something already answers on PORT, a public site (SIGN_IN_AS null) uses
// it and leaves it running; a site with sign-in stops with an error instead,
// as that server doesn't know this run's E2E_SECRET.
// After the run (passed or failed), each device's screenshots are merged into
// one image, e2e-screenshots-latest/<device>.png (e2e/flow.ts). The UI audit
// shares this setup but takes no such screenshots, so it gets none.
// Shared baseline from crew's templates: don't edit per project.

import type { FullConfig } from "@playwright/test";
import { buildFlowStrips } from "./flow";
import { PORT, SERVER, SIGN_IN_AS } from "./project";
import { answers, startServer, stopServer } from "./server";

/** Merges the run's screenshots; a failure is reported, not thrown. */
async function flowStrips(config: FullConfig, since: number) {
  try {
    await buildFlowStrips(config, since);
  } catch (err) {
    console.warn(`Couldn't merge the screenshots into flow images: ${err}`);
  }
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
    console.warn(
      `Using the server already running on ${url}, left running afterwards. ` +
        "If it's npm run dev, the tests check the dev build, not out/.",
    );
    return () => flowStrips(config, started);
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
    await flowStrips(config, started);
  };
}
