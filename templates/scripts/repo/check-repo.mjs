// Repo hygiene checks that the linters don't cover. Run: npm run lint:repo
//
// - Empty files (zero bytes or whitespace only) and empty folders.
// - Empty variables in config: wrangler.toml [vars] and, when present,
//   .dev.vars (local secrets; CI has none).
// - CSS Modules: classes defined but never used, and `styles.x` used but not
//   defined (TypeScript can't catch those: CSS Modules are typed as any key).
// - Font sizes: in CSS Modules and inline styles, only the type scale's
//   tokens (var(--font-size-*), from src/app/globals.scss) or inherit.
// - The page's frame: only src/styles/_crew-layout.scss sets .container's width
//   and side margins, and the space above and below a page (.page-space), so
//   every site lines up the same way.
// - Footer: a footer with the credit is centred, one line from 768px up and a
//   line per part on phones, and its credit has no arrow or new tab.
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

// --- UI rules a grep can decide --------------------------------------------
// These are the mechanical half of the bootstrap skill's rules: checks a person
// would otherwise have to remember line by line. Visual judgement (contrast,
// alignment, a frame that doesn't match) belongs to the UI audit.
//
// A line may opt out with `check-repo: allow -- why` in a comment (`//` in
// source, `/* ... */` in JSX or CSS), or the whole file with
// `check-repo: <rule> allowed`. Use it only for a real exception, e.g.
// `bg-white` behind a third-party logo that needs white in both modes.

/** A short, stable name for the rule, used in the allow comment. */
const UI_RULES = {
  bootstrapJs: "bootstrap-js",
  v4: "v4-class",
  theme: "theme-colour",
  hex: "raw-hex",
  motion: "motion-star",
  inline: "literal-style",
  important: "important",
  outline: "outline-none",
  clickable: "clickable-div",
  field: "small-field",
  width: "page-width",
  space: "page-space",
  footer: "footer",
  easing: "raw-easing",
};

const lineAt = (text, index) => text.slice(0, index).split("\n").at(-1) ?? "";

/** The whole line around an index, so a comment after the token counts too. */
const fullLine = (text, index) => {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  return text.slice(start, end === -1 ? text.length : end);
};

/** A line comment or a file comment accepts this rule there. */
function allowed(text, index, rule) {
  const line = fullLine(text, index);
  return (
    /check-repo:\s*allow\b/.test(line) ||
    text.includes(`check-repo: ${rule} allowed`)
  );
}

const inComment = (line) =>
  /^\s*(\/\/|\/\*|\*|\{\s*\/\*)/.test(line) || /^\s*\*/.test(line);

/** The class names (and their offsets) in className/classList expressions. */
function* classNameBodies(text) {
  for (const match of text.matchAll(/className\s*=\s*/g)) {
    const start = (match.index ?? 0) + match[0].length;
    const first = text[start];
    if (first === '"' || first === "'") {
      const end = text.indexOf(first, start + 1);
      if (end !== -1)
        yield { index: match.index ?? 0, body: text.slice(start + 1, end) };
    } else if (first === "`") {
      const end = text.indexOf("`", start + 1);
      if (end !== -1)
        yield { index: match.index ?? 0, body: text.slice(start + 1, end) };
    } else if (first === "{") {
      let depth = 0;
      let quote = null;
      for (let i = start; i < text.length; i += 1) {
        const char = text[i];
        if (quote) {
          if (char === "\\") i += 1;
          else if (char === quote) quote = null;
          continue;
        }
        if (char === '"' || char === "'" || char === "`") quote = char;
        else if (char === "{") depth += 1;
        else if (char === "}") {
          depth -= 1;
          if (depth === 0) {
            yield {
              index: match.index ?? 0,
              body: text.slice(start + 1, i),
            };
            break;
          }
        }
      }
    }
  }
  for (const match of text.matchAll(
    /\bclassList\.(add|remove|toggle)\(([^)]*)\)/g,
  ))
    yield { index: match.index ?? 0, body: match[2] ?? "" };
  for (const match of text.matchAll(/\bclass="([^"]*)"/g))
    yield { index: match.index ?? 0, body: match[1] ?? "" };
}

