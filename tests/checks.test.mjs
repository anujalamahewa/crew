// Tests for crew's own check scripts, against small throwaway fixtures. They
// run on every push (see .github/workflows/ci.yml) so a rule that stops
// matching - a regex broken by a refactor, an allow comment that stops
// working - fails here, not in a project.
//
//   node --test "tests/*.test.mjs"
//
// Each fixture is a temp folder with the script at the path it takes in a
// project (scripts/repo/...), so the script's `import.meta.dirname/../..` root
// is the fixture, not crew.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const templates = join(import.meta.dirname, "..", "templates");

/** A temp project with git initialized and this script copied in. */
function fixture(t, script, group = "repo") {
  const dir = mkdtempSync(join(tmpdir(), "crew-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["config", "core.autocrlf", "false"], { cwd: dir });
  const target = join(dir, "scripts", "repo", script);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(join(templates, "scripts", group, script), target);
  return dir;
}

function write(dir, file, content) {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

/** Runs a copied script and returns its exit code and output. */
function run(dir, script, args = []) {
  try {
    const output = execFileSync(
      "node",
      [join("scripts", "repo", script), ...args],
      { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return { status: 0, output };
  } catch (error) {
    return {
      status: error.status ?? 1,
      output: `${error.stdout ?? ""}${error.stderr ?? ""}`,
    };
  }
}

const PAGE = `export default function Page() {
  return (
    <main className="container">
      <h1>Home</h1>
      <button className="btn btn-primary" type="button">Go</button>
    </main>
  );
}
`;

test("check-repo passes a clean project", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(dir, "src/app/page.tsx", PAGE);
  write(dir, "src/app/globals.scss", "// theme\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const result = run(dir, "check-repo.mjs");
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /Repo check passed/);
});

test("check-repo catches the mechanical UI rules", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(
    dir,
    "src/app/page.tsx",
    `${PAGE}
export function Bad() {
  return (
    <div className="text-muted bg-white" data-bs-toggle="modal" onClick={() => {}} style={{ marginTop: 12 }}>
      <motion.div />
    </div>
  );
}
`,
  );
  write(
    dir,
    "src/app/page.module.css",
    ".bad { color: #ff0000 !important; outline: none; }\n",
  );
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const result = run(dir, "check-repo.mjs");
  assert.equal(result.status, 1);
  for (const expected of [
    "data-bs-toggle",
    "text-muted is a v4/deprecated class",
    "bg-white breaks in one mode",
    "#ff0000 is a raw colour",
    "motion.div throws under strict LazyMotion",
    "a literal inline style",
    "a clickable non-button",
    "!important",
    "removes the focus ring",
  ])
    assert.ok(result.output.includes(expected), `missing: ${expected}`);
});

test("check-repo keeps the page width in crew's rules", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  const own =
    "@media (min-width: 1400px) {\n  .container {\n    max-width: 1200px;\n  }\n}\n";
  write(dir, "src/app/page.tsx", PAGE);
  write(dir, "src/app/globals.scss", own);
  execFileSync("git", ["add", "-A"], { cwd: dir });
  // A project without crew's rules has its own theme.
  assert.equal(run(dir, "check-repo.mjs").status, 0);

  write(dir, "src/styles/_crew-layout.scss", own);
  const bad = run(dir, "check-repo.mjs");
  assert.equal(bad.status, 1);
  assert.match(bad.output, /globals\.scss:2: sets the page's width/);
  assert.ok(!bad.output.includes("_crew-layout.scss:2"), bad.output);

  write(dir, "src/app/globals.scss", ".container {\n  color: inherit;\n}\n");
  const fine = run(dir, "check-repo.mjs");
  assert.equal(fine.status, 0, fine.output);

  // The space above and below a page is the same everywhere too.
  const spaced = (classes) => PAGE.replace('"container"', `"${classes}"`);
  write(dir, "src/app/page.tsx", spaced("container py-3 py-md-4"));
  const space = run(dir, "check-repo.mjs");
  assert.equal(space.status, 1);
  assert.match(space.output, /page\.tsx:3: py-3 on a \.container; page-space/);
  for (const classes of ["container page-space", "container px-3", "card py-3"])
    write(dir, `src/app/${classes.replaceAll(" ", "-")}.tsx`, spaced(classes));
  write(dir, "src/app/page.tsx", spaced("container page-space"));
  const same = run(dir, "check-repo.mjs");
  assert.equal(same.status, 0, same.output);
});

test("check-repo keeps motion's curves in crew's rules", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(
    dir,
    "src/app/page.tsx",
    `import styles from "./page.module.css";\n${PAGE.replace('"container"', "{styles.box}")}`,
  );
  const css = (value, note = "") =>
    write(
      dir,
      "src/app/page.module.css",
      `.box {\n  transition: ${value};${note}\n}\n`,
    );
  css("transform 0.3s cubic-bezier(0.2, 0, 0, 1)");
  execFileSync("git", ["add", "-A"], { cwd: dir });
  // A project without crew's rules has its own curves.
  assert.equal(run(dir, "check-repo.mjs").status, 0);

  write(
    dir,
    "src/styles/_crew-rules.scss",
    ":root {\n  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);\n}\n",
  );
  const bad = run(dir, "check-repo.mjs");
  assert.equal(bad.status, 1);
  assert.match(bad.output, /page\.module\.css:2: a raw curve/);
  assert.ok(!bad.output.includes("_crew-rules.scss:2"), bad.output);

  css("all var(--motion-base)");
  assert.match(run(dir, "check-repo.mjs").output, /transitions everything/);

  css("transform var(--motion-base) var(--ease-out)");
  const good = run(dir, "check-repo.mjs");
  assert.equal(good.status, 0, good.output);

  css(
    "transform 1s cubic-bezier(0.76, 0, 0.24, 1)",
    " /* check-repo: allow -- eyelids */",
  );
  assert.equal(run(dir, "check-repo.mjs").status, 0);
});

test("check-repo honours an allow comment", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(
    dir,
    "src/app/page.tsx",
    `export default function Page() {
  return (
    // check-repo: theme-colour allowed -- the logo needs white in both modes
    <main className="container"><img className="bg-white" src="/logo.svg" alt="Logo" /></main>
  );
}
`,
  );
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const result = run(dir, "check-repo.mjs");
  assert.equal(result.status, 0, result.output);
});

test("check-repo doesn't flag btn-danger-soft as btn-danger", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(
    dir,
    "src/app/page.tsx",
    `export default function Page() {
  return <main className="container"><button className="btn btn-danger-soft">Delete</button></main>;
}
`,
  );
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const result = run(dir, "check-repo.mjs");
  assert.equal(result.status, 0, result.output);
});

