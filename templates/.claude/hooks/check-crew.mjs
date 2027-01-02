// SessionStart hook (.claude/settings.json) for projects that use the crew
// plugin (github.com/anujalamahewa/crew). Never blocks the session.
// 1. Checks that the plugin is installed for this project; if it isn't, it
//    tells the user and Claude how to install it.
// 2. Checks the files copied from crew's templates (e2e/, playwright.config.ts,
//    playwright.frame.config.ts, playwright.bugs.config.ts,
//    playwright.ui.config.ts, scripts/db/, scripts/repo/, scripts/seo/,
//    scripts/preview/, scripts/ui/, src/styles/, src/lib/sign-in/,
//    src/lib/server/http.ts, src/lib/use-json.ts,
//    src/components/sign-in-card/,
//    src/components/popup-panel/, src/components/sheet/,
//    src/components/swipe/,
//    src/components/count-up/, src/components/morph/,
//    src/components/jump-link/, src/components/back-to-top/,
//    src/components/motion/presets.ts, this hook):
//    any that differ from the installed plugin's copy, or are missing from a
//    group the project uses, are listed for the user and Claude. A file the
//    project keeps its own version of on purpose is listed under "own" in
//    .claude/crew-templates.json (e.g. { "own": ["scripts/db/pull.mjs"] }).
// Run with --sync (npm run update:crew does) to copy crew's versions over
// those files; it prints what it copied. The sync always runs the installed
// plugin's version of this script: the project's copy can be older than the
// templates, and wouldn't know which new ones are starters it must not touch.
// Shared baseline from crew's templates: don't edit per project.

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

const PLUGIN = "crew@crew-marketplace";

/**
 * Templates that are starting points, filled in per project: never compared.
 */
const STARTERS = new Set([
  "e2e/project.ts",
  "scripts/db/pull.json",
  "public/_headers",
  "public/_redirects",
  "functions/api/_middleware.ts",
  ".github/workflows/deploy.yml",
  ".github/dependabot.yml",
  ".gitignore",
]);

/**
 * Starter folders: a component copied once, then the project's own. The page
 * header is adapted per project (its motion wrapper, its spacing), so syncing
 * would overwrite a working version. The footer's words are each site's own.
 */
const STARTER_DIRS = [
  "src/components/page-header/",
  "src/components/site-footer/",
];

/** Templates that are starting points, filled in per project: never compared. */
const isStarter = (file) =>
  STARTERS.has(file) || STARTER_DIRS.some((dir) => file.startsWith(dir));

/**
 * Templates that go together: a project that has any file of a group should
 * have all of them (so a template crew adds later is listed as missing).
 */
const GROUPS = [
  [
    "playwright.config.ts",
    "playwright.frame.config.ts",
    "playwright.bugs.config.ts",
    "e2e/",
  ],
  ["playwright.ui.config.ts", "scripts/ui/"],
  ["scripts/db/"],
  ["scripts/repo/"],
  ["src/styles/"],
  ["src/lib/sign-in/"],
  ["src/components/sign-in-card/"],
  ["src/components/popup-panel/"],
  ["src/components/sheet/"],
  ["src/components/back-to-top/"],
];

const norm = (p) => resolve(p).replace(/[\\/]+$/, "");

const same = (a, b) =>
  process.platform === "win32"
    ? norm(a).toLowerCase() === norm(b).toLowerCase()
    : norm(a) === norm(b);

function hookInput() {
  if (process.stdin.isTTY) return {};
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

/** The installed plugin's entry for this project (or for the user), if any. */
function crewInstall(projectDir) {
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  try {
    const file = join(configDir, "plugins", "installed_plugins.json");
    const entries =
      JSON.parse(readFileSync(file, "utf8")).plugins?.[PLUGIN] ?? [];
    return entries.find(
      (e) =>
        (!e.installPath || existsSync(e.installPath)) &&
        (e.scope === "user" ||
          (e.projectPath && same(e.projectPath, projectDir))),
    );
  } catch {
    return undefined;
  }
}

/** Every file under dir, as paths relative to it with forward slashes. */
function filesUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) =>
      relative(dir, join(d.parentPath ?? d.path, d.name)).replace(/\\/g, "/"),
    );
}

/** The group a template belongs to, if any. */
const groupOf = (f) =>
  GROUPS.find((g) =>
    g.some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p)),
  );