const V4_EXACT = new Set([
  "float-left",
  "float-right",
  "text-left",
  "text-right",
  "btn-block",
  "form-group",
  "form-row",
  "form-inline",
  "custom-select",
  "custom-control",
  "custom-checkbox",
  "custom-switch",
  "custom-file",
  "custom-range",
  "input-group-append",
  "input-group-prepend",
  "sr-only",
  "no-gutters",
  "thead-light",
  "thead-dark",
  "jumbotron",
  "media-body",
  "card-deck",
  "text-muted",
  "navbar-dark",
  "dropdown-menu-dark",
  "btn-close-white",
  "badge-primary",
  "badge-secondary",
  "badge-success",
  "badge-danger",
  "badge-warning",
  "badge-info",
  "badge-light",
  "badge-dark",
  "badge-pill",
]);
const v4 = (token) =>
  V4_EXACT.has(token) ||
  /^(m[lr]|p[lr])-(auto|[0-5])$/.test(token) ||
  token.startsWith("font-weight-");

const THEME_EXACT = new Set([
  "bg-white",
  "bg-light",
  "bg-dark",
  "bg-black",
  "text-dark",
  "text-light",
  "text-black-50",
  "text-white-50",
  "border-light",
  "border-dark",
  "border-white",
  "table-light",
  "table-dark",
  "btn-light",
  "btn-dark",
  "btn-danger",
  "btn-outline-primary",
  "text-bg-light",
  "text-bg-dark",
]);
const theme = (token) => THEME_EXACT.has(token) || token.startsWith("text-bg-");

/** Whether this site has crew's frame: without it, its theme is its own. */
const frameFile = files.includes("src/styles/_crew-layout.scss");

const reported = new Set();
const uiReport = (key, file, text, index, message) => {
  const location = `${file}:${lineOf(text, index)}`;
  const id = `${location}|${key}|${message}`;
  if (reported.has(id)) return;
  reported.add(id);
  report(`${location}: ${message}`);
};

