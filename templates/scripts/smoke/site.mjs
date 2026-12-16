// @ts-check
// Smoke test of the built site: run by `npm run smoke`, the last step of
// `npm run check`, after the build. It serves out/ with `wrangler pages dev`
// (functions, _headers and _redirects included; a local database, never
// production) on the project's PORT (e2e/project.ts), then checks:
// - every page in out/ answers 200 as HTML, with exactly one <h1>, and its
//   JSON-LD blocks parse;
// - every local file a page points at (src, href, srcset) answers;
// - every file in public/ and out/'s top level answers, not as an HTML page;
// - the project's own checks in scripts/smoke/site.json (optional):
//   { "expect": { "/": ["text the page must contain"] },
//     "noH1": ["/path without an h1"], "api": ["/api/path that answers JSON"] }
// Set SMOKE_URL to test a server that's already running instead.
// Shared baseline from crew's templates: don't edit per project.

import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { connect } from "node:net";
import { extname, join } from "node:path";

const root = process.cwd();
const outDir = join(root, "out");

/** @type {{ expect?: Record<string, string[]>, noH1?: string[], api?: string[] }} */
const config = existsSync(join(root, "scripts", "smoke", "site.json"))
  ? JSON.parse(
      readFileSync(join(root, "scripts", "smoke", "site.json"), "utf8"),
    )
  : {};

const port = (() => {
  const project = readFileSync(join(root, "e2e", "project.ts"), "utf8");
  const match = project.match(/export const PORT = (\d+)/);
  if (!match) throw new Error("No `export const PORT = <n>` in e2e/project.ts");
  return Number(match[1]);
})();
const base =
  process.env.SMOKE_URL?.replace(/\/$/, "") ?? `http://127.0.0.1:${port}`;

/** @type {string[]} */
const failures = [];
let passed = 0;
/** @param {boolean} ok @param {string} what */
const check = (ok, what) => {
  if (ok) passed++;
  else failures.push(what);
};

/** Files under dir, as paths relative to it with forward slashes. */
const filesUnder = (/** @type {string} */ dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) =>
          join(e.parentPath, e.name)
            .slice(dir.length + 1)
            .replace(/\\/g, "/"),
        )
    : [];

// ── Server ──────────────────────────────────────────────────────
/** @type {import("node:child_process").ChildProcess | undefined} */
let server;
/** @type {string[]} */
let output = [];

/** Whether something accepts connections on the port, HTTP or not. */
const portTaken = () =>
  new Promise((done) => {
    const socket = connect({ port, host: "127.0.0.1" });
    const end = (/** @type {boolean} */ taken) => {
      socket.destroy();
      done(taken);
    };
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
    socket.setTimeout(2000, () => end(false));
  });

async function startServer() {
  // Otherwise the checks would run against that server, not this build.
  if (await portTaken())
    throw new Error(
      `Something already answers on port ${port} (npm run dev?): stop it, then run the smoke test again.`,
    );
  if (!existsSync(join(outDir, "index.html")))
    throw new Error("No out/ folder: run `npm run build` first.");
  const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
  server = spawn(
    process.execPath,
    [
      wrangler,
      "pages",
      "dev",
      "--port",
      String(port),
      "--ip",
      "127.0.0.1",
      "--binding",
      "SESSION_SECRET=smoke-test-secret",
      "--log-level",
      "warn",
    ],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    },
  );
  /** @param {Buffer} chunk */
  const keep = (chunk) => {
    output.push(...chunk.toString().split(/\r?\n/).filter(Boolean));
    output = output.slice(-30);
  };
  server.stdout?.on("data", keep);
  server.stderr?.on("data", keep);
  for (let i = 0; i < 120; i++) {
    if (server.exitCode !== null)
      throw new Error(
        `wrangler pages dev exited (${server.exitCode}):\n${output.join("\n")}`,
      );
    try {
      // oxlint-disable-next-line no-await-in-loop -- polls until it answers
      if ((await fetch(`${base}/`)).ok) return;
    } catch {
      // not listening yet
    }
    // oxlint-disable-next-line no-await-in-loop -- waits between polls
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${base}/ didn't answer within 60 s:\n${output.join("\n")}`);
}

function stopServer() {
  if (!server || server.exitCode !== null) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } catch {
      // already gone
    }
  } else server.kill("SIGTERM");
}

