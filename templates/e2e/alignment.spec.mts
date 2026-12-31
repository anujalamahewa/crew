// The checks that say how a page looks, against small pages with a known
// fault, and against layouts made that way on purpose that must stay quiet: the
// alignment notes (alignmentOf in e2e/layout.ts), the frame every site shares
// (e2e/frame.ts), and the UI audit's card heights, its keyboard pass and its use
// of that frame (scripts/ui/checks.ts). A run where every page passes means
// something only if these do: a fault here that stops being found is a rule that
// broke.
// The pages are set in the browser (no server, no data), so each test takes
// milliseconds, on every device: WebKit for the phones and iPads, Chromium
// for the desktop. A page's spacing (spacingOf in e2e/spacing.ts), which the run
// compares across pages, is tested the same way.
// Shared baseline from crew's templates: don't edit per project.

import { expect, type Page, test } from "@playwright/test";
import { auditPage, type Issue, keyboardIssues } from "../scripts/ui/checks";
import { frameOf, frameProblems } from "./frame";
import { alignmentOf } from "./layout";
import { type Spacing, spacingOf } from "./spacing";

const BASE = `<style>
  * { box-sizing: border-box; margin: 0; }
  body { font: 16px/1.5 sans-serif; padding: 16px; }
  .row { display: flex; gap: 8px; align-items: flex-start; }
  .box { width: 120px; height: 80px; background: #ddd; }
  button { height: 40px; padding: 0 12px; flex-shrink: 0; }
</style>`;

/** The notes alignmentOf writes for a page made of this body. */
async function notesFor(page: Page, body: string): Promise<string[]> {
  await page.setContent(`<!doctype html>${BASE}<body>${body}</body>`);
  return alignmentOf(page);
}

/**
 * Pages with one fault each, and what its note must say. A box shifted whole
 * misses on all three edges by the same amount, so any of them may be named.
 */
const FAULTS: [string, string, RegExp][] = [
  [
    "buttons of different heights in a row",
    `<div class="row"><button>Save</button><button style="height: 32px">Cancel</button></div>`,
    /^controls in one row are 32px to 40px tall: button "Save", button "Cancel"/,
  ],
  [
    "buttons of one height off one line",
    `<div class="row"><button>Save</button><button style="margin-top: 5px">Cancel</button></div>`,
    /^controls in one row are 5px off one line/,
  ],
  [
    "cards side by side a few pixels apart",
    `<div class="row"><div class="box a"></div><div class="box b" style="margin-top: 5px"></div></div>`,
    /^side by side, div\.box\.a and div\.box\.b miss lining up by 5px \((tops|centres|bottoms)\)/,
  ],
  [
    "boxes one above the other a few pixels apart",
    `<div><div class="box a"></div><div class="box b" style="margin-left: 6px"></div></div>`,
    /^one above the other, div\.box\.a and div\.box\.b miss lining up by 6px \((lefts|centres|rights)\)/,
  ],
  [
    "a box sticking out of its card",
    `<div class="card" style="width: 200px"><div class="inner" style="width: 212px; height: 40px"></div></div>`,
    /^div\.inner sticks out of div\.card by 12px on the right/,
  ],
];

/** Layouts made that way on purpose: no notes. */
const ON_PURPOSE: [string, string][] = [
  [
    "buttons of one height in a row",
    `<div class="row"><button>Save</button><button>Cancel</button></div>`,
  ],
  [
    "a row of chips that scrolls sideways",
    `<div class="row" style="width: 200px; overflow-x: auto">${"<button>A chip</button>".repeat(5)}</div>`,
  ],
  [
    "an icon beside the first line of longer text",
    `<div class="row"><div style="width: 16px; height: 16px; margin-top: 4px; background: #888"></div><p style="width: 150px">A few words that wrap onto three or more lines here.</p></div>`,
  ],
  [
    "a badge placed over a card's corner",
    `<div style="position: relative; width: 200px; height: 80px"><span style="position: absolute; top: -8px; right: -8px; display: block; width: 24px; height: 24px"></span></div>`,
  ],
  [
    "boxes set well apart",
    `<div class="row"><div class="box"></div><div class="box" style="margin-top: 20px"></div></div>`,
  ],
  [
    "a 2px difference (rounding)",
    `<div class="row"><div class="box"></div><div class="box" style="margin-top: 2px"></div></div>`,
  ],
  [
    "a narrower box centred under a wider one",
    `<div style="width: 300px; text-align: center"><div class="box" style="width: 300px"></div><div class="box" style="margin: 0 auto"></div></div>`,
  ],
];

