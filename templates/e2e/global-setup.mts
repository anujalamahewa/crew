// Starts the local server before the tests (SERVER in e2e/project.ts, else
// e2e/server.ts's); the returned teardown stops it. The tests read the local
// database and photos, which `npm run e2e` has just replaced with a fresh
// copy of production (npm run db:pull).
// Shared baseline from crew's templates: don't edit per project.

import { SERVER } from "./project";
import { startServer, stopServer } from "./server";

export default async function globalSetup() {
  const server = SERVER ?? { start: startServer, stop: stopServer };
  try {
    await server.start();
  } catch (err) {
    server.stop();
    throw err;
  }
  return () => server.stop();
}
