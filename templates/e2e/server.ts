// The local server the e2e tests run against: wrangler pages dev on out/,
// with the local D1 and R2, which `npm run e2e` has just replaced with a
// fresh copy of production (npm run db:pull). PORT and BINDINGS are in
// e2e/project.ts.
// Shared baseline from crew's templates: don't edit per project.

import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { blankKeys } from "./keys";
import { BINDINGS, PORT } from "./project";

// The repo root: npm runs the tests there.
const root = process.cwd();
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");

const secret = () => {
  const s = process.env.E2E_SECRET;
  if (!s) throw new Error("E2E_SECRET is set in playwright.config.ts");
  return s;
};

const b64url = (b: Buffer | string) =>
  Buffer.from(b)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/**
 * The `session` cookie's value: base64url({ email, exp }) and its
 * HMAC-SHA256 under SESSION_SECRET, as the projects' sign-in code makes it.
 */
export function sessionToken(email: string) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = b64url(JSON.stringify({ email, exp }));
  const sig = b64url(createHmac("sha256", secret()).update(payload).digest());
  return `${payload}.${sig}`;
}

let server: ChildProcess | undefined;
// wrangler's last output lines, quoted when it fails to start.
let output: string[] = [];

/** Whether anything answers HTTP at url (any status) within 2 s. */
export async function answers(url: string) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

const withOutput = (message: string) =>
  new Error(
    output.length
      ? `${message}. wrangler said:\n${output.join("\n")}`
      : message,
  );

export async function startServer() {
  if (!existsSync(join(root, "out", "index.html")))
    throw new Error("No out/ folder: run `npm run build` first.");
  // These replace .dev.vars' values; of two for one name, the last counts. A
  // bug hunt's server has none of the real keys (playwright.bugs.config.ts).
  const bindings = [
    ...(process.env.E2E_NO_KEYS ? blankKeys(root) : []),
    `SESSION_SECRET=${secret()}`,
    ...BINDINGS,
  ];
  server = spawn(
    process.execPath,
    [
      wrangler,
      "pages",
      "dev",
      "--port",
      String(PORT),
      "--ip",
      "127.0.0.1",
      ...bindings.flatMap((b) => ["--binding", b]),
      "--log-level",
      "warn",
    ],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      // Without CI, Wrangler 4.173 waits for interactive input on a
      // static-only Pages project ("No Functions. Shimming...").
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    },
  );
  // Read both pipes: unread, a full pipe would stall wrangler.
  output = [];
  const keep = (chunk: Buffer) => {
    output.push(...chunk.toString().split(/\r?\n/).filter(Boolean));
    output = output.slice(-30);
  };
  server.stdout?.on("data", keep);
  server.stderr?.on("data", keep);
  const url = `http://127.0.0.1:${PORT}/`;
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null)
      throw withOutput(`wrangler pages dev exited (${server.exitCode})`);
    try {
      // oxlint-disable-next-line no-await-in-loop -- polls until it answers
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    // oxlint-disable-next-line no-await-in-loop -- waits between polls
    await new Promise((r) => setTimeout(r, 500));
  }
  throw withOutput(`The server didn't answer ${url} within 60 s`);
}

export function stopServer() {
  if (!server || server.exitCode !== null) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } catch {
      // already gone
    }
  } else {
    server.kill("SIGTERM");
  }
}