test.describe("alignment notes", () => {
  for (const [name, body, note] of FAULTS)
    test(`finds ${name}`, async ({ page }) => {
      expect(await notesFor(page, body)).toContainEqual(
        expect.stringMatching(note),
      );
    });

  for (const [name, body] of ON_PURPOSE)
    test(`leaves ${name}`, async ({ page }) => {
      expect(await notesFor(page, body)).toEqual([]);
    });
});

const BACK = `<p><a class="btn btn-link px-0" href="/">Back</a></p>`;

const at = (top: number, more: Partial<Spacing> = {}): Spacing => ({
  top,
  centred: false,
  above: null,
  below: null,
  unmeasured: more.below === undefined ? "nothing under the title" : null,
  cards: null,
  ...more,
});

/** Cards in a grid with this gap, 16px under the title. */
const CARDS = (gap: number) =>
  `<main><header style="margin-bottom: 16px"><h1>Games</h1></header>
  <div style="display: grid; grid-template-columns: 100px 100px; gap: ${gap}px">
  ${'<div class="card" style="height: 50px">A</div>'.repeat(4)}</div></main>`;

/** A page's <main>, and its spacing (body's padding is 16px). */
const SPACING: [string, string, Spacing | null][] = [
  [
    "a title with nothing above it",
    `<main><header><h1>Games</h1></header></main>`,
    at(16),
  ],
  [
    "a title pushed down by padding",
    `<main><header style="padding-top: 8px"><h1>Home</h1></header></main>`,
    at(24),
  ],
  [
    "a title pushed down by an empty box",
    `<main><div style="height: 8px"></div><h1>Home</h1></main>`,
    at(24),
  ],
  [
    "a title under a Back button",
    `<main><div style="height: 40px">${BACK}</div><h1>Player</h1></main>`,
    at(56, { above: "a.btn.btn-link" }),
  ],
  [
    "a centred title with a badge placed over the page",
    `<main><span style="position: absolute; top: 0">New</span><h1 style="text-align: center">Play</h1></main>`,
    at(16, { centred: true }),
  ],
  [
    "a title only a screen reader finds",
    `<main><h1 style="position: absolute; width: 1px; height: 1px; overflow: hidden">Map</h1></main>`,
    null,
  ],
  ["cards 16px apart", CARDS(16), at(16, { below: 16, cards: 16 })],
  ["cards 24px apart", CARDS(24), at(16, { below: 16, cards: 24 })],
  [
    "the first card, not the row that sticks out above it",
    `<main><header style="margin-bottom: 24px"><h1>Players</h1></header><div style="margin-top: -8px; padding-top: 8px"><div class="card">A</div></div></main>`,
    at(16, { below: 24 }),
  ],
  [
    "a panel that isn't a card, not the words in it",
    `<main><header style="margin-bottom: 24px"><h1>Meetups</h1></header><div style="padding: 20px; border: 2px solid #888"><p>Saturday</p></div></main>`,
    at(16, { below: 24 }),
  ],
  [
    "cards apart from one in a panel above them",
    `<main><h1>Exhibitions</h1><div style="padding: 8px; margin-bottom: 24px; background: #dde"><div class="card">Add one</div></div>
    <div class="card" style="margin-bottom: 16px">A</div><div class="card">B</div></main>`,
    at(16, { below: 0, cards: 16 }),
  ],
  [
    "the lines under a title with no <header> as part of it",
    `<main><h1>Map</h1><p>Where she has been.</p><p>And where next.</p><div class="card" style="margin-top: 24px">A</div></main>`,
    at(16, { below: 24 }),
  ],
  [
    "a button under a title, not one of its lines",
    `<main><h1>Home</h1><p>What it is.</p><p style="margin-top: 20px"><a href="/" style="display: block">Start</a></p></main>`,
    at(16, { below: 20 }),
  ],
  [
    "a line in a box of its own as one of the title's",
    `<main><h1>Care</h1><div><p style="margin-top: 20px">What he does.</p></div><div class="card" style="margin-top: 24px">A</div></main>`,
    at(16, { below: 24 }),
  ],
  [
    "a paragraph as far away as the next thing should be",
    `<main><h1>Rules</h1><p style="margin-top: 24px">Three to six players.</p><p>One night.</p></main>`,
    at(16, { below: 24 }),
  ],
  [
    "a big number by its line, not its font's own height",
    `<main><h1>Gone</h1><div style="margin-top: 24px; font-size: 60px; line-height: 1">Day <span>012</span></div></main>`,
    at(16, { below: 24 }),
  ],
  [
    "the gap in the panel a title is in",
    `<main><div style="padding: 8px; background: #dde"><h1>Sign in</h1><p>With a link.</p><div class="card" style="margin-top: 12px">A</div></div></main>`,
    at(24, { below: 12 }),
  ],
  [
    "a band drawn round the title, not the words in it",
    `<main><header style="padding: 20px; margin-bottom: 24px; background: #dde"><h1>Play</h1></header><p>Three to six players.</p></main>`,
    at(16, { below: 24 }),
  ],
  [
    "what's under the title, not nearer in another column",
    `<main style="display: flex"><div style="flex: 1"><h1>Play</h1><div class="card" style="margin-top: 24px">A</div></div><p style="flex: 1; padding-top: 60px">How to play</p></main>`,
    at(16, { below: 24 }),
  ],
];

