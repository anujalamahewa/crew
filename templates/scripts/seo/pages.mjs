#!/usr/bin/env node
// crew SEO check: reads a static export (out/) the way a crawler sees it and
// reports each page's title, description, canonical, robots, h1s, Open Graph,
// JSON-LD and images, then checks the sitemap and robots.txt against them, and
// that neither robots.txt nor _headers hides a page's real (canonical)
// address, and that each share image exists.
//
//   node pages.mjs [out-dir] [--json]
//
// Optional: for a site that depends on being found in search. Run it as
// `npm run seo:check` after the build (it needs out/). No
// dependencies. It reads HTML that Next.js generated, so simple patterns are
// enough; it isn't a general HTML parser. Exit code 1 when a page has a
// blocking problem (listed under "Problems").
// Shared baseline from crew's templates: don't edit per project.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const outDir = args.find((a) => !a.startsWith("--")) ?? "out";

if (!existsSync(outDir)) {
  console.error(`No ${outDir}/ folder. Run the project's build first.`);
  process.exit(2);
}

// Pages Next.js writes that aren't real pages
const SKIP = new Set(["404.html", "_not-found.html", "500.html"]);

function htmlFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "_next") continue;
      files.push(...htmlFiles(full));
    } else if (name.endsWith(".html") && !SKIP.has(name)) {
      files.push(full);
    }
  }
  return files;
}

// out/index.html -> /, out/connect.html -> /connect, out/a/index.html -> /a
function pathOf(file) {
  let p = "/" + relative(outDir, file).split(sep).join("/");
  p = p.replace(/\.html$/, "").replace(/\/index$/, "");
  return p === "" ? "/" : p;
}

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? decode(m[1] ?? m[2]) : undefined;
}

function meta(html, key) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (attr(tag, "name") === key || attr(tag, "property") === key)
      return attr(tag, "content");
  }
  return undefined;
}

/** Whether a robots value hides a page (max-image-preview:none doesn't). */
const hidesPage = (value) =>
  /\b(noindex|none)\b/i.test(
    value.replace(/max-image-preview\s*:\s*\w+/gi, ""),
  );

/** Every robots rule on the page: search engines obey the strictest one. */
function robotsMeta(html) {
  return (html.match(/<meta\b[^>]*>/gi) ?? [])
    .filter((tag) => /^(robots|googlebot)$/i.test(attr(tag, "name") ?? ""))
    .map((tag) => attr(tag, "content") ?? "")
    .join(", ");
}

function link(html, rel) {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (attr(tag, "rel") === rel) return attr(tag, "href");
  }
  return undefined;
}

const text = (s) =>
  decode(s.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

function jsonLdTypes(html) {
  const types = [];
  const errors = [];
  const blocks =
    html.match(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi,
    ) ?? [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    if (node["@type"]) types.push([].concat(node["@type"]).join("/"));
    if (node["@graph"]) walk(node["@graph"]);
  };
  for (const block of blocks) {
    const body = block.replace(/^<script[^>]*>|<\/script>$/gi, "");
    try {
      walk(JSON.parse(body));
    } catch (e) {
      errors.push(e.message);
    }
  }
  return { count: blocks.length, types, errors };
}

function images(html) {
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = [];
  const noSize = [];
  for (const tag of imgs) {
    const src = attr(tag, "src") ?? "(no src)";
    if (attr(tag, "alt") === undefined) noAlt.push(src);
    const sized =
      (attr(tag, "width") && attr(tag, "height")) ||
      /aspect-ratio/i.test(attr(tag, "style") ?? "") ||
      attr(tag, "data-nimg") === "fill";
    if (!sized) noSize.push(src);
  }
  return { total: imgs.length, noAlt, noSize };
}

const pages = htmlFiles(outDir)
  .map((file) => {
    const html = readFileSync(file, "utf8");
    const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const h1s = (html.match(/<h1\b[\s\S]*?<\/h1>/gi) ?? []).map(text);
    const robots = robotsMeta(html);
    return {
      path: pathOf(file),
      lang: attr(html.match(/<html\b[^>]*>/i)?.[0] ?? "", "lang"),
      title: titleTag ? text(titleTag[1]) : undefined,
      description: meta(html, "description"),
      canonical: link(html, "canonical"),
      robots,
      noindex: hidesPage(robots),
      h1s,
      og: {
        title: meta(html, "og:title"),
        description: meta(html, "og:description"),
        url: meta(html, "og:url"),
        image: meta(html, "og:image"),
        imageAlt: meta(html, "og:image:alt"),
      },
      twitterCard: meta(html, "twitter:card"),
      jsonLd: jsonLdTypes(html),
      images: images(html),
    };
  })
  .toSorted((a, b) => a.path.localeCompare(b.path));

// Sitemap and robots.txt, as built
function readOut(name) {
  const f = join(outDir, name);
  return existsSync(f) ? readFileSync(f, "utf8") : undefined;
}
const sitemapXml = readOut("sitemap.xml");
const sitemap = sitemapXml
  ? [...sitemapXml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) =>
      decode(m[1]),
    )
  : undefined;
