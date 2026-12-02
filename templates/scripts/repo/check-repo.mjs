// Repo hygiene checks that the linters don't cover. Run: npm run lint:repo
//
// - Empty files (zero bytes or whitespace only) and empty folders.
// - Empty variables in config: wrangler.toml [vars] and, when present,
//   .dev.vars (local secrets; CI has none).
// - CSS Modules: classes defined but never used, and `styles.x` used but not
//   defined (TypeScript can't catch those: CSS Modules are typed as any key).
// - Font sizes: in CSS Modules and inline styles, only the type scale's
//   tokens (var(--font-size-*), from src/app/globals.scss) or inherit.
//
// Exits 1 if anything is found. Files and folders that git ignores are skipped.
// Shared baseline from crew's templates: don't edit per project.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const problems = [];
const report = (msg) => problems.push(msg);

const git = (...args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(Boolean);

// Tracked files plus new files that aren't ignored.
const files = git("ls-files", "--cached", "--others", "--exclude-standard")
  .filter((f) => existsSync(join(root, f)))
  .map((f) => f.replace(/\\/g, "/"));

// Empty files. Binary files are never whitespace-only, so reading is safe.
for (const f of files) {
  const buf = readFileSync(join(root, f));
  if (buf.length === 0 || buf.toString("utf8").trim() === "") {
    report(`Empty file: ${f}`);
  }
}

// Empty folders (git doesn't track folders, so walk the disk).
const ignoredDirs = new Set(
  git(
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "--directory",
  ).map((d) => d.replace(/\\/g, "/").replace(/\/$/, "")),
);
function walk(dir) {
  const rel = relative(root, dir).replace(/\\/g, "/");
  if (rel === ".git" || ignoredDirs.has(rel)) return;
  const entries = readdirSync(dir);
  if (entries.length === 0) report(`Empty folder: ${rel}`);
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p);
  }
}
walk(root);

// Empty config variables.
function checkVars(file, text, section) {
  let inSection = section === null;
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const header = line.match(/^\s*\[([^\]]+)\]/);
    if (header) {
      inSection = section === null || header[1].trim() === section;
      continue;
    }
    const kv = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*?)\s*$/);
    if (!inSection || !kv) continue;
    const value = kv[2].replace(/\s+#.*$/, "");
    if (value === "" || value === '""' || value === "''") {
      report(`Empty variable ${kv[1]} in ${file}:${i + 1}`);
    }
  }
}
if (existsSync(join(root, "wrangler.toml"))) {
  checkVars(
    "wrangler.toml",
    readFileSync(join(root, "wrangler.toml"), "utf8"),
    "vars",
  );
}
if (existsSync(join(root, ".dev.vars"))) {
  checkVars(".dev.vars", readFileSync(join(root, ".dev.vars"), "utf8"), null);
}

// CSS Modules: defined vs used classes, also through a re-export used in
// other files (`export { styles as timelineStyles }`).
/** The names a file re-exports its CSS Module import `name` under. */
const reExports = (code, name) =>
  [
    ...code.matchAll(
      new RegExp(`export\\s*\\{[^}]*\\b${name}\\s+as\\s+(\\w+)`, "g"),
    ),
    ...code.matchAll(
      new RegExp(`export\\s+const\\s+(\\w+)\\s*=\\s*${name}\\s*;`, "g"),
    ),
  ].map((m) => m[1]);
/** The local names a file imports `exported` under (`{ x }`, `{ x as y }`). */
const importedAs = (code, exported) =>
  [
    ...code.matchAll(
      new RegExp(
        `import\\s*\\{[^}]*\\b${exported}\\b(?:\\s+as\\s+(\\w+))?`,
        "g",
      ),
    ),
  ].map((m) => m[1] ?? exported);