test("check-repo tells a thin outline from none, and sees past an arrow function", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(dir, "src/app/globals.scss", ".a { outline: 0.125rem solid; }\n");
  write(dir, "src/app/page.tsx", PAGE);
  const thin = run(dir, "check-repo.mjs");
  assert.equal(thin.status, 0, thin.output);

  write(dir, "src/app/globals.scss", ".a { outline: 0; }\n");
  write(
    dir,
    "src/app/page.tsx",
    "export const A = () => <div onKeyDown={() => {}} onClick={() => {}} />;\n",
  );
  const bad = run(dir, "check-repo.mjs");
  assert.match(bad.output, /removes the focus ring/);
  assert.match(bad.output, /a clickable non-button/);
});

test("check-out passes clean built HTML", (t) => {
  const dir = fixture(t, "check-out.mjs");
  write(
    dir,
    "out/index.html",
    '<html lang="en"><body><h1>Hi</h1><button class="btn btn-primary">Go</button></body></html>',
  );
  write(dir, "out/_next/static/chunks/app.js", "console.log(1);\n");

  const result = run(dir, "check-out.mjs");
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /Built UI check passed/);
});

test("check-out catches v4 classes, Bootstrap JS and small fields", (t) => {
  const dir = fixture(t, "check-out.mjs");
  write(
    dir,
    "out/index.html",
    '<html lang="en"><body class="bg-white"><a data-bs-toggle="modal" class="text-muted">x</a><input class="form-control form-control-sm"></body></html>',
  );
  write(dir, "out/_next/static/chunks/app.js", 'x("bootstrap.bundle");\n');

  const result = run(dir, "check-out.mjs");
  assert.equal(result.status, 1);
  for (const expected of [
    "data-bs-toggle",
    "text-muted is a v4/deprecated class",
    "form-control-sm",
    "Bootstrap's JS shipped in a client chunk",
  ])
    assert.ok(result.output.includes(expected), `missing: ${expected}`);
});

