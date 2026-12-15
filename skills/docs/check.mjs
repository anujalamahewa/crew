// @ts-check
// Checks a project's docs against its code: the required CLAUDE.md sections,
// the gate and every npm script it names, the dev/test/API ports, the hex
// colours and --app-* tokens in .claude/theme.md, and the files listed under
// "own" in .claude/crew-templates.json. Optional: --crew <dir> compares the
// dev port with crew README's Local ports table.
//
//   node check.mjs [project-dir] [--crew <crew-dir>] [--json]
//
// Read-only. Exit 1 on a problem, 0 when the docs match the code. Notes are
// things that are optional or need a human, not failures.
// Shared baseline from crew's docs skill: run the installed copy, don't edit
// a project's copy if one exists.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";

const args = process.argv.slice(2);
let projectArg;
let crewArg;
for (let i = 0; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === "--crew") {
    crewArg = args[i + 1];
    i += 1;
  } else if (arg.startsWith("--crew=")) {
    crewArg = arg.slice("--crew=".length);
  } else if (!arg.startsWith("--")) {
    projectArg = arg;
  }
}

const root = resolve(projectArg ?? process.cwd());
const problems = [];
const notes = [];
const problem = (message) => problems.push(message);
const note = (message) => notes.push(message);
const at = (...parts) => join(root, ...parts);
const has = (...parts) => existsSync(at(...parts));
const read = (...parts) =>
  readFileSync(at(...parts), "utf8").replace(/^\uFEFF/, "");

/** Every file under dir, relative to the project with forward slashes. */
function filesUnder(dir) {
  if (!existsSync(at(dir))) return [];
  return readdirSync(at(dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(root, join(entry.parentPath ?? entry.path, entry.name)).replace(
        /\\/g,
        "/",
      ),
    );
}

if (!has("package.json")) {
  console.error(`${root} has no package.json; is this a project?`);
  process.exit(2);
}
if (!has("CLAUDE.md"))
  problem("No CLAUDE.md: the project has no instructions for the agents.");
const claude = has("CLAUDE.md") ? read("CLAUDE.md") : "";
const pkg = JSON.parse(read("package.json"));
const scripts = pkg.scripts ?? {};
const name = pkg.name || basename(root);

// --- CLAUDE.md sections ----------------------------------------------------

const sections = [...claude.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]);
const hasSection = (...names) =>
  sections.some((section) =>
    names.some((name) =>
      section.toLowerCase().startsWith(name.toLowerCase()),
    ),
  );

const required = [
  [["Commands", "Setup and commands"], "the commands and local ports"],
  [["Checks"], "the gate, its steps and what is not in it"],
  [["Deployment"], "CI, secrets, migrations and the push policy"],
  [["Git workflow"], "the branch, the push rule and what never ships"],
];
if (has("src/lib/sign-in") || has("functions/api/auth"))
  required.push([["Sign-in"], "who signs in and what is admin-only"]);

for (const [names, why] of required) {
  if (!hasSection(...names))
    problem(
      `CLAUDE.md has no "## ${names[0]}" section (${why}). Add it with the project's real values.`,
    );
}

// --- gate and npm scripts --------------------------------------------------

const gateLine = claude
  .split(/\r?\n/)
  .find((line) => /\bGate\b/i.test(line));
const gateNames = [
  ...(gateLine ?? "").matchAll(/npm run ([\w:-]+)/g),
].map((m) => m[1]);
if (!gateLine) note("CLAUDE.md has no line naming the gate (npm run check).");
else if (!gateNames.length)
  note("CLAUDE.md's gate line doesn't name an npm script.");

const seen = new Set();
/** Follows `npm run x` inside a script, so a renamed step is caught. */
function walk(scriptName, origin) {
  if (seen.has(scriptName)) return;
  seen.add(scriptName);
  const command = scripts[scriptName];
  if (command === undefined) {
    problem(
      `npm run ${scriptName} is referenced by ${origin}, but package.json has no "${scriptName}" script.`,
    );
    return;
  }
  for (const match of command.matchAll(/\bnpm run ([\w:-]+)/g))
    walk(match[1], `the "${scriptName}" script`);
}