const sources = files.filter((f) => /\.(tsx?|jsx?)$/.test(f));
const modules = files.filter((f) => f.endsWith(".module.css"));
for (const css of modules) {
  const text = readFileSync(join(root, css), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "") // comments
    .replace(/:global\([^)]*\)/g, "") // classes that aren't the module's
    .replace(/\{[^{}]*\}/g, "{}"); // declarations (values like 1.5rem)
  const defined = new Set(
    [...text.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]),
  );

  const used = new Set();
  let importers = 0;
  for (const src of sources) {
    const code = readFileSync(join(root, src), "utf8");
    for (const imp of code.matchAll(
      /import\s+(\w+)\s+from\s+["']((?:\.{1,2}|@)\/[^"']+\.module\.css)["']/g,
    )) {
      const [, name = "", path = ""] = imp;
      // "@/" is src/ (tsconfig paths); anything else is relative.
      const target = (
        path.startsWith("@/")
          ? join("src", path.slice(2))
          : join(dirname(src), path)
      ).replace(/\\/g, "/");
      if (target !== css) continue;
      importers++;
      // Its uses here, and through a re-export in every file.
      /** @type {[string, string, string][]} */
      const uses = [[src, code, name]];
      for (const exported of reExports(code, name)) {
        for (const other of sources) {
          const otherCode = readFileSync(join(root, other), "utf8");
          for (const local of importedAs(otherCode, exported))
            uses.push([other, otherCode, local]);
        }
      }
      for (const [file, body, alias] of uses) {
        const dot = new RegExp(`\\b${alias}\\.([A-Za-z_][\\w]*)`, "g");
        const bracket = new RegExp(`\\b${alias}\\[["']([^"']+)["']\\]`, "g");
        for (const u of [...body.matchAll(dot), ...body.matchAll(bracket)]) {
          used.add(u[1]);
          if (!defined.has(u[1])) {
            report(`${file}: ${alias}.${u[1]} isn't defined in ${css}`);
          }
        }
      }
    }
  }
  if (importers === 0) report(`CSS Module not imported anywhere: ${css}`);
  for (const cls of defined) {
    if (importers > 0 && !used.has(cls)) {
      report(`Unused class .${cls} in ${css}`);
    }
  }
}

// Font sizes: the scale lives in globals.scss; pages use its tokens. A file
// that must use raw sizes (an image rendered at build time, where there are
// no CSS variables) says so in a comment: "check-repo: raw font sizes allowed".
const SIZE_OK = /^(var\(--font-size-[\w-]+\)|inherit)$/;
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
for (const file of files.filter((f) => /\.(module\.css|tsx|jsx)$/.test(f))) {
  const text = readFileSync(join(root, file), "utf8");
  if (text.includes("check-repo: raw font sizes allowed")) continue;
  const pattern = file.endsWith(".css")
    ? /font-size\s*:\s*([^;}]+)/g
    : /fontSize\s*:\s*["'`]?([^"'`,}\n]+)/g;
  for (const m of text.matchAll(pattern)) {
    const size = (m[1] ?? "").trim();
    if (!SIZE_OK.test(size)) {
      report(
        `${file}:${lineOf(text, m.index)}: font-size ${size}; use var(--font-size-*) (see .claude/theme.md)`,
      );
    }
  }
}

// Form fields stay at least 16px: iPhones zoom the page into any smaller field
// when it's focused. Flags a module class that sets 12/14px and is used on a
// form-control / form-select, or a rule aimed at input/select/textarea.
const SMALL = /font-size\s*:\s*var\(--font-size-(caption|small)\)/;
for (const css of modules) {
  const text = readFileSync(join(root, css), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const smallClasses = new Set();
  for (const [, selector = "", body = ""] of text.matchAll(
    /([^{}]+)\{([^{}]*)\}/g,
  )) {
    if (!SMALL.test(body)) continue;
    if (/\b(input|select|textarea)\b/.test(selector)) {
      report(`${css}: "${selector.trim()}" makes a form field under 16px`);
    }
    for (const m of selector.matchAll(/\.([_a-zA-Z][\w-]*)/g)) {
      smallClasses.add(m[1]);
    }
  }
  if (smallClasses.size === 0) continue;
  for (const src of sources) {
    const code = readFileSync(join(root, src), "utf8");
    for (const m of code.matchAll(/className=\{?[`"]([^`"]*)[`"]/g)) {
      const classes = m[1] ?? "";
      if (!/\bform-(control|select)\b/.test(classes)) continue;
      for (const cls of smallClasses) {
        if (new RegExp(`\\.${cls}\\b`).test(classes)) {
          report(
            `${src}:${lineOf(code, m.index)}: .${cls} makes a form field under 16px`,
          );
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`Repo check found ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `Repo check passed: ${files.length} files, ${modules.length} CSS Modules.`,
);
