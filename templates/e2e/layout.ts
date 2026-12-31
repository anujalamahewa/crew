// The layout of a page, as element boxes, kept beside its screenshot. A
// screenshot counts as changed when more than 1% of its pixels differ, which
// hides a small but real move (a 2px misalignment, a field 4px narrower). The
// boxes catch those: the same page's boxes are compared after every run, and
// a box that moved by more than TOLERANCE is a layout change even when the
// pixels say no.
// Beside the boxes, `alignment` lists what looks out of line on the page as it
// is now (alignmentOf): controls in one row of different heights, edges a few
// pixels apart that were likely meant to line up, an element sticking out of
// its parent. They are notes for the screenshots agent, never compared and
// never failing a test, so it can find them without opening every image.
// `spacing` is where the title is and the gaps round it and between cards,
// compared with the other pages' at the end of the run (e2e/spacing.ts), not
// with this page's last one. `frame` is where the page's edges and bars are,
// held against crew's own numbers (e2e/frame.ts).
// Shared baseline from crew's templates: don't edit per project.

import type { Page } from "@playwright/test";
import { type Frame, frameOf } from "./frame";
import { type Spacing, spacingOf } from "./spacing";

/** A box in page coordinates (scroll included), in CSS pixels. */
export type Box = { x: number; y: number; w: number; h: number };

/** The boxes of one kind of element on a page. */
export type Layout = {
  /** Stable element kinds, then the list kinds (skipped on data screens). */
  boxes: Record<string, Box[]>;
  /** Whether this is a live-data screen (its rows change every run). */
  data: boolean;
  /** What looks out of line now (alignmentOf); not compared. */
  alignment?: string[];
  /** To compare across pages; null when no title is shown. */
  spacing?: Spacing | null;
  /** A page's edges and bars (e2e/frame.ts); null for a popup. */
  frame?: Frame | null;
  /** What was wrong with it in its last run; empty: nothing. */
  problems?: string[];
  /** The outline style the screenshot was taken with (e2e/screenshots.ts). */
  outlines?: number;
};

/**
 * A box that moves or resizes by more than this many CSS pixels is a layout
 * change. One pixel is rounding and scrollbar noise.
 */
export const TOLERANCE = 2;

/**
 * Element kinds whose boxes are compared. The first group is stable on every
 * page (the frame); the second moves with data, so it's left out of a data
 * screen's comparison.
 */
const STABLE = ["main", "main header", "main h1", "nav", "footer", "main > *"];
const LIST = [
  ".card",
  ".btn",
  '[role="tablist"]',
  "main .row",
  "main table",
  "main form",
  ".badge",
  ".alert",
  '[role="dialog"]',
  ".modal-content",
];
const LIMIT = 12;

/**
 * Edges further apart than TOLERANCE but no more than this were likely meant
 * to line up: a near miss. Further apart is taken as on purpose.
 */
const NEAR_MISS = 8;
/** The most alignment notes kept for a page, top to bottom. */
const NOTES_LIMIT = 40;
/** What counts as a control: compared for height in a row. */
const CONTROLS = [
  "button",
  "a.btn",
  'input:not([type="hidden"], [type="checkbox"], [type="radio"])',
  "select",
  "textarea",
  '[role="tab"]',
].join(", ");

/**
 * What looks out of line on the page now, as sentences with each place's
 * position (CSS pixels from the page's top left; a phone screenshot is 3
 * device pixels to one):
 * - controls in one row (a flex or grid line) of different heights, or not on
 *   one line;
 * - neighbours in a row whose tops, centres and bottoms all miss each other by
 *   a few pixels (not an icon or bullet under half its neighbour's height,
 *   which lines up with a line of text), or in a column whose lefts, centres
 *   and rights do;
 * - an element sticking out of its parent's sides (not one placed on
 *   purpose: absolute, fixed, sticky or a negative margin; nor one inside a
 *   box that scrolls or clips sideways, like a row of chips).
 * The same note in many places (every row of a list) is kept once, counted.
 */