test.describe("page spacing", () => {
  for (const [name, body, spacing] of SPACING)
    test(`measures ${name}`, async ({ page }) => {
      await page.setContent(`<!doctype html>${BASE}<body>${body}</body>`);
      expect(await spacingOf(page)).toEqual(spacing);
    });
});

/** A page in crew's frame (_crew-layout.scss, in short), with these parts. */
const FRAMED = ({
  body = "",
  main = 'class="container" style="padding-top: 24px"',
  nav = 'class="container"',
  bar = "height: 61px",
  foot = "height: 61px",
}) => `<!doctype html><style>
  :root { --crew-page-width: standard; }
  * { box-sizing: border-box; margin: 0; }
  body { font: 14px/1.6 sans-serif; background: #f3f4f6; }
  h1 { font-size: 30px; }
  .container { width: 100%; margin: 0 auto; padding: 0 12px; }
  @media (min-width: 576px) { .container { max-width: 540px; } }
  @media (min-width: 768px) { .container { max-width: 720px; } h1 { font-size: 36px; } }
  @media (min-width: 992px) { .container { max-width: none; padding: 0 48px; } }
  @media (min-width: 1400px) { .container { max-width: min(1600px, 100% - 192px); } }
  .card { background: #fff; border: 1px solid #ccc; }
  @media (min-height: 480px) { .navbar { position: sticky; top: 0; } }
</style><nav id="site-header" class="navbar" style="${bar}"><div ${nav}>Site</div></nav>
<main ${main}>${body}</main>
<footer id="site-footer" style="${foot}"><div class="container">© Site</div></footer>`;

/** A title and its line, and this far to what's next. */
const TITLED = (gap: number) =>
  `<h1>Bills</h1><p style="margin-bottom: ${gap}px">What the page is for.</p>`;
const PAGE = TITLED(24);
/** One that scrolls, on every screen. */
const LONG = `${PAGE}<div style="height: 3000px"></div>`;