test("check-out needs a build", (t) => {
  const dir = fixture(t, "check-out.mjs");
  const result = run(dir, "check-out.mjs");
  assert.equal(result.status, 1);
  assert.match(result.output, /No out\/ folder/);
});

test("check-csp passes a covered policy and catches a missing origin", (t) => {
  const dir = fixture(t, "check-csp.mjs");
  const headers = `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https://images.example.com
`;
  write(dir, "public/_headers", headers);
  write(
    dir,
    "out/index.html",
    '<html lang="en"><head><script>self.__next_f=[]</script></head><body><img src="https://images.example.com/a.png" alt="A"></body></html>',
  );

  const covered = run(dir, "check-csp.mjs");
  assert.equal(covered.status, 0, covered.output);
  assert.match(covered.output, /CSP check passed/);

  write(
    dir,
    "out/index.html",
    '<html lang="en"><head><script>self.__next_f=[]</script></head><body><img src="https://cdn.example.net/a.png" alt="A"></body></html>',
  );
  const blocked = run(dir, "check-csp.mjs");
  assert.equal(blocked.status, 1);
  assert.match(blocked.output, /img-src/);
  assert.match(blocked.output, /https:\/\/cdn\.example\.net/);
});

test("check-csp reads every form of host source", (t) => {
  const dir = fixture(t, "check-csp.mjs");
  write(
    dir,
    "out/index.html",
    '<html lang="en"><body><img src="https://img.example.com/a/b.png" alt="A"></body></html>',
  );
  const status = (source) => {
    write(
      dir,
      "public/_headers",
      `# Content-Security-Policy: img-src *\n/*\n  Content-Security-Policy: default-src 'self'; img-src ${source}\n`,
    );
    return run(dir, "check-csp.mjs").status;
  };
  for (const source of [
    "*",
    "https:",
    "http:",
    "https://*.example.com",
    "*.example.com",
    "img.example.com",
    "img.example.com:443",
    "http://img.example.com",
    "https://img.example.com/",
    "https://img.example.com/a/",
  ])
    assert.equal(status(source), 0, `should allow: ${source}`);
  for (const source of [
    "'self'",
    "data:",
    "https://example.com",
    "https://*.img.example.com",
    "https://img.example.com:8443",
    "https://img.example.com/b/",
  ])
    assert.equal(status(source), 1, `should block: ${source}`);
});

test("check-csp notes when there is no policy to compare", (t) => {
  const dir = fixture(t, "check-csp.mjs");
  write(dir, "out/index.html", '<html lang="en"><body></body></html>');
  const result = run(dir, "check-csp.mjs");
  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /No public\/_headers/);
});

const SEO_PAGE = `<!doctype html>
<html lang="en-GB">
  <head>
    <title>Offers for the season</title>
    <meta name="description" content="A clear description of the page that a search engine can show under the title in its results, long enough to be useful.">
    <link rel="canonical" href="https://example.com/offers">
    <meta property="og:title" content="Offers for the season">
    <meta property="og:url" content="https://example.com/offers">
    <meta property="og:image" content="https://example.com/offers.png">
    <meta property="og:image:alt" content="The offers page">
    <meta name="twitter:card" content="summary_large_image">
  </head>
  <body><h1>Offers</h1></body>
</html>
`;

