// Starts the local server before the tests (SERVER in e2e/project.ts, else
// e2e/server.ts's); the returned teardown stops it. The tests read the local
// database and photos, which `npm run e2e` has just replaced with a fresh
// copy of production (npm run db:pull).
// If something already answers on PORT, a public site (SIGN_IN_AS null) uses
// it and leaves it running; a site with sign-in stops with an error instead,
// as that server doesn't know this run's E2E_SECRET.
// Shared baseline from crew's templates: don't edit per project.

import { PORT, SERVER, SIGN_IN_AS } from "./project";
import { answers, startServer, stopServer } from "./server";

export default async function globalSetup() {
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
    return () => {};
  }
  const server = SERVER ?? { start: startServer, stop: stopServer };
  try {
    await server.start();
  } catch (err) {
    server.stop();
    throw err;
  }
  return () => server.stop();
}