/** Pages off the frame in one way, and what must be said of each. */
const OFF_FRAME: [string, Parameters<typeof FRAMED>[0], RegExp][] = [
  [
    "a page indented inside its margins",
    { body: `<div style="padding: 0 16px">${PAGE}</div>` },
    /^the content starts 16px inside the page's left edge \(\d+px, not \d+px\): h1 "Bills"$/,
  ],
  [
    "a column narrower than the page",
    { body: `<div style="width: 60%; margin: 0 auto">${PAGE}</div>` },
    /^the content ends \d+px inside the page's right edge/,
  ],
  [
    "a card sticking out of the page",
    { body: `${PAGE}<div class="card" style="margin-right: -8px">A</div>` },
    /^the content ends 8px outside the page's right edge .*: div\.card "A"$/,
  ],
  [
    "a title 8px lower",
    { body: `<div style="padding-top: 8px">${PAGE}</div>` },
    /^the space above the content is 32px, not 24px: h1 "Bills"$/,
  ],
  [
    "a card too close to the title",
    { body: `${TITLED(16)}<div class="card">A</div>` },
    /^the gap under the title is 16px, not 24px$/,
  ],
  [
    "a header off the page's edges",
    { body: PAGE, nav: 'class="container" style="padding: 0 30px"' },
    /^the header starts \d+px (inside|outside) the page's left edge/,
  ],
  [
    "a shorter header",
    { body: PAGE, bar: "height: 55px" },
    /^the header is 55px tall, not 61px/,
  ],
  [
    "a header that leaves, or stays where there's no room for it",
    {
      body: `<style>.navbar { position: static !important; } @media (max-height: 479px) { .navbar { position: sticky !important; top: 0; } }</style>${LONG}`,
    },
    /^the header (scrolls away with the page; 61px of it should stay on screen|stays on a screen only \d+px tall; it should scroll away)$/,
  ],
  [
    "a bigger title",
    { body: `<style>h1 { font-size: 48px; }</style>${PAGE}` },
    /^the title is 48px, not (30|36)px$/,
  ],
  [
    "a title with bigger words in it",
    { body: `<style>h1 b { font-size: 48px; }</style><h1><b>Bills</b></h1>` },
    /^the title is 48px, not (30|36)px$/,
  ],
  [
    "a page with no title on show",
    { body: `<h1 style="visibility: hidden">Bills</h1><p>What it's for.</p>` },
    /^the page has no title$/,
  ],
  [
    "bigger body text",
    { body: `<style>body { font-size: 15px; }</style>${PAGE}` },
    /^body text is 15px on 24px lines, not 14px on 22\.4px$/,
  ],
  ["a blank page", {}, /^nothing shows in <main>$/],
];

/** Pages in the frame, whatever they're made of. */
const IN_FRAME: [string, Parameters<typeof FRAMED>[0]][] = [
  ["a title and a line", { body: PAGE }],
  ["a long page, its header staying", { body: LONG }],
  [
    "a phone's header of two rows, the links' staying",
    {
      body: `<style>@media (max-width: 767.98px) { .navbar { height: 105px !important; top: -52px !important; } }</style>${LONG}`,
    },
  ],
  [
    "a title with a small word in it",
    {
      body: `<h1 style="margin-bottom: 24px">Bills <small style="font-size: 14px">new</small></h1><p>What the page is for.</p>`,
    },
  ],
  [
    "a grid whose row sticks out by its gutters",
    {
      body: `${PAGE}<div style="display: flex; margin: 0 -12px"><div style="flex: 1; padding: 0 12px"><div class="card">A</div></div></div>`,
    },
  ],
  [
    "a toolbar in the page's own colour, wider than the page",
    {
      body: `${PAGE}<div style="margin: 0 -12px; padding: 0 12px; background: rgba(243, 244, 246, 0.85)"><p>Filters</p></div>`,
    },
  ],
  [
    "a row of chips that scrolls to the screen's edge",
    {
      body: `${PAGE}<div style="display: flex; gap: 8px; margin: 0 -12px; padding: 0 12px; overflow-x: auto">${'<a href="/" style="flex: 0 0 30%; border: 1px solid #888">A chip</a>'.repeat(9)}</div>`,
    },
  ],
  [
    "a quiet button whose words line up",
    {
      body: `<a href="/" style="display: inline-block; margin-left: -8px; padding: 0 8px">Back</a>${PAGE}`,
    },
  ],
  [
    "a hero across the window",
    {
      main: "",
      body: `<section style="background: #dde; padding-top: 24px"><div class="container">${PAGE}</div></section>`,
    },
  ],
];

/** What's said of a framed page with these parts. */
const problemsOn = async (page: Page, parts: Parameters<typeof FRAMED>[0]) => {
  await page.setContent(FRAMED(parts));
  const frame = await frameOf(page, await spacingOf(page));
  return frameProblems(frame).map(({ what }) => what);
};

test.describe("page frame", () => {
  for (const [name, parts, problem] of OFF_FRAME)
    test(`finds ${name}`, async ({ page }) => {
      expect(await problemsOn(page, parts)).toContainEqual(
        expect.stringMatching(problem),
      );
    });
  for (const [name, parts] of IN_FRAME)
    test(`passes ${name}`, async ({ page }) => {
      expect(await problemsOn(page, parts)).toEqual([]);
    });
});

/** Four cards in two rows of a grid, each this tall. */
const GRID = (...heights: number[]) =>
  `<main><div style="display: grid; grid-template-columns: 100px 100px; align-items: start; gap: 16px">${heights
    .map((height) => `<div class="card" style="height: ${height}px">A</div>`)
    .join("")}</div></main>`;