for (const file of sources) {
  const text = readFileSync(join(root, file), "utf8");

  // Bootstrap's JavaScript (rule 1): it isn't loaded here, so it does nothing.
  for (const match of text.matchAll(
    /\bdata-bs-(?:toggle|dismiss|target|placement|ride|spy)\b|\bbootstrap\.bundle\b|bootstrap\/dist\/js|\bwindow\.bootstrap\b/g,
  )) {
    if (inComment(lineAt(text, match.index ?? 0))) continue;
    if (allowed(text, match.index ?? 0, UI_RULES.bootstrapJs)) continue;
    uiReport(
      UI_RULES.bootstrapJs,
      file,
      text,
      match.index ?? 0,
      `${match[0]} does nothing without Bootstrap's JS; drive it with React state (rule 1)`,
    );
  }

  // Class names: v4, deprecated and fixed-theme ones, exactly as tokens so
  // btn-danger-soft and bg-white/50 aren't caught by a prefix.
  for (const { index, body } of classNameBodies(text)) {
    for (const token of new Set(body.match(/[A-Za-z][\w-]*/g) ?? [])) {
      if (v4(token)) {
        if (allowed(text, index, UI_RULES.v4)) continue;
        uiReport(
          UI_RULES.v4,
          file,
          text,
          index,
          `${token} is a v4/deprecated class; use the 5.3 name (rule 3)`,
        );
      }
      if (theme(token)) {
        if (allowed(text, index, UI_RULES.theme)) continue;
        uiReport(
          UI_RULES.theme,
          file,
          text,
          index,
          `${token} breaks in one mode; use an adaptive class or var(--bs-*) (rule 5)`,
        );
      }
      if (token === "form-control-sm" || token === "form-select-sm") {
        if (allowed(text, index, UI_RULES.field)) continue;
        uiReport(
          UI_RULES.field,
          file,
          text,
          index,
          `${token} makes a field under 16px and zooms the iPhone; drop it (rule 9)`,
        );
      }
      if (token === "col-lg-8" || token === "col-xl-8") {
        if (allowed(text, index, UI_RULES.width)) continue;
        uiReport(
          UI_RULES.width,
          file,
          text,
          index,
          `${token} narrows a page inside .container; use the page's full width (rule 6)`,
        );
      }
    }
    // A page's own space above or below it: .page-space is every site's.
    const space = body.match(/(?<![\w-])p[tby]-(?:\w+-)?[0-5](?![\w-])/)?.[0];
    if (
      frameFile &&
      space &&
      /(?<![\w-])container(?![\w-])/.test(body) &&
      !allowed(text, index, UI_RULES.space)
    )
      uiReport(
        UI_RULES.space,
        file,
        text,
        index,
        `${space} on a .container; page-space gives every page the same space above and below (rule 6)`,
      );
    // A template literal that builds the class (`text-bg-${tone}`) can't be
    // judged token by token, but the adaptive form is still wrong.
    if (/\btext-bg-\$\{/.test(body)) {
      if (allowed(text, index, UI_RULES.theme)) continue;
      uiReport(
        UI_RULES.theme,
        file,
        text,
        index,
        "a dynamic text-bg-* badge breaks in one mode; use bg-*-subtle text-*-emphasis (rule 5)",
      );
    }
  }

  // Motion: strict LazyMotion only knows m.*, not motion.* (rule 11).
  if (file.endsWith(".tsx")) {
    for (const match of text.matchAll(
      /\bmotion\.(?:div|span|button|li|ul|section|aside|header|footer|main|a|p|form|input|img|svg|path)\b/g,
    )) {
      if (inComment(lineAt(text, match.index ?? 0))) continue;
      if (allowed(text, match.index ?? 0, UI_RULES.motion)) continue;
      uiReport(
        UI_RULES.motion,
        file,
        text,
        match.index ?? 0,
        `${match[0]} throws under strict LazyMotion; use m.${match[0].split(".")[1]} (rule 11)`,
      );
    }
  }

  // A literal inline style: rule 4 allows one only for a computed value.
  if (file.endsWith(".tsx")) {
    for (const match of text.matchAll(/style=\{\{([^{}]*)\}\}/g)) {
      const body = match[1] ?? "";
      const computed =
        /(?:var\(|calc\(|`|\$\{|[A-Za-z_$][\w$]*\s*:\s*[A-Za-z_$])/.test(body);
      const literal =
        /:\s*(?:"[^"]*"|'[^']*'|\d+(?:\.\d+)?(?:px|rem|em|%|s|ms|vh|vw)?)/.test(
          body,
        );
      if (!literal || computed) continue;
      if (allowed(text, match.index ?? 0, UI_RULES.inline)) continue;
      uiReport(
        UI_RULES.inline,
        file,
        text,
        match.index ?? 0,
        `a literal inline style (${body.trim()}); use a utility or CSS Module (rule 4)`,
      );
    }
  }

  // A clickable non-button (rule 7): a div/span/row with onClick.
  for (const match of text.matchAll(
    /<(?:div|span|td|tr|li|p|section)\b(?:=>|[^>])*?\bonClick=/g,
  )) {
    if (inComment(lineAt(text, match.index ?? 0))) continue;
    if (allowed(text, match.index ?? 0, UI_RULES.clickable)) continue;
    uiReport(
      UI_RULES.clickable,
      file,
      text,
      match.index ?? 0,
      "a clickable non-button has no keyboard or screen-reader semantics; use <button> or <a> (rule 7)",
    );
  }
}

// Raw hex outside the theme (rules 5 and 9): a project colour belongs in
// globals.scss, a type size in var(--font-size-*). Modules count too: a colour
// in a module is theme drift as much as one in a TSX file. Only src/ is UI:
// scripts and tests aren't themed. `&#8239;` is an HTML entity, not a colour.
for (const file of files.filter((f) => /\.(module\.css|tsx?|jsx?)$/.test(f))) {
  if (
    !file.startsWith("src/") ||
    file.startsWith("src/styles/") ||
    file === "src/app/globals.scss"
  )
    continue;
  const text = readFileSync(join(root, file), "utf8");
  if (text.includes("check-repo: raw hex allowed")) continue;
  for (const match of text.matchAll(/(?<!&)#[0-9a-fA-F]{3,8}\b/g)) {
    const line = lineAt(text, match.index ?? 0);
    if (inComment(line) || allowed(text, match.index ?? 0, UI_RULES.hex))
      continue;
    uiReport(
      UI_RULES.hex,
      file,
      text,
      match.index ?? 0,
      `${match[0]} is a raw colour; use a --bs-* variable or a theme token (rule 5)`,
    );
  }
}

// CSS rules: !important and a removed outline (rules 7 and 8).
for (const file of files.filter((f) => /\.(module\.css|css|scss)$/.test(f))) {
  const text = readFileSync(join(root, file), "utf8");
  for (const match of text.matchAll(/!important\b/g)) {
    const line = lineAt(text, match.index ?? 0);
    if (inComment(line) || allowed(text, match.index ?? 0, UI_RULES.important))
      continue;
    uiReport(
      UI_RULES.important,
      file,
      text,
      match.index ?? 0,
      "!important; raise specificity or set the Bootstrap variable before the import (rule 8)",
    );
  }
  for (const match of text.matchAll(/outline\s*:\s*(?:none|0)(?![\w.])/g)) {
    const line = lineAt(text, match.index ?? 0);
    if (inComment(line) || allowed(text, match.index ?? 0, UI_RULES.outline))
      continue;
    uiReport(
      UI_RULES.outline,
      file,
      text,
      match.index ?? 0,
      "removes the focus ring; keep it and style it (rule 7)",
    );
  }
}

// Motion's curves (rule 11): _crew-rules.scss names them, so every site moves
// alike. A project without that file has its own.
if (files.includes("src/styles/_crew-rules.scss")) {
  for (const file of modules) {
    const text = readFileSync(join(root, file), "utf8");
    for (const match of text.matchAll(
      /\bcubic-bezier\(|\btransition(?:-property)?\s*:\s*all\b/g,
    )) {
      const index = match.index ?? 0;
      if (inComment(lineAt(text, index))) continue;
      if (allowed(text, index, UI_RULES.easing)) continue;
      uiReport(
        UI_RULES.easing,
        file,
        text,
        index,
        match[0].startsWith("cubic")
          ? "a raw curve; use var(--ease-out), var(--ease-in-out) or var(--ease-spring) (rule 11)"
          : "transitions everything, layout included; name the properties (rule 11)",
      );
    }
  }
}

// The page's width and side margins (rule 6): crew's _crew-layout.scss sets them
// for every project. A project without that file has its own theme.
if (frameFile) {
  for (const file of files.filter((f) => /\.(css|scss)$/.test(f))) {
    if (file.startsWith("src/styles/_crew-")) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const match of text.matchAll(
      /\.container\)?\s*\{[^{}]*?(?:max-width|--bs-gutter-x|padding-(?:inline|left|right))[\w-]*\s*:|\$container-max-widths\s*:/g,
    )) {
      const index = match.index ?? 0;
      if (inComment(lineAt(text, index))) continue;
      if (allowed(text, index, UI_RULES.width)) continue;
      uiReport(
        UI_RULES.width,
        file,
        text,
        index,
        "sets the page's width or side margins; crew's _crew-layout.scss does that for every project (rule 6)",
      );
    }
  }
}

// The footer (bootstrap skill, Layout): a footer with the credit is centred on
// every screen, each part a `d-block d-md-inline` span (one line from 768px,
// a line per part on phones), and the credit opens in the same tab without an
// arrow. A footer without the credit (the portfolio's own) is the site's own.
for (const file of sources.filter((f) => f.startsWith("src/"))) {
  const text = readFileSync(join(root, file), "utf8");
  const at = text.search(/id=\{?["'`]site-footer["'`]/);
  if (at === -1 || !text.includes("anujalamahewa.com")) continue;
  const flag = (index, message) => {
    if (allowed(text, index, UI_RULES.footer)) return;
    uiReport(
      UI_RULES.footer,
      file,
      text,
      index,
      `${message} (bootstrap skill, footer)`,
    );
  };
  const start = text.lastIndexOf("<footer", at);
  const tag = text.slice(start, text.indexOf(">", at) + 1);
  if (start === -1 || !/\btext-center\b/.test(tag))
    flag(at, "the footer isn't centred: give <footer> text-center");
  if (!/\bd-md-inline\b/.test(text))
    flag(
      at,
      "the footer's parts don't stack on phones: wrap each in <span className=\"d-block d-md-inline\">",
    );
  for (const match of text.matchAll(/↗|&#8599;|&#x2197;|&nearr;|\\u2197/gi))
    flag(
      match.index ?? 0,
      "an arrow in the footer; the credit is a plain link",
    );
  for (const match of text.matchAll(/<a\b[^>]*anujalamahewa\.com[^>]*>/g))
    if (/\btarget=/.test(match[0]))
      flag(
        match.index ?? 0,
        "the footer's credit opens a new tab; it opens in the same tab",
      );
  for (const match of text.matchAll(/justify-content-(?:\w+-)?between/g))
    flag(match.index ?? 0, "the footer is split left and right; centre it");
  // Its CSS Module: a flex row that pushes the parts to the edges.
  for (const imported of text.matchAll(
    /import\s+\w+\s+from\s+["'](\.{1,2}\/[^"']+\.module\.css)["']/g,
  )) {
    const css = join(dirname(file), imported[1] ?? "").replaceAll("\\", "/");
    if (!files.includes(css)) continue;
    const cssText = readFileSync(join(root, css), "utf8");
    for (const match of cssText.matchAll(
      /justify-content\s*:\s*space-between/g,
    )) {
      if (inComment(lineAt(cssText, match.index ?? 0))) continue;
      if (allowed(cssText, match.index ?? 0, UI_RULES.footer)) continue;
      uiReport(
        UI_RULES.footer,
        css,
        cssText,
        match.index ?? 0,
        "the footer is split left and right; centre it (bootstrap skill, footer)",
      );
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