const gate = gateNames[0] ?? "check";
if (!scripts[gate])
  problem(
    `CLAUDE.md's gate is npm run ${gate}, but package.json has no "${gate}" script.`,
  );
else walk(gate, gateLine ? "CLAUDE.md's gate line" : "the gate");

for (const match of claude.matchAll(/npm run ([\w:-]+)/g)) {
  if (!scripts[match[1]])
    problem(
      `CLAUDE.md mentions npm run ${match[1]}, but package.json has no "${match[1]}" script.`,
    );
}

// --- ports -----------------------------------------------------------------

const dev = scripts.dev ?? "";
const devPort = Number(dev.match(/(?:-p|--port)\s+(\d+)/)?.[1]) || null;
const testPort = Number(
  has("e2e/project.ts")
    ? read("e2e/project.ts").match(/export const PORT\s*=\s*(\d+)/)?.[1]
    : undefined,
);
if (devPort && testPort && devPort !== testPort)
  problem(
    `Dev port ${devPort} (package.json) and test port ${testPort} (e2e/project.ts) differ; they must be the same port.`,
  );
if (!devPort) note("package.json's dev script doesn't pin a -p/--port.");

const api = scripts["dev:api"] ?? "";
const apiPort = Number(api.match(/(?:-p|--port)\s+(\d+)/)?.[1]) || null;
const nextConfigFile = [
  "next.config.ts",
  "next.config.js",
  "next.config.mjs",
].find((file) => has(file));
const nextConfig = nextConfigFile ? read(nextConfigFile) : "";
const proxyPort =
  Number(nextConfig.match(/localhost:(\d+)\/api/)?.[1]) || null;
if (apiPort && proxyPort && apiPort !== proxyPort)
  problem(
    `dev:api runs on ${apiPort} but next.config proxies /api to ${proxyPort}.`,
  );
if (apiPort && !proxyPort)
  note(
    "dev:api exists but next.config has no localhost /api rewrite; check the dev proxy.",
  );
if (!apiPort && proxyPort)
  problem("next.config proxies /api but package.json has no dev:api script.");

