// What every page and popup must pass, beyond its screenshot (which is only
// reviewed, never fails a test): no errors, no sideways scrolling, buttons
// big enough to tap, images that load and are the shape their CSS asks for,
// cards in a row of equal heights, and a popup that fits on the screen.
// Each check returns a list of problems, empty when all is well, so a test
// shows every problem at once, and `marks`: where they are on the page, for
// the picture of it (e2e/failures.ts).
// Shared baseline from crew's templates: don't edit per project.

import type { Locator, Page } from "@playwright/test";
import type { Box } from "./layout";

/**
 * A link's prefetch of a page's data (/family/__next.family.people.__PAGE__.txt).
 * A build on Windows writes those files as __next.family/people/__PAGE__.txt,
 * so they 404 locally there; the deployed build (Linux) has them.
 */
const windowsPrefetch = (url: string) =>
  process.platform === "win32" && new URL(url).pathname.includes("/__next.");

/**
 * Collects the page's console errors, uncaught exceptions and failed
 * requests (4xx, 5xx) from now on, except a request to `expected` (an API
 * that fails on purpose there; the page shows the error).
 */
export function watchErrors(page: Page, expected?: string): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    // Failed requests are reported below, with their URL.
    if (msg.type() === "error" && !msg.text().startsWith("Failed to load"))
      errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`uncaught: ${err.message}`));
  page.on("response", (res) => {
    if (
      res.status() >= 400 &&
      !windowsPrefetch(res.url()) &&
      new URL(res.url()).pathname !== expected
    )
      errors.push(`${res.status()} ${res.url()}`);
  });
  return errors;
}

/**
 * The smallest tap target, in CSS pixels, either way: WCAG 2.2's minimum
 * (2.5.8). Apple's 44 is the aim; see TAP_AIM.
 */
const TAP_MIN = 24;
/** Smaller than this either way is noted (not failed): Apple's 44 points. */
export const TAP_AIM = 44;

/** Things to tap (a checkbox or radio with its <label>s). */
const TAPPABLE =
  'button, a[href], [role="button"], [role="tab"], [role="link"], summary, select, input[type="checkbox"], input[type="radio"]';

/**
 * Starts every lazy image loading (as if scrolled to), then waits up to 10 s
 * for every image to finish (bank logos come from the banks' own sites).
 * Not by scrolling: a busy browser slows each step's timer to a crawl.
 */
export async function loadImages(page: Page) {
  await page.evaluate(() => {
    for (const img of document.images) img.loading = "eager";
  });
  await page
    .waitForFunction(() => [...document.images].every((img) => img.complete), {
      timeout: 10_000,
    })
    .catch(() => undefined); // reported by imageProblems() as slow
}

/**
 * Images on the page that didn't load (call loadImages() first). A broken one
 * still on screen shows a broken-image icon: a problem. One from another site
 * (a bank's logo) still loading after 10 s is only noted in `slow`: that
 * site is slow, and the page shows it when it comes. A page may swap an image
 * that fails for something else (a merchant's letter for a bank's logo) in
 * its error handler: it gets up to 3 s to do so before a broken one counts.
 */
export async function imageProblems(
  page: Page,
): Promise<{ problems: string[]; slow: string[]; marks: Box[] }> {
  await page
    .waitForFunction(
      () =>
        [...document.images].every(
          (img) =>
            img.getClientRects().length === 0 ||
            img.naturalWidth > 0 ||
            !img.complete,
        ),
      { timeout: 3_000 },
    )
    .catch(() => undefined); // still broken: reported below
  return page.evaluate(() => {
    const problems: string[] = [];
    const slow: string[] = [];
    const marks: { x: number; y: number; w: number; h: number }[] = [];
    for (const img of document.images) {
      if (img.getClientRects().length === 0 || img.naturalWidth > 0) continue;
      const src = img.currentSrc || img.src;
      if (img.complete) problems.push(`image broken: ${src}`);
      else if (new URL(src).origin === location.origin)
        problems.push(`image not loaded after 10 s: ${src}`);
      else {
        slow.push(src);
        continue;
      }
      const r = img.getBoundingClientRect();
      marks.push({
        x: r.x + window.scrollX,
        y: r.y + window.scrollY,
        w: r.width,
        h: r.height,
      });
    }
    return { problems, slow, marks };
  });
}