test("check-crew syncs shared files, keeps starters, and reports drift", (t) => {
  const project = mkdtempSync(join(tmpdir(), "crew-project-"));
  const config = mkdtempSync(join(tmpdir(), "crew-config-"));
  const plugin = mkdtempSync(join(tmpdir(), "crew-plugin-"));
  t.after(() => {
    for (const dir of [project, config, plugin])
      rmSync(dir, { recursive: true, force: true });
  });

  const template = (...parts) => {
    const target = join(plugin, "templates", ...parts);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(templates, ...parts), target);
  };
  mkdirSync(join(plugin, "templates"), { recursive: true });
  template("scripts", "repo", "check-repo.mjs");
  template("scripts", "preview", "shot.mjs");
  template("src", "components", "page-header", "page-header.tsx");
  template("src", "components", "popup-panel", "popup-panel.tsx");
  template("src", "components", "popup-panel", "popup-stack.ts");
  template("src", "components", "sheet", "sheet.tsx");

  write(project, "playwright.config.ts", "// mine\n");
  write(project, "src/components/popup-panel/popup-panel.tsx", "// old\n");
  write(project, "scripts/repo/check-repo.mjs", "// old\n");
  write(project, "src/components/page-header/page-header.tsx", "// mine\n");
  write(
    config,
    "plugins/installed_plugins.json",
    JSON.stringify({
      plugins: {
        "crew@crew-marketplace": [{ installPath: plugin, scope: "user" }],
      },
    }),
  );

  const hook = join(templates, ".claude", "hooks", "check-crew.mjs");
  const runHook = (args = []) =>
    execFileSync("node", [hook, ...args], {
      cwd: project,
      encoding: "utf8",
      env: {
        ...process.env,
        CLAUDE_CONFIG_DIR: config,
        CLAUDE_PROJECT_DIR: project,
      },
    });

  runHook(["--sync"]);
  assert.match(
    readFileSync(join(project, "scripts/repo/check-repo.mjs"), "utf8"),
    /Repo hygiene checks/,
  );
  assert.equal(existsSync(join(project, "scripts/preview/shot.mjs")), true);
  // A project with the popup panel gets the file it now needs, but not <Sheet>.
  const has = (file) => existsSync(join(project, "src/components", file));
  assert.equal(has("popup-panel/popup-stack.ts"), true);
  assert.equal(has("sheet/sheet.tsx"), false);
  assert.equal(
    readFileSync(
      join(project, "src/components/page-header/page-header.tsx"),
      "utf8",
    ),
    "// mine\n",
  );

  write(project, "scripts/repo/check-repo.mjs", "// edited\n");
  assert.match(runHook(), /scripts\/repo\/check-repo\.mjs \(differs\)/);
});

test("an older check-crew copy syncs with the plugin's version, keeping new starters", (t) => {
  const project = mkdtempSync(join(tmpdir(), "crew-project-"));
  const config = mkdtempSync(join(tmpdir(), "crew-config-"));
  t.after(() => {
    for (const dir of [project, config])
      rmSync(dir, { recursive: true, force: true });
  });
  const hook = ".claude/hooks/check-crew.mjs";
  const latest = readFileSync(join(templates, hook), "utf8");
  // A copy from before the deploy workflow was a starter.
  const older = latest.replace('  ".github/workflows/deploy.yml",\n', "");
  assert.notEqual(older, latest);
  write(project, hook, older);
  write(project, ".github/workflows/deploy.yml", "# mine\n");
  write(
    config,
    "plugins/installed_plugins.json",
    JSON.stringify({
      plugins: {
        "crew@crew-marketplace": [
          { installPath: join(templates, ".."), scope: "user" },
        ],
      },
    }),
  );

  execFileSync("node", [hook, "--sync"], {
    cwd: project,
    encoding: "utf8",
    env: {
      ...process.env,
      CLAUDE_CONFIG_DIR: config,
      CLAUDE_PROJECT_DIR: project,
    },
  });
  assert.equal(
    readFileSync(join(project, ".github/workflows/deploy.yml"), "utf8"),
    "# mine\n",
  );
  assert.equal(readFileSync(join(project, hook), "utf8"), latest);

  // The SEO check is optional: never added, but a project's copy is updated.
  const seo = join(project, "scripts/seo/pages.mjs");
  assert.equal(existsSync(seo), false);
  write(project, "scripts/seo/pages.mjs", "// old\n");
  execFileSync("node", [hook, "--sync"], {
    cwd: project,
    env: {
      ...process.env,
      CLAUDE_CONFIG_DIR: config,
      CLAUDE_PROJECT_DIR: project,
    },
  });
  assert.match(readFileSync(seo, "utf8"), /crew SEO check/);
});

test("pages.mjs passes a page that is in the sitemap, and flags a missing description", (t) => {
  const dir = fixture(t, "pages.mjs", "seo");
  write(dir, "out/offers.html", SEO_PAGE);
  write(dir, "out/offers.png", "png");
  write(
    dir,
    "out/sitemap.xml",
    '<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>https://example.com/offers</loc></url></urlset>',
  );
  write(
    dir,
    "out/robots.txt",
    "User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n",
  );

  const clean = run(dir, "pages.mjs", ["out"]);
  assert.equal(clean.status, 0, clean.output);

  write(
    dir,
    "out/offers.html",
    SEO_PAGE.replace(/<meta name="description"[^>]*>/, ""),
  );
  const missing = run(dir, "pages.mjs", ["out"]);
  assert.equal(missing.status, 1);
  assert.match(missing.output, /no meta description/);
});