const robotsTxt = readOut("robots.txt");

/**
 * The X-Robots-Tag rules in _headers (Next.js copies public/ into out/), in
 * order: which URLs each matches, and whether it hides them, or lifts an
 * earlier rule ("! X-Robots-Tag").
 */
function robotsRules(headers) {
  const rules = [];
  let pattern = "";
  for (const raw of headers.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (/^(\/|https?:\/\/)/i.test(line)) {
      pattern = line;
      continue;
    }
    const lifts = /^!\s*x-robots-tag\s*$/i.test(line);
    const value = line.match(/^x-robots-tag\s*:\s*(.*)$/i)?.[1];
    if (!pattern || (!lifts && value === undefined)) continue;
    rules.push({
      pattern,
      lifts,
      hides: hidesPage(value ?? ""),
    });
  }
  return rules;
}

/**
 * A _headers pattern's host or path as a RegExp: * is anything, a
 * :placeholder stops at `stop` (a dot in the host, a slash in the path).
 */
const toRegExp = (part, stop) =>
  new RegExp(
    `^${part
      .split(/(\*|:[a-z]\w*)/i)
      .map((piece) =>
        piece === "*"
          ? ".*"
          : /^:[a-z]/i.test(piece)
            ? `[^${stop}]+`
            : piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&"),
      )
      .join("")}$`,
    "i",
  );

/** Whether a _headers pattern (* and :placeholder) matches this URL. */
function headerMatches(pattern, url) {
  const absolute = /^https?:\/\//i.test(pattern);
  const [, host = "", path = "/"] = absolute
    ? (pattern.match(/^https?:\/\/([^/]*)(\/.*)?$/i) ?? [])
    : [undefined, "", pattern];
  return (
    (!absolute || toRegExp(host, ".").test(url.host)) &&
    toRegExp(path, "/").test(url.pathname)
  );
}

/**
 * The robots.txt rule that stops Google (its own group, else everyone's)
 * reading this path, if any. The longest match wins, and Allow wins a tie.
 */
function blockedBy(robotsFile, path) {
  const groups = new Map();
  let agents = [];
  let inRules = false;
  for (const raw of robotsFile.split(/\r?\n/)) {
    const [, key = "", value = ""] =
      raw.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    const field = key.toLowerCase();
    if (field === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), []);
    } else if (field === "allow" || field === "disallow") {
      inRules = true;
      if (value)
        for (const agent of agents)
          groups.get(agent).push({ allow: field === "allow", value });
    }
  }
  let best;
  for (const rule of groups.get("googlebot") ?? groups.get("*") ?? []) {
    const pattern = rule.value
      .replace(/[.+?^{}()|[\]\\]/g, "\\$&")
      .replaceAll("*", ".*")
      .replace(/\$(?!$)/g, "\\$");
    if (!new RegExp(`^${pattern}`).test(path)) continue;
    const longer = rule.value.length - (best?.value.length ?? -1);
    if (longer > 0 || (longer === 0 && rule.allow)) best = rule;
  }
  return best && !best.allow ? best.value : undefined;
}

