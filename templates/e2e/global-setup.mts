// Starts the local server before the tests; the returned teardown stops it.
// The tests read the local database and photos, which `npm run e2e` has just
// replaced with a fresh copy of production (npm run db:pull).

import { startServer, stopServer } from "./server";

export default async function globalSetup() {
  try {
    await startServer();
  } catch (err) {
    stopServer();
    throw err;
  }
  return stopServer;
}