export async function alignmentOf(page: Page): Promise<string[]> {
  return page.evaluate(
    ({ tolerance, near, limit, controls }) => {
      type Rect = { x: number; y: number; w: number; h: number };
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const rectOf = (el: Element): Rect => {
        const r = el.getBoundingClientRect();
        return {
          x: r.x + window.scrollX,
          y: r.y + window.scrollY,
          w: r.width,
          h: r.height,
        };
      };
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 1 &&
          r.height > 1 &&
          s.visibility !== "hidden" &&
          s.display !== "none" &&
          s.opacity !== "0"
        );
      };
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const placed = (el: Element) => {
        const s = getComputedStyle(el);
        return (
          ["absolute", "fixed", "sticky"].includes(s.position) ||
          Number.parseFloat(s.marginLeft) < 0 ||
          Number.parseFloat(s.marginRight) < 0
        );
      };
      // An element as a reader finds it: tag, id or two classes, its words.
      // Without the words, it's the key that merges the same note in many places.
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const nameOf = (el: Element, withWords: boolean) => {
        const id = el.id ? `#${el.id}` : "";
        const classes = id
          ? ""
          : [...el.classList]
              .slice(0, 2)
              .map((c) => `.${c}`)
              .join("");
        if (!withWords) return `${el.tagName.toLowerCase()}${id}${classes}`;
        const words = (
          el.getAttribute("aria-label") ??
          (el as HTMLElement).innerText ??
          el.getAttribute("placeholder") ??
          ""
        )
          .replace(/\s+/g, " ")
          .trim();
        const text = words
          ? ` "${words.length > 24 ? `${words.slice(0, 23)}…` : words}"`
          : "";
        return `${el.tagName.toLowerCase()}${id}${classes}${text}`;
      };
      const round = Math.round;
      const at = (r: Rect) => `${round(r.x)},${round(r.y)}`;
      /** The smallest of the gaps, and the edge it's at. */
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const closest = (gaps: [string, number][]) =>
        gaps.reduce((a, b) => (b[1] < a[1] ? b : a));

      type Named = (el: Element) => string;
      const notes = new Map<
        string,
        { what: string; y: number; where: string; count: number }
      >();
      /** A note, written with each element's name (nameOf with or without words). */
      const note = (write: (name: Named) => string, r: Rect) => {
        const key = write((el) => nameOf(el, false));
        const seen = notes.get(key);
        if (seen) seen.count++;
        else
          notes.set(key, {
            what: write((el) => nameOf(el, true)),
            y: r.y,
            where: at(r),
            count: 1,
          });
      };

      for (const parent of document.body.querySelectorAll("*")) {
        if (!shown(parent) || !parent.children.length) continue;
        const items = [...parent.children].filter(
          (el) =>
            shown(el) &&
            !placed(el) &&
            getComputedStyle(el).display !== "inline",
        );
        if (!items.length) continue;
        const display = getComputedStyle(parent).display;
        const laidOut = /flex|grid/.test(display);

        // Lines: items whose heights overlap by half the smaller one.
        const lines: Element[][] = [];
        for (const el of items) {
          const r = rectOf(el);
          const line = lines.find((l) => {
            const first = l[0];
            if (!first) return false;
            const f = rectOf(first);
            const overlap = Math.min(f.y + f.h, r.y + r.h) - Math.max(f.y, r.y);
            return overlap > Math.min(f.h, r.h) / 2;
          });
          if (line) line.push(el);
          else lines.push([el]);
        }

        for (const line of lines) {
          if (line.length < 2) continue;
          if (laidOut) {
            const found = line
              .map((el) =>
                el.matches(controls)
                  ? el
                  : el.querySelectorAll(controls).length === 1
                    ? el.querySelector(controls)
                    : null,
              )
              .filter((el): el is Element => !!el && shown(el));
            if (found.length >= 2) {
              const rects = found.map(rectOf);
              const heights = rects.map((r) => round(r.h));
              const low = Math.min(...heights);
              const high = Math.max(...heights);
              const first = rects[0] as Rect;
              if (high - low > tolerance)
                note(
                  (name) =>
                    `controls in one row are ${low}px to ${high}px tall: ${found.map(name).join(", ")}`,
                  first,
                );
              else {
                const tops = rects.map((r) => round(r.y));
                const spread = Math.max(...tops) - Math.min(...tops);
                if (spread > tolerance)
                  note(
                    (name) =>
                      `controls in one row are ${spread}px off one line: ${found.map(name).join(", ")}`,
                    first,
                  );
              }
            }
          }
          for (let i = 1; i < line.length; i++) {
            const a = line[i - 1] as Element;
            const b = line[i] as Element;
            const ra = rectOf(a);
            const rb = rectOf(b);
            // An icon or bullet beside text lines up with its first line, not
            // the text's box: one under half the other's height isn't compared.
            if (Math.min(ra.h, rb.h) < Math.max(ra.h, rb.h) / 2) continue;
            const [edge, gap] = closest([
              ["tops", Math.abs(ra.y - rb.y)],
              ["centres", Math.abs(ra.y + ra.h / 2 - (rb.y + rb.h / 2))],
              ["bottoms", Math.abs(ra.y + ra.h - (rb.y + rb.h))],
            ]);
            if (round(gap) > tolerance && round(gap) <= near)
              note(
                (name) =>
                  `side by side, ${name(a)} and ${name(b)} miss lining up by ${round(gap)}px (${edge})`,
                ra,
              );
          }
        }

        // A column: neighbours one above the other, in a block or a column.
        if (!laidOut || /column/.test(getComputedStyle(parent).flexDirection)) {
          for (let i = 1; i < items.length; i++) {
            const a = items[i - 1] as Element;
            const b = items[i] as Element;
            const ra = rectOf(a);
            const rb = rectOf(b);
            if (rb.y < ra.y + ra.h - tolerance) continue;
            const [edge, gap] = closest([
              ["lefts", Math.abs(ra.x - rb.x)],
              ["centres", Math.abs(ra.x + ra.w / 2 - (rb.x + rb.w / 2))],
              ["rights", Math.abs(ra.x + ra.w - (rb.x + rb.w))],
            ]);
            if (round(gap) > tolerance && round(gap) <= near)
              note(
                (name) =>
                  `one above the other, ${name(a)} and ${name(b)} miss lining up by ${round(gap)}px (${edge})`,
                ra,
              );
          }
        }

        // Sticking out of the parent's sides, unless the parent or one around
        // it scrolls or clips sideways (a row of chips or tabs that scrolls on
        // a phone is made that way on purpose).
        let held = false;
        for (
          let el: Element | null = parent;
          el && el !== document.body;
          el = el.parentElement
        )
          if (getComputedStyle(el).overflowX !== "visible") {
            held = true;
            break;
          }
        if (held || parent === document.body) continue;
        const rp = rectOf(parent);
        for (const el of items) {
          const r = rectOf(el);
          const left = rp.x - r.x;
          const right = r.x + r.w - (rp.x + rp.w);
          const out = Math.max(left, right);
          if (out > tolerance)
            note(
              (name) =>
                `${name(el)} sticks out of ${name(parent)} by ${round(out)}px on the ${left > right ? "left" : "right"}`,
              r,
            );
        }
      }

      return [...notes.values()]
        .toSorted((a, b) => a.y - b.y)
        .slice(0, limit)
        .map(
          ({ what, where, count }) =>
            `${what}, at ${where}${count > 1 ? ` (and ${count - 1} more like it)` : ""}`,
        );
    },
    {
      tolerance: TOLERANCE,
      near: NEAR_MISS,
      limit: NOTES_LIMIT,
      controls: CONTROLS,
    },
  );
}

