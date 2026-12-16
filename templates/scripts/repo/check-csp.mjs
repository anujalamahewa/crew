// CSP check: run after the build (`npm run csp:check`). It reads the policy in
// public/_headers and compares it with what the built out/ really loads:
// external scripts, styles, images, fonts and frames in every page, plus the
// CSS url(...) references. A policy that parses can still block a resource, and
// a missing origin is the quiet failure this catches before a deploy.
//
// It also checks whether inline scripts/styles (Next's bootstrap script, a
// style attribute) are covered by 'unsafe-inline' or a hash.
//
// A runtime-only origin (an API the client calls, analytics injected by the
// dashboard) can't be seen in the static files: those are listed as notes to
// check, not failures. Exits 1 on a resource the policy blocks.
// Shared baseline from crew's templates: don't edit per project.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");
const out = join(root, "out");
const headersFile = join(root, "public", "_headers");

if (!existsSync(out)) {
  console.error("No out/ folder: run the project's build first.");
  process.exit(1);
}
if (!existsSync(headersFile)) {
  console.log(
    "No public/_headers: there is no CSP here to check. See crew:security (headers and CSP).",
  );
  process.exit(0);
}

const headers = readFileSync(headersFile, "utf8");
const policies = headers
  .split(/\r?\n/)
  .filter((line) => /^\s*content-security-policy\s*:/i.test(line))
  .map((line) =>
    line.replace(/^.*?content-security-policy\s*:\s*/i, "").trim(),
  );
if (!policies.length) {
  console.log(
    "public/_headers has no Content-Security-Policy. See crew:security's checklist; nothing to compare.",
  );
  process.exit(0);
}
if (policies.length > 1)
  console.log(
    `Note: ${policies.length} CSP lines; checking the first (${policies[0]?.slice(0, 60)}...).`,
  );

const policy = policies[0] ?? "";
const directives = new Map();
for (const part of policy.split(";")) {
  const [name, ...sources] = part.trim().split(/\s+/);
  if (name) directives.set(name.toLowerCase(), sources);
}

const sourcesFor = (directive) =>
  directives.get(directive) ?? directives.get("default-src") ?? [];

/** Whether a CSP source list allows this absolute URL. */
const allows = (sources, value) => {
  let url;
  try {
    url = new URL(value.startsWith("//") ? `https:${value}` : value);
  } catch {
    return true; // a relative or odd URL: same-origin, filtered above
  }
  // An http source also allows https.
  const schemeAllows = (scheme) =>
    `${scheme.toLowerCase()}:` === url.protocol ||
    (scheme.toLowerCase() === "http" && url.protocol === "https:");
  const port = url.port || (url.protocol === "http:" ? "80" : "443");
  return sources.some((source) => {
    if (source === "*") return true;
    // A scheme on its own (https:).
    if (/^[a-z][a-z\d+.-]*:$/i.test(source))
      return schemeAllows(source.slice(0, -1));
    // [scheme://]host[:port][/path]; 'self' and the other keywords don't match.
    const match = source.match(
      /^(?:([a-z][a-z\d+.-]*):\/\/)?((?:\*\.)?[a-z\d.-]+)(?::(\d+|\*))?(\/.*)?$/i,
    );
    if (!match) return false;
    const [, scheme, pattern = "", wantedPort, path] = match;
    const host = pattern.toLowerCase();
    if (scheme && !schemeAllows(scheme)) return false;
    // *.example.com is any subdomain, not example.com itself.
    if (
      host.startsWith("*.")
        ? !url.hostname.endsWith(host.slice(1))
        : url.hostname !== host
    )
      return false;
    if (wantedPort ? wantedPort !== "*" && wantedPort !== port : url.port)
      return false;
    // A path ending in / is a folder; any other is that exact file.
    if (!path) return true;
    return path.endsWith("/")
      ? url.pathname.startsWith(path)
      : url.pathname === path;
  });
};

const walk = (dir) => {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
};