/** What the UI audit finds of this kind on a page. */
const auditOn = async (page: Page, html: string, kind: Issue["category"]) => {
  await page.setContent(html);
  const { issues } = await auditPage(page, {
    screen: "page",
    route: "/a-page",
    device: "any",
  });
  return issues
    .filter(({ category }) => category === kind)
    .map(({ what }) => what);
};

test.describe("the UI audit's frame", () => {
  test("finds a page indented inside its margins", async ({ page }) => {
    const [, parts, problem] = OFF_FRAME[0] ?? ["", {}, /./];
    expect(await auditOn(page, FRAMED(parts), "layout")).toContainEqual(
      expect.stringMatching(problem),
    );
  });
  test("passes one in the frame", async ({ page }) => {
    expect(await auditOn(page, FRAMED({ body: PAGE }), "layout")).toEqual([]);
  });
});

/** Pages the audit tabs through, and what it must say of each. */
const KEY_FAULTS: [string, string, RegExp][] = [
  [
    "a button with a shadow and no ring",
    `<style>.flat { outline: none !important; box-shadow: 0 1px 2px #888; }</style><button class="flat">Save</button><button>Next</button>`,
    /^no visible focus ring on "Save"$/,
  ],
  [
    "a stop on something invisible",
    `<button style="opacity: 0">Ghost</button><button>Next</button>`,
    /^focus lands on an invisible control \("Ghost"\)$/,
  ],
  [
    "a control that loses the focus",
    `<button>One</button><button onfocus="this.blur()">Two</button><button>Three</button>`,
    /^Tab 2 loses the focus after "One"/,
  ],
];

/** Pages a keyboard gets through, however the ring is drawn. */
const KEY_PASSES: [string, string][] = [
  ["the end of the page", "<button>Save</button><button>Cancel</button>"],
  ["a page with nothing to tab to", "<p>Only words.</p>"],
  [
    "a ring on a box laid over the card",
    `<style>.over { position: relative; } .over::after { content: ""; position: absolute; inset: 0; } .over:focus-visible { outline: none; } .over:focus-visible::after { outline: 2px solid blue; }</style><button class="over">Open</button><button>Next</button>`,
  ],
  [
    "a ring on the card round it",
    `<style>.card { box-shadow: 0 1px 2px #888; } .card button:focus-visible { outline: none; } .card:has(button:focus-visible) { box-shadow: 0 0 0 4px blue; }</style><div class="card"><button>Open</button></div><button>Next</button>`,
  ],
  [
    "a hidden box whose label shows the ring",
    `<style>input { position: absolute; opacity: 0; } input:focus-visible + label { outline: 2px solid blue; }</style><input type="checkbox" id="a"><label for="a">Snacks</label><button>Next</button>`,
  ],
  [
    "a date's day, month and year",
    `<input type="date" aria-label="Day"><button>Next</button>`,
  ],
];

/** What the UI audit's keyboard pass says of a page. */
async function keysOn(page: Page, body: string) {
  await page.setContent(`<!doctype html>${BASE}<body>${body}</body>`);
  const issues = await keyboardIssues(page, "page");
  return issues.map(({ what }) => what);
}

test.describe("the UI audit's keyboard pass", () => {
  for (const [name, body, issue] of KEY_FAULTS)
    test(`finds ${name}`, async ({ page, browserName }) => {
      test.skip(
        browserName === "webkit" && name.includes("loses the focus"),
        "WebKit starts at the top again, as after the last control",
      );
      expect(await keysOn(page, body)).toEqual([expect.stringMatching(issue)]);
    });
  for (const [name, body] of KEY_PASSES)
    test(`passes ${name}`, async ({ page }) => {
      expect(await keysOn(page, body)).toEqual([]);
    });
});

/** What the UI audit says of the card heights on a page. */
const heightsOn = (page: Page, body: string) =>
  auditOn(page, `<!doctype html>${BASE}<body>${body}</body>`, "grid");

test.describe("card heights", () => {
  test("finds a short card beside a tall one", async ({ page }) => {
    expect(await heightsOn(page, GRID(90, 90, 90, 150))).toEqual([
      "cards side by side are 90px to 150px tall; a row's cards should match",
    ]);
  });
  test("leaves a second row taller than the first", async ({ page }) => {
    expect(await heightsOn(page, GRID(90, 90, 150, 150))).toEqual([]);
  });
});
