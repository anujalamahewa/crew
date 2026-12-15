// Built-output UI check: run after the build, before the smoke test
// (`npm run lint:out`). It reads every page in out/ and flags what only exists
// once React has rendered: Bootstrap's JavaScript attributes (there is no JS
// bundle here to run them), and v4 or deprecated 5.3 class names that silently
// do nothing. The source check (check-repo.mjs) catches the same names in
// className expressions, with an allow comment; this one catches what a
// dynamic class string produced.
//
// It also scans the client chunks for Bootstrap's JS bundle and its
// data-bs-* selectors, which would ship dead code.
//
// Exits 1 on a problem. A class that is a real exception belongs in source
// with an allow comment, not here; the build has no comments left.
// Shared baseline from crew's templates: don't edit per project.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const out = join(root, "out");
if (!existsSync(out)) {
  console.error("No out/ folder: run the project's build first.");
  process.exit(1);
}

const problems = [];

/** The v4/deprecated classes that are wrong in any project. */
const V4 = new Set([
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
const isV4 = (token) =>
  V4.has(token) ||
  /^(m[lr]|p[lr])-(auto|[0-5])$/.test(token) ||
  token.startsWith("font-weight-");

/** Class tokens in a class attribute (quoted either way). */
const classesIn = (html) => {
  const tokens = new Set();
  for (const match of html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
    for (const token of (match[1] ?? match[2] ?? "").split(/\s+/))
      if (token) tokens.add(token);
  return tokens;
};

/** The pages, and the JS chunks (where Bootstrap's bundle would be). */
const walk = (dir) => {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
};
const files = walk(out);
const pages = files.filter((file) => file.endsWith(".html"));
const scripts = files.filter((file) => file.endsWith(".js"));

for (const page of pages) {
  const name = relative(out, page).replace(/\\/g, "/");
  const html = readFileSync(page, "utf8");
  for (const match of html.matchAll(
    /\bdata-bs-(?:toggle|dismiss|target|placement|ride|spy)\b/g,
  ))
    problems.push(
      `${name}: ${match[0]} does nothing without Bootstrap's JS; use React state (bootstrap rule 1)`,
    );
  for (const token of classesIn(html)) {
    if (isV4(token))
      problems.push(
        `${name}: ${token} is a v4/deprecated class; use the 5.3 name (bootstrap rule 3)`,
      );
    if (token === "form-control-sm" || token === "form-select-sm")
      problems.push(
        `${name}: ${token} makes a form field under 16px (bootstrap rule 9)`,
      );
  }
}

for (const file of scripts) {
  const text = readFileSync(file, "utf8");
  if (
    text.includes("bootstrap.bundle") ||
    /data-bs-(?:toggle|dismiss)/.test(text)
  )
    problems.push(
      `${relative(out, file).replace(/\\/g, "/")}: Bootstrap's JS shipped in a client chunk; remove it (bootstrap rule 1)`,
    );
}

if (problems.length) {
  console.error(`Built UI check found ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  `Built UI check passed: ${pages.length} page(s), ${scripts.length} chunk(s).`,
);