/** An absolute http(s) URL, or null for a relative/data one. */
const external = (value) => {
  const raw = value
    .trim()
    .split(/\s+/)[0]
    ?.replace(/^['"]|['"]$/g, "");
  if (!raw) return null;
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    return url.protocol === "http:" || url.protocol === "https:"
      ? { url: url.href, origin: url.origin }
      : null;
  } catch {
    return null;
  }
};

const missing = new Map();
const add = (where, directive, value, why) => {
  const key = `${directive}|${value}`;
  if (!missing.has(key)) missing.set(key, { where, directive, value, why });
};

const files = walk(out);
const pages = files.filter((file) => file.endsWith(".html"));
const css = files.filter((file) => file.endsWith(".css"));

for (const page of pages) {
  const name = `/${relative(out, page).replace(/\\/g, "/")}`;
  const html = readFileSync(page, "utf8");

  for (const match of html.matchAll(
    /<(?:script|link|img|source|iframe|video|audio)\b[^>]*>/gi,
  )) {
    const tag = match[0];
    const after = html.slice((match.index ?? 0) + tag.length);
    const attr = (key) => {
      const found = tag.match(
        new RegExp(`\\s${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"),
      );
      return found ? (found[1] ?? found[2] ?? "") : undefined;
    };
    const tagName = tag.match(/^<(\w+)/i)?.[1]?.toLowerCase() ?? "";
    const rel = (attr("rel") ?? "").toLowerCase();

    if (tagName === "script") {
      const src = attr("src");
      if (src) {
        const found = external(src);
        if (found && !allows(sourcesFor("script-src"), found.url))
          add(name, "script-src", found.origin, "<script src>");
      } else if (
        !/type\s*=\s*["']application\/ld\+json["']/i.test(tag) &&
        !tag.endsWith("/>")
      ) {
        const content = after.split(/<\/script>/i)[0]?.trim() ?? "";
        if (content) {
          const sources = sourcesFor("script-src");
          if (
            !sources.includes("'unsafe-inline'") &&
            !sources.some((s) => s.startsWith("'sha"))
          )
            add(name, "script-src", "inline <script>", "an inline script");
        }
      }
    }

    if (tagName === "link") {
      const href = attr("href");
      const found = href ? external(href) : null;
      if (!found) continue;
      if (/stylesheet/.test(rel) && !allows(sourcesFor("style-src"), found.url))
        add(name, "style-src", found.origin, "<link rel=stylesheet>");
      else if (
        /icon|apple-touch-icon/.test(rel) &&
        !allows(sourcesFor("img-src"), found.url)
      )
        add(name, "img-src", found.origin, "<link rel=icon>");
      else if (
        /preconnect|dns-prefetch/.test(rel) &&
        !allows(sourcesFor("connect-src"), found.url)
      )
        add(name, "connect-src", found.origin, "<link rel=preconnect>");
    }

    if (tagName === "img" || tagName === "source") {
      const audioVideo = /^(?:video|audio)\//i.test(attr("type") ?? "");
      const directive = audioVideo ? "media-src" : "img-src";
      for (const value of [attr("src"), ...(attr("srcset") ?? "").split(",")]) {
        const found = value ? external(value) : null;
        if (found && !allows(sourcesFor(directive), found.url))
          add(name, directive, found.origin, `<${tagName} src>`);
      }
    }

    if (tagName === "video" || tagName === "audio") {
      const found = external(attr("src") ?? "");
      if (found && !allows(sourcesFor("media-src"), found.url))
        add(name, "media-src", found.origin, `<${tagName} src>`);
    }

    if (tagName === "iframe") {
      const found = external(attr("src") ?? "");
      if (found && !allows(sourcesFor("frame-src"), found.url))
        add(name, "frame-src", found.origin, "<iframe src>");
    }

    if (tagName === "video") {
      const found = external(attr("poster") ?? "");
      if (found && !allows(sourcesFor("img-src"), found.url))
        add(name, "img-src", found.origin, "<video poster>");
    }
  }

  for (const style of html.matchAll(
    /\bstyle\s*=\s*"[^"]*url\(\s*['"]?(https?:\/\/[^)'"\s]+)/gi,
  )) {
    const found = external(style[1] ?? "");
    if (found && !allows(sourcesFor("img-src"), found.url))
      add(name, "img-src", found.origin, "a style attribute's url()");
  }
  if (/<style\b/i.test(html)) {
    const sources = sourcesFor("style-src");
    if (
      !sources.includes("'unsafe-inline'") &&
      !sources.some((s) => s.startsWith("'sha"))
    )
      add(name, "style-src", "inline <style>", "a <style> block");
  }
  if (/\son[a-z]+\s*=\s*["']/i.test(html)) {
    const sources = sourcesFor("script-src");
    if (
      !sources.includes("'unsafe-inline'") &&
      !sources.some((s) => s.startsWith("'sha"))
    )
      add(name, "script-src", "inline event handler", "an on*= attribute");
  }
}

for (const file of css) {
  const name = `/${relative(out, file).replace(/\\/g, "/")}`;
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/url\(\s*['"]?(https?:\/\/[^)'"\s]+)/gi)) {
    const found = external(match[1] ?? "");
    if (!found) continue;
    const isFont = /\.(?:woff2?|ttf|otf|eot)(?:\?|$)/i.test(found.url);
    const directive = isFont ? "font-src" : "img-src";
    if (!allows(sourcesFor(directive), found.url))
      add(name, directive, found.origin, "a CSS url()");
  }
}

if (missing.size) {
  console.error(`CSP check found ${missing.size} blocked resource(s):`);
  for (const { where, directive, value, why } of missing.values())
    console.error(
      `  - ${where} loads ${value} (${why}); add it to ${directive} in public/_headers`,
    );
  process.exit(1);
}

const seen = new Set(
  [...directives.entries()]
    .flatMap(([name, sources]) => sources.map((source) => [name, source]))
    .filter(([, source]) => /^https?:\/\//.test(source))
    .map(([name, source]) => `${name} ${source}`),
);
for (const source of seen)
  console.log(
    `note: ${source} is allowed but wasn't seen in the built pages (it may be loaded at runtime; check it).`,
  );
console.log(
  `CSP check passed: ${pages.length} page(s) and ${css.length} stylesheet(s) covered by the policy.`,
);