if (crewArg) {
  const crewReadme = join(resolve(crewArg), "README.md");
  if (!existsSync(crewReadme))
    problem(`--crew ${crewArg} has no README.md to read the ports table.`);
  else {
    const readme = readFileSync(crewReadme, "utf8");
    const table =
      readme.split("### Local ports")[1]?.split(/\r?\n### /)[0] ?? "";
    const row = table
      .split(/\r?\n/)
      .find((line) => line.includes(name) || line.includes(basename(root)));
    if (!row)
      problem(
        `crew README's Local ports table has no row for ${name}; add one with port ${devPort ?? "?"}.`,
      );
    else {
      const port = Number(row.match(/^\|\s*(\d+)/)?.[1]) || null;
      if (devPort && port && port !== devPort)
        problem(
          `crew README lists ${name} on port ${port}, but package.json uses ${devPort}.`,
        );
    }
  }
}

// --- theme values ----------------------------------------------------------

const normHex = (hex) =>
  hex.length === 4
    ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex.slice(0, 7).toLowerCase();

if (has(".claude/theme.md")) {
  const theme = read(".claude/theme.md");
  const sourceFiles = filesUnder("src").filter((file) =>
    /\.(scss|css|tsx?|svg)$/i.test(file),
  );
  const source = sourceFiles.map((file) => read(file)).join("\n");
  const sourceLower = source.toLowerCase();
  const sourceHexes = new Set(
    [...source.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => normHex(m[0].toLowerCase())),
  );
  // A value Bootstrap computes from another (the auto-lightened dark link) is
  // documented, not written literally. Skip it when the row says so.
  const computed = /\b(computed|derived|automatically)\b/i;
  const themeHexes = new Set(
    theme
      .split(/\r?\n/)
      .filter((line) => !computed.test(line))
      .flatMap((line) => [...line.matchAll(/#[0-9a-f]{3,8}\b/gi)])
      .map((m) => normHex(m[0].toLowerCase())),
  );
  for (const hex of themeHexes) {
    if (!sourceHexes.has(hex))
      problem(
        `.claude/theme.md lists ${hex}, but no file under src/ contains it. Fix the value or the code; a theme value belongs in globals.scss.`,
      );
  }
  const tokens = new Set(
    [...theme.matchAll(/--app-[a-z0-9-]+/gi)].map((m) => m[0].toLowerCase()),
  );
  for (const token of tokens) {
    if (!sourceLower.includes(`${token}:`))
      problem(
        `.claude/theme.md uses ${token}, but no file under src/ defines it.`,
      );
  }
} else {
  note("No .claude/theme.md; a Bootstrap project should list its values there.");
}

// --- theme components ------------------------------------------------------
// A component the theme tells the next change to reuse must still exist (and
// keep its name). The section is the list under "## Components".

if (has(".claude/theme.md")) {
  const theme = read(".claude/theme.md");
  const section =
    theme.split(/^##\s+Components\s*$/m)[1]?.split(/^##\s+/m)[0] ?? "";
  if (!section) note(".claude/theme.md has no Components section to check.");
  const components = has("src/components") ? filesUnder("src/components") : [];
  const exportsName = (name) => {
    const pattern = new RegExp(
      `export\\s+(?:default\\s+)?(?:function|const|class)\\s+${name}\\b`,
    );
    return components
      .filter((file) => /\.(tsx?|jsx?)$/.test(file))
      .some((file) => pattern.test(read(file)));
  };
  for (const line of section.split(/\r?\n/)) {
    for (const match of line.matchAll(/src\/components\/[A-Za-z0-9._/-]+/g)) {
      const path = match[0].replace(/[.,;:)]+$/, "");
      if (!has(path))
        problem(
          `.claude/theme.md names ${path}, but it doesn't exist. Add the component or fix the path.`,
        );
    }
    // A line with a src/components/ path was checked above; don't repeat it.
    if (!/^\s*-\s/.test(line) || /src\/components\//.test(line)) continue;
    const name = line.match(/<([A-Z]\w+)>/)?.[1];
    if (!name) continue;
    const kebab = name
      .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
      .toLowerCase();
    const exists =
      has(`src/components/${kebab}`) ||
      components.some((file) => basename(file, ".tsx") === kebab) ||
      exportsName(name);
    if (!exists)
      problem(
        `.claude/theme.md lists <${name}>, but no src/components/${kebab}/ or export ${name} exists. Add the component or remove it from the theme.`,
      );
  }
}

// --- crew template list ----------------------------------------------------

if (has(".claude/crew-templates.json")) {
  try {
    const config = JSON.parse(read(".claude/crew-templates.json"));
    const own = Array.isArray(config.own) ? config.own : [];
    for (const file of own) {
      if (!has(file))
        problem(
          `.claude/crew-templates.json lists ${file} under "own", but the file doesn't exist.`,
        );
    }
  } catch {
    problem(".claude/crew-templates.json is not valid JSON.");
  }
}

// --- optional files --------------------------------------------------------

if (!has("public/_headers"))
  note(
    "No public/_headers: security headers and the CSP come from somewhere else; check with crew:security.",
  );
if (has("functions/api") && !has("functions/api/_middleware.ts"))
  note(
    "functions/api has no _middleware.ts: each endpoint checks access itself; see crew:security's deny-by-default starter.",
  );
if (!has(".claude/hooks/check-crew.mjs"))
  note("No .claude/hooks/check-crew.mjs: the plugin and template drift aren't checked at session start.");

// --- report ----------------------------------------------------------------

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ root, name, problems, notes }, null, 2));
} else {
  console.log(`Docs check: ${root}`);
  for (const item of notes) console.log(`note: ${item}`);
  for (const item of problems) console.log(`problem: ${item}`);
  console.log(
    problems.length
      ? `\n${problems.length} problem(s); fix the doc or the code, then run this again.`
      : "\nDocs match the code.",
  );
}
process.exit(problems.length ? 1 : 0);