/** Templates this project keeps its own version of (.claude/crew-templates.json). */
function ownFiles(projectDir) {
  try {
    const file = join(projectDir, ".claude", "crew-templates.json");
    return new Set(JSON.parse(readFileSync(file, "utf8")).own ?? []);
  } catch {
    return new Set();
  }
}

/** A text file's contents with LF line endings (git may check out CRLF). */
const text = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/**
 * The copied templates that differ from crew's, and the ones missing from a
 * group the project uses.
 */
function drift(projectDir, templatesDir) {
  const own = ownFiles(projectDir);
  const templates = filesUnder(templatesDir).filter(
    (f) => !isStarter(f) && !own.has(f),
  );
  const has = (f) => existsSync(join(projectDir, f));
  const differ = [];
  const missing = [];
  for (const f of templates) {
    if (has(f)) {
      if (text(join(projectDir, f)) !== text(join(templatesDir, f)))
        differ.push(f);
    } else {
      const group = groupOf(f);
      const used =
        (f.startsWith("scripts/preview/") && has("playwright.config.ts")) ||
        ((f.startsWith("scripts/ui/") || f === "playwright.ui.config.ts") &&
          has("playwright.config.ts")) ||
        (group && templates.some((t) => groupOf(t) === group && has(t)));
      if (used) missing.push(f);
    }
  }
  return { differ, missing };
}

const sync = process.argv.includes("--sync");
const projectDir = norm(
  process.env.CLAUDE_PROJECT_DIR ||
    (sync ? process.cwd() : hookInput().cwd || process.cwd()),
);
const install = crewInstall(projectDir);
const installCmd = `/plugin install ${PLUGIN}`;

if (!install) {
  if (sync) {
    console.error(`The crew plugin isn't installed: run ${installCmd}.`);
    process.exit(1);
  }
  process.stdout.write(
    JSON.stringify({
      systemMessage: `The crew plugin isn't installed for this project, so crew's agents and skills are missing. Run: ${installCmd} (then /reload-plugins).`,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: `The crew plugin (${PLUGIN}) is not installed for this project, so the crew agents and skills CLAUDE.md relies on are unavailable. Before running checks, shipping, API, database, UI or security work, tell the user to run \`${installCmd}\` and then \`/reload-plugins\`. Don't recreate those agents locally.`,
      },
    }),
  );
  process.exit(0);
}

const templatesDir = install.installPath
  ? join(install.installPath, "templates")
  : "";
if (!templatesDir || !existsSync(templatesDir)) process.exit(0);

// An older copy of this script has an older STARTERS list, so it would copy a
// starter added since (a deploy workflow, _headers) over the project's own.
const latestHook = join(templatesDir, ".claude", "hooks", "check-crew.mjs");
if (
  sync &&
  existsSync(latestHook) &&
  text(latestHook) !== text(import.meta.filename)
) {
  const { status } = spawnSync(process.execPath, [latestHook, "--sync"], {
    cwd: projectDir,
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
    stdio: "inherit",
  });
  process.exit(status ?? 1);
}

const { differ, missing } = drift(projectDir, templatesDir);

if (sync) {
  for (const f of [...differ, ...missing]) {
    mkdirSync(dirname(join(projectDir, f)), { recursive: true });
    copyFileSync(join(templatesDir, f), join(projectDir, f));
    process.stdout.write(`${missing.includes(f) ? "Added" : "Updated"} ${f}\n`);
  }
  if (!differ.length && !missing.length)
    process.stdout.write("crew's templates: every copy is up to date.\n");
  process.exit(0);
}

if (differ.length || missing.length) {
  const list = [
    ...differ.map((f) => `${f} (differs)`),
    ...missing.map((f) => `${f} (missing)`),
  ].join(", ");
  process.stdout.write(
    JSON.stringify({
      systemMessage: `Files copied from crew's templates are out of step: ${list}. Run \`node .claude/hooks/check-crew.mjs --sync\` to copy crew's versions.`,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: `These files are copies of the crew plugin's templates (${templatesDir}) and should match them exactly: ${list}. Project settings belong in e2e/project.ts, scripts/db/pull.json and the project's own files, never in the copies. If crew's version is newer, copy it with \`node .claude/hooks/check-crew.mjs --sync\` and run the project's checks. If the project's copy holds a change that's newer than the installed plugin (crew was changed but not yet updated here), run \`npm run update:crew\` instead. A change the project needs in one of these files is a change to crew's template (github.com/anujalamahewa/crew), not to the copy. Mention this to the user before other work.`,
      },
    }),
  );
}
