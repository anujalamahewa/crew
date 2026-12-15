// The layout of a page, as element boxes, kept beside its screenshot. A
// screenshot counts as changed when more than 1% of its pixels differ, which
// hides a small but real move (a 2px misalignment, a field 4px narrower). The
// boxes catch those: the same page's boxes are compared after every run, and
// a box that moved by more than TOLERANCE is a layout change even when the
// pixels say no.
// Shared baseline from crew's templates: don't edit per project.

import type { Page } from "@playwright/test";

/** A box in page coordinates (scroll included), in CSS pixels. */
export type Box = { x: number; y: number; w: number; h: number };

/** The boxes of one kind of element on a page. */
export type Layout = {
  /** Stable element kinds, then the list kinds (skipped on data screens). */
  boxes: Record<string, Box[]>;
  /** Whether this is a live-data screen (its rows change every run). */
  data: boolean;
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
const STABLE = [
  "main",
  "main > header",
  "main h1",
  "nav",
  "footer",
  "main > *",
];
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

/** The layout a screenshot is compared with. */
export async function layoutOf(page: Page, data = false): Promise<Layout> {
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
  return { boxes, data };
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