/**
 * Layout problems on the page, or only inside `within` (a popup): the page
 * scrolls sideways, a tap target is smaller than TAP_MIN, an image isn't the
 * shape its CSS aspect-ratio asks for, or a grid row of equal columns has one
 * card over 1.5 times another's height. Targets under TAP_AIM go to `small`
 * (noted, not failed).
 */
export async function layoutProblems(
  page: Page,
  within?: Locator,
): Promise<{ problems: string[]; small: string[]; marks: Box[] }> {
  const scope = within ? await within.elementHandle() : null;
  return page.evaluate(
    ({ inside, tappable, min, aim }) => {
      const problems: string[] = [];
      const small: string[] = [];
      const marks: { x: number; y: number; w: number; h: number }[] = [];
      const mark = (el: Element) => {
        const r = el.getBoundingClientRect();
        marks.push({
          x: r.x + window.scrollX,
          y: r.y + window.scrollY,
          w: r.width,
          h: r.height,
        });
      };
      const screen = document.documentElement.clientWidth;
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const describe = (el: Element) => {
        const name =
          el.getAttribute("aria-label") ??
          el.getAttribute("title") ??
          el.textContent?.trim().replace(/\s+/g, " ").slice(0, 40) ??
          "";
        const cls =
          typeof el.className === "string" && el.className.trim()
            ? `.${el.className.trim().split(/\s+/).slice(0, 3).join(".")}`
            : "";
        return `<${el.tagName.toLowerCase()}${cls}> "${name}"`;
      };
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) return false; // .visually-hidden
        const s = getComputedStyle(el);
        return s.visibility !== "hidden" && s.opacity !== "0";
      };

      // The page is wider than the screen: show the outermost elements that
      // reach past its edge, outside anything that scrolls or clips them. An
      // absolute element (.visually-hidden too) is clipped only by its
      // containing block and what's around it, so it can escape a scroll box
      // that isn't positioned. Fixed elements don't widen the page.
      if (!inside && document.documentElement.scrollWidth > screen + 1) {
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
        const clipped = (el: HTMLElement) => {
          const absolute = getComputedStyle(el).position === "absolute";
          for (
            let p = absolute ? el.offsetParent : el.parentElement;
            p && p !== document.body;
            p = p.parentElement
          )
            if (getComputedStyle(p).overflowX !== "visible") return true;
          return false;
        };
        const wide = [
          ...document.body.querySelectorAll<HTMLElement>("*"),
        ].filter(
          (el) =>
            el.getBoundingClientRect().right > screen + 1 &&
            getComputedStyle(el).position !== "fixed" &&
            !clipped(el),
        );
        const outer = wide.filter(
          (el) => !wide.some((o) => o !== el && o.contains(el)),
        );
        for (const el of outer.slice(0, 3)) mark(el);
        problems.push(
          `scrolls sideways: ${document.documentElement.scrollWidth}px wide on a ${screen}px screen${outer
            .slice(0, 3)
            .map(
              (el) =>
                `\n    ${describe(el)} reaches ${Math.round(el.getBoundingClientRect().right)}px`,
            )
            .join("")}`,
        );
      }

      for (const el of (inside ?? document.body).querySelectorAll(tappable)) {
        // A checkbox or radio is tapped on the box or its label: measure
        // both together (a whole list row, a switch and its words).
        const parts = [
          el,
          ...(el instanceof HTMLInputElement ? [...(el.labels ?? [])] : []),
        ].filter(shown);
        const first = parts.at(-1);
        if (!first) continue;
        if (parts.length === 1) {
          // A link in a sentence (WCAG's inline exception), or one stretched
          // over its card (the card is the target).
          if (getComputedStyle(first).display === "inline") continue;
          if (first.classList.contains("stretched-link")) continue;
        }
        const rects = parts.map((part) => part.getBoundingClientRect());
        const r = {
          width:
            Math.max(...rects.map((x) => x.right)) -
            Math.min(...rects.map((x) => x.left)),
          height:
            Math.max(...rects.map((x) => x.bottom)) -
            Math.min(...rects.map((x) => x.top)),
        };
        const size = `${Math.round(r.width)}×${Math.round(r.height)}`;
        if (r.width < min || r.height < min) {
          mark(first);
          problems.push(
            `too small to tap (${size}, under ${min}): ${describe(first)}`,
          );
        } else if (r.width < aim || r.height < aim)
          small.push(`${size}: ${describe(first)}`);
      }

      // An image whose CSS asks for a shape (aspect-ratio: 16 / 9) but is
      // drawn another one: its height attribute or a fixed height won (a
      // portrait photo stretching its card).
      for (const img of (inside ?? document.body).querySelectorAll("img")) {
        if (!shown(img)) continue;
        // "auto 1600 / 1200" is only the attributes' hint, not a CSS shape.
        const ratio = getComputedStyle(img).aspectRatio;
        if (ratio.startsWith("auto")) continue;
        const [w, h] = ratio.split("/").map((x) => Number.parseFloat(x));
        if (!w) continue;
        const want = w / (h || 1);
        const r = img.getBoundingClientRect();
        const drawn = r.width / r.height;
        if (Math.abs(drawn / want - 1) > 0.05) {
          mark(img);
          problems.push(
            `image not the shape its CSS asks for (${Math.round(r.width)}×${Math.round(r.height)}, aspect-ratio ${ratio}): ${img.currentSrc || img.src}`,
          );
        }
      }

      // A grid of equal columns (the cards on a list page) where one card is
      // far taller than another in the same row: something in it is the
      // wrong size. Rows are the columns that start at the same top. Only a
      // column that is one card counts: a column holding a list of cards
      // (a timeline beside a calendar) isn't compared by its first item.
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const ownCards = (col: Element) =>
        [...col.querySelectorAll(".card")].filter(
          (card) => !card.parentElement?.closest(".card"),
        );
      for (const grid of (inside ?? document.body).querySelectorAll(".row")) {
        const cols = [...grid.children].filter(
          (col) => shown(col) && ownCards(col).length === 1,
        );
        if (cols.length < 2) continue;
        const widths = cols.map((col) => col.getBoundingClientRect().width);
        if (Math.max(...widths) - Math.min(...widths) > 2) continue;
        const rows = new Map<number, Element[]>();
        for (const col of cols) {
          const card = col.querySelector(".card");
          if (!card) continue;
          const top = Math.round(col.getBoundingClientRect().top);
          rows.set(top, [...(rows.get(top) ?? []), card]);
        }
        for (const cards of rows.values()) {
          if (cards.length < 2) continue;
          const heights = cards.map((el) => el.getBoundingClientRect().height);
          const tall = Math.max(...heights);
          const short = Math.min(...heights);
          if (tall > short * 1.5) {
            for (const card of cards) mark(card);
            problems.push(
              `uneven cards in a row: ${Math.round(tall)}px beside ${Math.round(short)}px in ${describe(grid)}`,
            );
          }
        }
      }

      return { problems, small, marks };
    },
    { inside: scope, tappable: TAPPABLE, min: TAP_MIN, aim: TAP_AIM },
  );
}