/** Whether a share image on the site's own address is missing from out/. */
function imageMissing(image, canonical) {
  if (!URL.canParse(image) || !URL.canParse(canonical)) return false;
  const url = new URL(image);
  // Another site's image, or one an API route serves, isn't in out/.
  if (url.origin !== new URL(canonical).origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return !existsSync(join(outDir, decodeURIComponent(url.pathname)));
}

const headerRules = robotsRules(readOut("_headers") ?? "");

/** The _headers rule that hides this URL from search engines, if any. */
function hiddenBy(address) {
  if (!URL.canParse(address)) return undefined;
  const url = new URL(address);
  let hidden;
  for (const rule of headerRules) {
    if (!headerMatches(rule.pattern, url)) continue;
    if (rule.lifts) hidden = undefined;
    else if (rule.hides) hidden = rule.pattern;
  }
  return hidden;
}

const problems = []; // blocking: the page is wrong for search or sharing
const notes = []; // worth fixing, not blocking
const add = (list, path, msg) => list.push({ path, msg });
const show = (label, list) => {
  console.log(`\n${label}: ${list.length}`);
  for (const { path, msg } of list) console.log(`  ${path}  ${msg}`);
};

const seenTitle = new Map();
const seenDesc = new Map();
for (const p of pages) {
  if (!p.lang) add(problems, p.path, "<html> has no lang");
  if (!p.title) add(problems, p.path, "no <title>");
  else if (p.title.length > 65)
    add(notes, p.path, `title is ${p.title.length} chars (cut off past ~60)`);
  if (p.noindex) {
    if (sitemap?.includes(p.canonical ?? ""))
      add(problems, p.path, "noindex page is in the sitemap");
    continue; // the rest only matters for pages meant to be found
  }
  if (!p.description) add(problems, p.path, "no meta description");
  else if (p.description.length < 50 || p.description.length > 170)
    add(
      notes,
      p.path,
      `description is ${p.description.length} chars (aim 70-160)`,
    );
  if (!p.canonical) add(problems, p.path, "no canonical");
  else if (!p.canonical.startsWith("https://"))
    add(
      problems,
      p.path,
      `canonical isn't an absolute https URL: ${p.canonical}`,
    );
  const hidden = p.canonical && hiddenBy(p.canonical);
  if (hidden)
    add(
      problems,
      p.path,
      `hidden from search engines: "${hidden}" in public/_headers sends noindex on ${p.canonical}`,
    );
  const blocked =
    robotsTxt && URL.canParse(p.canonical ?? "")
      ? blockedBy(robotsTxt, new URL(p.canonical).pathname)
      : undefined;
  if (blocked)
    add(
      problems,
      p.path,
      `hidden from search engines: robots.txt has "Disallow: ${blocked}"`,
    );
  if (p.h1s.length !== 1)
    add(problems, p.path, `${p.h1s.length} <h1> (needs exactly one)`);
  if (!p.og.title || !p.og.image || !p.og.url)
    add(problems, p.path, "Open Graph incomplete (og:title, og:image, og:url)");
  else if (p.canonical && p.og.url !== p.canonical)
    add(problems, p.path, `og:url ${p.og.url} differs from canonical`);
  if (p.og.image && p.canonical && imageMissing(p.og.image, p.canonical))
    add(problems, p.path, `og:image isn't in the build: ${p.og.image}`);
  if (p.og.image && !p.og.imageAlt) add(notes, p.path, "og:image has no alt");
  if (!p.twitterCard) add(notes, p.path, "no twitter:card");
  if (p.jsonLd.count === 0) add(notes, p.path, "no JSON-LD");
  for (const e of p.jsonLd.errors)
    add(problems, p.path, `JSON-LD doesn't parse: ${e}`);
  for (const src of p.images.noAlt)
    add(problems, p.path, `<img> without alt: ${src}`);
  for (const src of p.images.noSize)
    add(notes, p.path, `<img> without width/height: ${src}`);
  if (sitemap && p.canonical && !sitemap.includes(p.canonical))
    add(problems, p.path, `canonical ${p.canonical} isn't in the sitemap`);
  if (p.title) {
    if (seenTitle.has(p.title))
      add(problems, p.path, `same title as ${seenTitle.get(p.title)}`);
    else seenTitle.set(p.title, p.path);
  }
  if (p.description) {
    if (seenDesc.has(p.description))
      add(notes, p.path, `same description as ${seenDesc.get(p.description)}`);
    else seenDesc.set(p.description, p.path);
  }
}

if (!sitemap) add(problems, "/sitemap.xml", "missing");
else {
  const canonicals = new Set(pages.map((p) => p.canonical));
  for (const url of sitemap)
    if (!canonicals.has(url))
      add(problems, "/sitemap.xml", `${url} is no page's canonical`);
}
if (!robotsTxt) add(problems, "/robots.txt", "missing");
else if (!/^sitemap:/im.test(robotsTxt))
  add(notes, "/robots.txt", "doesn't point at the sitemap");

if (asJson) {
  console.log(
    JSON.stringify({ pages, sitemap, robotsTxt, problems, notes }, null, 2),
  );
} else {
  for (const p of pages) {
    console.log(`\n${p.path}${p.noindex ? "  [noindex]" : ""}`);
    console.log(`  title        ${p.title ?? "-"} (${p.title?.length ?? 0})`);
    console.log(
      `  description  ${p.description ?? "-"} (${p.description?.length ?? 0})`,
    );
    console.log(`  canonical    ${p.canonical ?? "-"}`);
    if (p.robots) console.log(`  robots       ${p.robots}`);
    console.log(`  h1           ${p.h1s.join(" | ") || "-"}`);
    console.log(`  og:image     ${p.og.image ?? "-"}`);
    console.log(
      `  JSON-LD      ${p.jsonLd.types.join(", ") || "-"}${p.jsonLd.errors.length ? " (parse errors)" : ""}`,
    );
    console.log(
      `  images       ${p.images.total} (no alt: ${p.images.noAlt.length}, no size: ${p.images.noSize.length})`,
    );
  }
  console.log(`\nSitemap: ${sitemap ? `${sitemap.length} URLs` : "missing"}`);
  show("Problems", problems);
  show("Notes", notes);
}

process.exit(problems.length ? 1 : 0);