/** The layout of a page scrolled to its top, or of the screen a popup is on. */
export async function layoutOf(
  page: Page,
  { data = false, popup = false } = {},
): Promise<Layout> {
  const boxes = await page.evaluate(
    ({ stable, list, limit }) => {
      const out: Record<
        string,
        { x: number; y: number; w: number; h: number }[]
      > = {};
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return (
          r.width > 1 &&
          r.height > 1 &&
          s.visibility !== "hidden" &&
          s.display !== "none" &&
          s.opacity !== "0"
        );
      };
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return {
          x: Math.round(r.x + window.scrollX),
          y: Math.round(r.y + window.scrollY),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      };
      for (const selector of [...stable, ...list]) {
        const found = [...document.querySelectorAll(selector)]
          .filter(shown)
          .slice(0, limit);
        if (found.length) out[selector] = found.map(box);
      }
      return out;
    },
    { stable: STABLE, list: data ? [] : LIST, limit: LIMIT },
  );
  const spacing = await spacingOf(page);
  return {
    boxes,
    data,
    alignment: await alignmentOf(page),
    spacing,
    frame: popup ? null : await frameOf(page, spacing),
  };
}

/** One box change, as a sentence the screenshots agent can report. */
const describe = (selector: string, index: number, a: Box, b: Box) => {
  const resized = a.w !== b.w || a.h !== b.h;
  const parts = [
    `${selector}[${index}] ${resized ? "resized" : "moved"}`,
    `${a.w}×${a.h} at ${a.x},${a.y} → ${b.w}×${b.h} at ${b.x},${b.y}`,
  ];
  return parts.join(": ");
};

/** What the layout at latest changed, compared with the kept one. */
export function compareLayouts(
  kept: Layout,
  latest: Layout,
): { changed: boolean; differences: string[] } {
  const differences: string[] = [];
  for (const selector of new Set([
    ...Object.keys(kept.boxes),
    ...Object.keys(latest.boxes),
  ])) {
    const a = kept.boxes[selector] ?? [];
    const b = latest.boxes[selector] ?? [];
    if (a.length !== b.length)
      differences.push(`${selector}: ${a.length} → ${b.length} elements`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      const one = a[i] ?? { x: 0, y: 0, w: 0, h: 0 };
      const two = b[i] ?? { x: 0, y: 0, w: 0, h: 0 };
      if (
        Math.abs(one.x - two.x) > TOLERANCE ||
        Math.abs(one.y - two.y) > TOLERANCE ||
        Math.abs(one.w - two.w) > TOLERANCE ||
        Math.abs(one.h - two.h) > TOLERANCE
      )
        differences.push(describe(selector, i, one, two));
    }
  }
  return { changed: differences.length > 0, differences };
}