test("pages.mjs fails a page whose real address _headers hides from search", (t) => {
  const dir = fixture(t, "pages.mjs", "seo");
  /** Runs the check with the site at `origin` and these _headers. */
  const check = (origin, headers) => {
    write(
      dir,
      "out/offers.html",
      SEO_PAGE.replaceAll("https://example.com", origin),
    );
    write(
      dir,
      "out/sitemap.xml",
      `<urlset><url><loc>${origin}/offers</loc></url></urlset>`,
    );
    write(
      dir,
      "out/robots.txt",
      `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
    );
    write(dir, "out/_headers", headers);
    return run(dir, "pages.mjs", ["out"]);
  };
  write(dir, "out/offers.png", "png");
  const privateStarter = readFileSync(
    join(templates, "public/_headers"),
    "utf8",
  );
  // As the one site in search has it: without the site-wide noindex.
  const starter = privateStarter.replace(
    /^ {2}X-Robots-Tag: noindex, nofollow, noarchive\r?\n/m,
    "",
  );
  const preview =
    "https://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex\n";
  const everywhere = "/*\n  X-Robots-Tag: noindex\n";

  // crew's starter keeps a new site out of search.
  assert.equal(check("https://example.com", privateStarter).status, 1);

  // Without that line it hides pages.dev: wrong only when that's the real address.
  const hidden = check("https://my-site.pages.dev", starter);
  assert.equal(hidden.status, 1);
  assert.match(
    hidden.output,
    /hidden from search engines: "https:\/\/:project\.pages\.dev\/\*"/,
  );
  assert.equal(check("https://example.com", starter).status, 0);

  assert.equal(check("https://my-site.pages.dev", preview).status, 0);
  assert.equal(check("https://example.com", everywhere).status, 1);
  assert.equal(
    check("https://example.com", "/admin/*\n  X-Robots-Tag: noindex\n").status,
    0,
  );
  assert.equal(
    check("https://example.com", `${everywhere}/offers\n  ! X-Robots-Tag\n`)
      .status,
    0,
  );
  assert.equal(
    check(
      "https://example.com",
      "# X-Robots-Tag: noindex\n/*\n  X-Robots-Tag: all\n",
    ).status,
    0,
  );
});

test("pages.mjs finds pages hidden by a meta tag or robots.txt, and a missing share image", (t) => {
  const dir = fixture(t, "pages.mjs", "seo");
  const sitemap = "Sitemap: https://example.com/sitemap.xml\n";
  const check = ({ head = "", robots = "User-agent: *\nAllow: /\n" } = {}) => {
    write(dir, "out/offers.html", SEO_PAGE.replace("<head>", `<head>${head}`));
    write(
      dir,
      "out/sitemap.xml",
      "<urlset><url><loc>https://example.com/offers</loc></url></urlset>",
    );
    write(dir, "out/robots.txt", robots + sitemap);
    return run(dir, "pages.mjs", ["out"]);
  };

  assert.match(check().output, /og:image isn't in the build/);
  write(dir, "out/offers.png", "png");
  assert.equal(check().status, 0);
  const preview =
    '<meta name="robots" content="index, max-image-preview:none">';
  assert.doesNotMatch(check({ head: preview }).output, /noindex/);

  for (const head of [
    '<meta name="robots" content="none">',
    '<meta name="robots" content="index"><meta name="googlebot" content="noindex">',
  ])
    assert.match(check({ head }).output, /noindex page is in the sitemap/);

  for (const robots of [
    "User-agent: *\nDisallow: /\n",
    "User-agent: *\nAllow: /about\nDisallow: /\n",
    "User-agent: *\nDisallow: /offers\n",
    "User-agent: *\nDisallow: /*ers$\n",
    "User-agent: *\nAllow: /\n\nUser-agent: Googlebot\nDisallow: /\n",
  ])
    assert.match(check({ robots }).output, /robots\.txt has "Disallow/, robots);
  for (const robots of [
    "User-agent: *\nDisallow:\n",
    "User-agent: *\nDisallow: /admin\n",
    "User-agent: *\nDisallow: /\nAllow: /offers\n",
    "User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n",
  ])
    assert.equal(check({ robots }).status, 0, robots);
});

test("check-repo reads raw hex only in src/, and not in HTML entities", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(dir, "src/app/page.tsx", PAGE.replace("Home", "Home&#8239;page"));
  write(dir, "src/app/globals.scss", "// theme\n");
  write(dir, "scripts/ui/draw.ts", 'export const outline = "#e11d48";\n');
  execFileSync("git", ["add", "-A"], { cwd: dir });

  const result = run(dir, "check-repo.mjs");
  assert.equal(result.status, 0, result.output);
});

test("site.mjs refuses to test a server it didn't start", async (t) => {
  const dir = fixture(t, "site.mjs", "smoke");
  const other = createServer((_, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<h1>Another server</h1>");
  });
  await new Promise((done) => other.listen(0, "127.0.0.1", done));
  t.after(() => other.close());
  write(
    dir,
    "e2e/project.ts",
    `export const PORT = ${other.address().port};\n`,
  );
  write(dir, "out/index.html", "<p>Broken build</p>");

  // Not run(): it would block the server above.
  const child = spawn("node", [join("scripts", "repo", "site.mjs")], {
    cwd: dir,
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  const [status] = await once(child, "exit");
  assert.equal(status, 1, output);
  assert.match(output, /already answers on port/);
});

test("check-repo keeps the footer centred, stacked on phones, without an arrow", (t) => {
  const dir = fixture(t, "check-repo.mjs");
  write(dir, "src/app/page.tsx", PAGE);
  const starter = ["src", "components", "site-footer", "site-footer.tsx"];
  cpSync(join(templates, ...starter), join(dir, ...starter), {
    recursive: true,
  });
  write(dir, "src/lib/site.ts", 'export const site = { name: "Site" };\n');
  execFileSync("git", ["add", "-A"], { cwd: dir });
  // crew's starter passes.
  const fine = run(dir, "check-repo.mjs");
  assert.equal(fine.status, 0, fine.output);

  write(
    dir,
    "src/components/site-footer/site-footer.tsx",
    `import styles from "./site-footer.module.css";
export function SiteFooter() {
  return (
    <footer id="site-footer" className={styles.footer}>
      <div className={styles.link}>
        <p>© Site</p>
        <p>Designed by <a href="https://anujalamahewa.com" target="_blank" rel="noreferrer">Anuja Lamahewa<span aria-hidden="true"> ↗</span></a></p>
      </div>
    </footer>
  );
}
`,
  );
  write(
    dir,
    "src/components/site-footer/site-footer.module.css",
    ".footer {\n  font-size: var(--font-size-caption);\n}\n\n.link {\n  display: flex;\n  justify-content: space-between;\n}\n",
  );
  const bad = run(dir, "check-repo.mjs");
  assert.equal(bad.status, 1);
  for (const expected of [
    "the footer isn't centred",
    "the footer's parts don't stack on phones",
    "an arrow in the footer",
    "the footer's credit opens a new tab",
    "site-footer.module.css:7: the footer is split left and right",
  ])
    assert.ok(
      bad.output.includes(expected),
      `missing: ${expected}\n${bad.output}`,
    );
});

test("presets: a swipe counts by where it was heading", async () => {
  const { handoff, swiped, thrown } =
    await import("../templates/src/components/motion/presets.ts");
  // Dragged far enough, either way.
  assert.equal(swiped(90, 0), 1);
  assert.equal(swiped(-90, 0), -1);
  // Not far, and not moving.
  assert.equal(swiped(60, 0), 0);
  // A short, fast flick.
  assert.equal(swiped(20, 600), 1);
  assert.equal(swiped(-20, -600), -1);
  // Dragged far, then flicked back.
  assert.equal(swiped(120, -600), 0);
  // It leaves the way it was thrown, at a speed that's held in.
  assert.ok(thrown(-1, -900).x < 0);
  assert.equal(thrown(-1, -900).transition.x.velocity, -900);
  assert.equal(handoff(9000), 1500);
  assert.equal(handoff(-9000), -1500);
});

test("spacing: a page is compared with the other pages", async () => {
  const { compareSpacing } = await import("../templates/e2e/spacing.ts");
  const at = (screen, top, more = {}) => ({
    screen,
    route: `/${screen}`,
    spacing: {
      top,
      centred: false,
      above: null,
      below: 24,
      cards: 16,
      ...more,
    },
  });
  const site = [at("games", 79), at("players", 79), at("history", 80)];
  assert.deepEqual(compareSpacing(site), []);

  // The homepage 8px lower than the rest, which every e2e run called unchanged.
  assert.deepEqual(compareSpacing([at("home", 87), ...site]), [
    "home (/home): the title is 8px lower than on 3 other pages (87px from the top, not 79px)",
  ]);
  // Two pages that disagree are still worth a look.
  assert.equal(compareSpacing([at("home", 87), at("games", 79)]).length, 1);

  // Under a Back button, a title is compared with the others under one.
  const back = { above: "a.btn.btn-link" };
  const inner = [at("player", 131, back), at("game", 131, back)];
  assert.deepEqual(compareSpacing([...site, ...inner]), []);
  assert.match(
    compareSpacing([...site, ...inner, at("round", 139, back)]).join(),
    /^round .* 8px lower than on 2 other pages with one under a\.btn\.btn-link/,
  );
  // A centred title is its own kind, and a page without one is left out.
  const others = [
    at("play", 200, { centred: true }),
    { screen: "map", route: "/map", spacing: null },
  ];
  assert.deepEqual(compareSpacing([...site, ...others]), []);

  // One page's many tabs don't outvote the other pages.
  const tabs = ["a", "b", "c", "d"].map((tab) => ({
    ...at(`admin-${tab}`, 95),
    route: "/admin",
  }));
  assert.equal(compareSpacing([...site, ...tabs]).length, 4);

  // The gap between cards, across every page: a leaderboard's further apart.
  // (The one under the title is the frame's: held to crew's number.)
  assert.deepEqual(
    compareSpacing([...site, at("leaderboard", 79, { below: 32, cards: 24 })]),
    [
      "leaderboard (/leaderboard): the gap between cards is 24px, not 16px as on 3 other pages",
    ],
  );
  // A page with no cards has no gap to compare.
  assert.deepEqual(
    compareSpacing([...site, at("rules", 79, { cards: null })]),
    [],
  );
});

test("spacing: a title with no gap to measure is said, not passed", async () => {
  const { unmeasuredGaps } = await import("../templates/e2e/spacing.ts");
  const at = (screen, below, unmeasured = null) => ({
    screen,
    route: `/${screen}`,
    spacing: {
      top: 85,
      centred: false,
      above: null,
      below,
      unmeasured,
      cards: null,
    },
  });
  const nothing = "nothing under the title";
  const screens = [
    at("bills", 24),
    at("offers", 24),
    at("empty", null, nothing),
    at("soon", null, nothing),
    { screen: "map", route: "/map", spacing: null },
  ];
  assert.deepEqual(unmeasuredGaps(screens), [
    "nothing under the title: empty, soon",
    "no title on show: map",
  ]);
  assert.deepEqual(unmeasuredGaps(screens.slice(0, 2)), []);
});

test("spacing: an exception is one page's, for the rules it names", async () => {
  const { excused } = await import("../templates/e2e/spacing.ts");
  const exceptions = [
    { route: "/map", rules: ["footer"], why: "It fills the screen" },
    { route: "/play", rules: ["sides", "top"], why: "Its own start" },
  ];
  assert.deepEqual([...excused("/map", exceptions)], ["footer"]);
  assert.deepEqual([...excused("/play", exceptions)], ["sides", "top"]);
  assert.deepEqual([...excused("/play/history", exceptions)], []);
});

test("frame: every site's pages sit on the same edges", async () => {
  const { frameLines, frameProblems, sidesAt } =
    await import("../templates/e2e/frame.ts");
  const sides = (screen, width = "standard", room = screen) =>
    Object.values(sidesAt({ screen, room, width }));
  // A phone, on its side, an iPad, on its side, a laptop and a desktop.
  assert.deepEqual(sides(402), [12, 390]);
  assert.deepEqual(sides(756), [120, 636]);
  assert.deepEqual(sides(820), [62, 758]);
  assert.deepEqual(sides(1180), [48, 1132]);
  assert.deepEqual(sides(1536, "standard", 1521), [144, 1377]);
  assert.deepEqual(sides(1920, "standard", 1905), [200.5, 1704.5]);
  // narrow is the same until lg, then never over 1100px.
  assert.deepEqual(sides(820, "narrow"), sides(820));
  assert.deepEqual(sides(1920, "narrow", 1905), [450.5, 1454.5]);

  const box = { x: 0, y: 0, w: 402, h: 61 };
  const edge = (at, name = "h1") => ({ at, name, box });
  const phone = {
    screen: 402,
    room: 402,
    height: 681,
    width: "standard",
    header: { left: 12, right: 390, box },
    stays: 61,
    footer: { left: 12, right: 390, box: { ...box, h: 91 } },
    content: { left: edge(12), right: edge(390), top: edge(24) },
    title: { size: 30, box },
    titleGap: 24,
    text: { size: 14, line: 22.4 },
  };
  const said = (more, skip) =>
    frameProblems({ ...phone, ...more }, skip).map(({ what }) => what);
  assert.deepEqual(said({}), []);
  // The links on a row of their own; a pixel is rounding.
  const rows = (h, stays = 61) => ({
    header: { ...phone.header, box: { ...box, h } },
    stays,
  });
  assert.deepEqual(said(rows(105, 53)), []);
  assert.deepEqual(said(rows(62)), []);
  assert.deepEqual(said(rows(55)), [
    "the header is 55px tall, not 61px or 105px",
  ]);
  // The header stays when the page scrolls: one row, or the links' row of two.
  assert.deepEqual(said({ stays: 0 }), [
    "the header scrolls away with the page; 61px of it should stay on screen",
  ]);
  assert.deepEqual(said(rows(105, 105)), [
    "105px of the header stays on screen when the page scrolls, not 53px",
  ]);
  // A phone on its side hasn't the room, and a short page says nothing.
  assert.deepEqual(said({ height: 352, stays: 0 }), []);
  assert.deepEqual(said({ height: 352 }), [
    "the header stays on a screen only 352px tall; it should scroll away",
  ]);
  assert.deepEqual(said({ stays: null }), []);
  assert.deepEqual(said({ stays: 0 }, new Set(["header"])), []);

  const wide = { content: { ...phone.content, left: edge(20, "p.lead") } };
  assert.deepEqual(said(wide), [
    "the content starts 8px inside the page's left edge (20px, not 12px): p.lead",
  ]);
  // Excused from that rule, but not from the others.
  assert.deepEqual(said({ ...wide, ...rows(55) }, new Set(["sides"])), [
    "the header is 55px tall, not 61px or 105px",
  ]);
  // The gap under the title; a page with nothing there has none to check.
  assert.deepEqual(said({ titleGap: 16 }), [
    "the gap under the title is 16px, not 24px",
  ]);
  assert.deepEqual(said({ titleGap: 16 }, new Set(["spacing"])), []);
  assert.deepEqual(said({ titleGap: null }), []);
  // The title's size: a phone's (on its side too) up to 768px, then the bigger
  // one. A page that shows none is off, not skipped: it may still be loading.
  const titled = (screen, size) =>
    said({ screen, room: screen, title: size ? { size, box } : null }).filter(
      (what) => what.includes("title"),
    );
  assert.deepEqual(titled(402, 36), ["the title is 36px, not 30px"]);
  assert.deepEqual(titled(756, 30), []);
  assert.deepEqual(titled(768, 36), []);
  assert.deepEqual(titled(1920, 48), ["the title is 48px, not 36px"]);
  assert.deepEqual(titled(402, null), ["the page has no title"]);
  // Text has no rounding to allow for: a pixel is another size.
  assert.deepEqual(titled(402, 31), ["the title is 31px, not 30px"]);
  assert.deepEqual(said({ text: { size: 15, line: 24 } }), [
    "body text is 15px on 24px lines, not 14px on 22.4px",
  ]);
  // A site that never took crew's layout is off, not skipped.
  assert.match(said({ width: "" }).join(), /doesn't use crew's/);
  assert.deepEqual(frameLines(phone), {
    vertical: [12, 390],
    horizontal: [61, 85],
  });
});