/**
 * A popup that doesn't fit: its box reaches past the screen's edges, or its
 * close button or one of its action buttons isn't on screen. A Bootstrap
 * modal's box is its .modal-content and its buttons are in the header and
 * footer; any other popup (a native <dialog>) is its own box, and its buttons
 * are all those outside a part of it that scrolls.
 */
export function popupProblems(dialog: Locator): Promise<string[]> {
  return dialog.evaluate((modal) => {
    const problems: string[] = [];
    const w = document.documentElement.clientWidth;
    const h = window.innerHeight;
    const off = (r: DOMRect) =>
      r.left < -1 || r.top < -1 || r.right > w + 1 || r.bottom > h + 1;
    const content = modal.querySelector(".modal-content");
    const box = content ?? modal;
    if (off(box.getBoundingClientRect())) {
      const r = box.getBoundingClientRect();
      problems.push(
        `popup off screen: ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} on a ${w}×${h} screen`,
      );
    }
    /** Inside a part of the popup that scrolls (its body). */
    const scrolled = (el: Element) => {
      for (let p = el.parentElement; p && p !== modal; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return true;
      }
      return false;
    };
    const buttons = content
      ? modal.querySelectorAll(
          ".modal-header button, .modal-footer button, .modal-footer a[href]",
        )
      : [...modal.querySelectorAll("button, a[href]")].filter(
          (b) => !scrolled(b),
        );
    for (const button of buttons) {
      if (off(button.getBoundingClientRect()))
        problems.push(
          `button off screen: "${button.getAttribute("aria-label") ?? button.textContent?.trim()}"`,
        );
    }
    return problems;
  });
}