// ── Checks ──────────────────────────────────────────────────────
/** out/index.html → "/", out/a.html → "/a", out/a/index.html → "/a/". */
const pagePath = (/** @type {string} */ file) =>
  "/" + file.replace(/index\.html$/, "").replace(/\.html$/, "");

const pages = filesUnder(outDir)
  .filter(
    (f) =>
      f.endsWith(".html") &&
      !f.startsWith("_next/") &&
      !/(^|\/)(404|_not-found)(\/index)?\.html$/.test(f),
  )
  .map(pagePath)
  .toSorted();

/** Run fn over items, a few at a time. @template T @param {T[]} items @param {(item: T) => Promise<void>} fn */
async function eachLimited(items, fn, limit = 8) {
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift())
      // oxlint-disable-next-line no-await-in-loop -- one at a time per worker
      await fn(item);
  };
  await Promise.all(Array.from({ length: limit }, worker));
}

/** Local URLs a page points at: src, href and srcset, without fragments. */
function localRefs(/** @type {string} */ html) {
  const refs = new Set();
  for (const [, url] of html.matchAll(/\s(?:src|href)="([^"]+)"/g))
    refs.add(url);
  for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/gi))
    for (const part of set.split(",")) refs.add(part.trim().split(/\s+/)[0]);
  return [...refs]
    .map((u) => u.replace(/&amp;/g, "&").split("#")[0])
    .filter(
      (u) =>
        u.startsWith("/") && !u.startsWith("//") && !u.startsWith("/cdn-cgi/"),
    );
}

const refs = new Set();

async function checkPage(/** @type {string} */ path) {
  const res = await fetch(base + path);
  check(res.status === 200, `${path}: answered ${res.status}, not 200`);
  const type = res.headers.get("content-type") ?? "";
  check(type.includes("text/html"), `${path}: served as "${type}", not HTML`);
  const html = await res.text();
  if (!(config.noH1 ?? []).includes(path)) {
    const h1s = html.match(/<h1[\s>]/g)?.length ?? 0;
    check(h1s === 1, `${path}: ${h1s} <h1> elements, not exactly one`);
  }
  for (const [, json] of html.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )) {
    let ok = true;
    try {
      JSON.parse(json);
    } catch {
      ok = false;
    }
    check(ok, `${path}: a JSON-LD block doesn't parse`);
  }
  for (const text of config.expect?.[path] ?? [])
    check(html.includes(text), `${path}: doesn't contain "${text}"`);
  for (const ref of localRefs(html)) refs.add(ref);
}

async function checkRef(/** @type {string} */ url) {
  const res = await fetch(base + url);
  await res.arrayBuffer();
  check(
    res.status < 400,
    `${url} (linked from a page): answered ${res.status}`,
  );
}

/** A file that isn't a page must not come back as one (a missing file can). */
async function checkFile(/** @type {string} */ file) {
  const url = "/" + file.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(base + url);
  await res.arrayBuffer();
  const type = res.headers.get("content-type") ?? "";
  check(res.status === 200, `${url}: answered ${res.status}, not 200`);
  check(!type.includes("text/html"), `${url}: served as an HTML page`);
}

async function checkApi(/** @type {string} */ path) {
  const res = await fetch(base + path);
  let ok = res.ok;
  try {
    await res.json();
  } catch {
    ok = false;
  }
  check(ok, `${path}: didn't answer JSON with a 2xx (got ${res.status})`);
}

const publicFiles = filesUnder(join(root, "public")).filter(
  (f) => !["_headers", "_redirects", "_routes.json"].includes(f),
);
const topFiles = filesUnder(outDir).filter(
  (f) => !f.includes("/") && extname(f) !== ".html" && !f.startsWith("_"),
);

try {
  if (!process.env.SMOKE_URL) await startServer();
  await eachLimited(pages, checkPage);
  await eachLimited(
    [...refs].filter((r) => !pages.includes(r)),
    checkRef,
  );
  await eachLimited([...new Set([...publicFiles, ...topFiles])], checkFile);
  await eachLimited(config.api ?? [], checkApi);
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
} finally {
  stopServer();
}

console.log(
  `Smoke: ${pages.length} pages, ${refs.size} linked files, ${passed} checks passed, ${failures.length} failed.`,
);
for (const f of failures) console.log(`  ✗ ${f}`);
process.exit(failures.length ? 1 : 0);
