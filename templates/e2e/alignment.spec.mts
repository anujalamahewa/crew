// The alignment notes (alignmentOf in e2e/layout.ts) against small pages
// with a known fault, and against layouts made that way on purpose that must
// stay quiet. A run where every page has no notes means something only if
// these pass: a fault here that stops being found is a rule that broke.
// The pages are set in the browser (no server, no data), so each test takes
// milliseconds, on every device: WebKit for the phones and iPads, Chromium
// for the desktop. A page's spacing (spacingOf in e2e/spacing.ts), which the run
// compares across pages, is tested the same way.
// Shared baseline from crew's templates: don't edit per project.

import { expect, type Page, test } from "@playwright/test";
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
];

test.describe("page spacing", () => {
  for (const [name, body, spacing] of SPACING)
    test(`measures ${name}`, async ({ page }) => {
      await page.setContent(`<!doctype html>${BASE}<body>${body}</body>`);
      expect(await spacingOf(page)).toEqual(spacing);
    });
});
