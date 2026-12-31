// Whether every page is spaced the same: its title (the <h1>) at the same
// height, the same gap under the title, the same gap between cards. The gap
// under the title is crew's own number, so it's part of the frame a page must
// sit in (e2e/frame.ts). The others are compared across the pages of one run: a
// page's screenshot is only compared with its own last one, so a title 8px
// lower than on every other page, or cards 24px apart where the rest have 16px,
// passes run after run: nothing changed. The e2e run does it at the end
// (e2e/global-setup.mts prints what it finds and writes
// e2e-screenshots-latest/spacing.json), and the UI audit does it in its report
// (scripts/ui/checks.ts). That reports, never fails a test. A page that differs
// on purpose says so in FRAME_EXCEPTIONS in e2e/project.ts (the rule "spacing").
// Shared baseline from crew's templates: don't edit per project.

import type { Page } from "@playwright/test";
import type { FrameException, FrameRule } from "./types";

/** A page's spacing, in CSS pixels, and what decides which titles are alike. */
export type Spacing = {
  /** From the top of the page to the <h1>, or to the band it's drawn in. */
  top: number;
  centred: boolean;
  /**
   * The first thing a visitor sees above the title in <main> (a Back button),
   * as tag and classes, or null. An empty box or padding isn't one: it moves
   * the title and shows nothing, which is the fault this looks for.
   */
  above: string | null;
  /**
   * From the bottom of the title, with the lines under it, to the next thing,
   * on the page or in the panel it's in: its <header>, or the <h1> and the
   * paragraphs closer to it than LINE.
   */
  below: number | null;
  /** Why there's no such gap; null when there is. */
  unmeasured: string | null;
  /** The usual gap between two cards, side by side or one above the other. */
  cards: number | null;
};

/** One screen of a run: its name, its route, and its spacing (null: no title). */
export type SpacedScreen = {
  screen: string;
  route: string;
  spacing: Spacing | null;
};

/**
 * A paragraph closer to the title than this is one of its lines. From here on
 * it's what follows the title, 24px away on every page (TITLE_GAP in
 * e2e/frame.ts).
 */
const LINE = 22;

/** Sizes this close, in CSS pixels, are the same (rounding). */
const TOLERANCE = 2;

/** The frame rules a page is excused from (FRAME_EXCEPTIONS): that page only. */
export const excused = (
  route: string,
  exceptions: FrameException[],
): Set<FrameRule> =>
  new Set(
    exceptions
      .filter((exception) => exception.route === route)
      .flatMap((exception) => exception.rules),
  );

/** Measures the page's spacing, or null when it has no title on show. */
export async function spacingOf(page: Page): Promise<Spacing | null> {
  return page.evaluate((lineGap) => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      // Rounded: a zoomed-out WebKit page measures 1px as 1.0000006.
      return (
        Math.round(r.width) > 1 &&
        Math.round(r.height) > 1 &&
        s.visibility !== "hidden" &&
        s.opacity !== "0"
      );
    };
    const h1 = [...document.querySelectorAll("h1")].find(
      (el) => shown(el) && !el.closest('dialog, [role="dialog"]'),
    );
    if (!h1) return null;
    const top = h1.getBoundingClientRect().top;

    const controls = "a, button, input, select, textarea";
    const media = "img, svg, video, canvas, iframe";
    /** The first thing on show above the title inside el, by tag and classes. */
    const firstAbove = (el: Element): string | null => {
      for (const child of el.children) {
        if (child === h1) continue;
        const style = getComputedStyle(child);
        // Taken out of the flow: it doesn't move the title.
        if (["absolute", "fixed"].includes(style.position)) continue;
        if (child.contains(h1) || style.display === "contents") {
          const inside = firstAbove(child);
          if (inside) return inside;
          continue;
        }
        if (!shown(child) || child.getBoundingClientRect().bottom > top + 1)
          continue;
        const control = child.matches(controls)
          ? child
          : child.querySelector(controls);
        const words = (child as HTMLElement).innerText?.trim();
        if (
          !control &&
          !words &&
          !child.matches(media) &&
          !child.querySelector(media)
        )
          continue;
        const thing = control ?? child;
        return [thing.tagName.toLowerCase(), ...thing.classList]
          .slice(0, 3)
          .join(".");
      }
      return null;
    };

    const main = h1.closest("main") ?? document.body;
    const ground = getComputedStyle(document.body).backgroundColor;
    /** A colour's red, green and blue; "" when it can't be seen. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const paint = (colour: string) => {
      const parts = colour.match(/[\d.]+/g) ?? [];
      return parts.length > 3 && Number(parts[3]) === 0
        ? ""
        : parts.slice(0, 3).join();
    };
    /** Whether it's a box you can see (a panel): an edge, or its own ground. */
    const boxed = (el: Element) => {
      const s = getComputedStyle(el);
      return (
        s.backgroundImage !== "none" ||
        !["", paint(ground)].includes(paint(s.backgroundColor)) ||
        (s.borderTopStyle !== "none" &&
          Number.parseFloat(s.borderTopWidth) > 0 &&
          paint(s.borderTopColor) !== "")
      );
    };
    /** On show, and in the flow: not placed over the page. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const placed = (el: Element) => {
      for (let e: Element | null = el; e && e !== main; e = e.parentElement)
        if (["absolute", "fixed"].includes(getComputedStyle(e).position))
          return true;
      return false;
    };

    /** The panel it's in, or the page. */
    const panelOf = (el: Element) => {
      let panel = el.parentElement;
      while (panel && panel !== main && !boxed(panel))
        panel = panel.parentElement;
      return panel;
    };
    /** Whether it has words of its own, not only in what's in it. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const worded = (el: Element) =>
      [...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
      );

    /**
     * Where what it shows starts. An inline element's box is as tall as its
     * font: in a tight line it starts above the line it's on.
     */
    const startOf = (el: Element) => {
      const r = el.getClientRects()[0] ?? el.getBoundingClientRect();
      const s = getComputedStyle(el);
      const line = Number.parseFloat(s.lineHeight);
      return s.display === "inline" && line && !el.matches(media) && !boxed(el)
        ? r.top + (r.height - line) / 2
        : r.top;
    };

    // The gap under the title, on the page or in the panel it's in (a hero, one
    // centred card): to the nearest card or other panel, words, control or
    // picture. Not to a wrapper, whose own edge can be somewhere else (a row's
    // negative margin), nor to what's beside the title or in another column.
    const title = h1.closest("header") ?? h1;
    const around = panelOf(title) ?? main;
    let { left, right, bottom } = title.getBoundingClientRect();
    const nearest = () => {
      let found: { el: Element; gap: number } | null = null;
      for (const el of around.querySelectorAll("*")) {
        // Where it is first: a long page's styles take longer to read.
        const r = el.getBoundingClientRect();
        if (r.bottom <= bottom || (found && r.top - bottom >= found.gap))
          continue;
        if (r.left >= right || r.right <= left || title.contains(el)) continue;
        const thing =
          worded(el) || el.matches(`.card, ${media}, ${controls}`) || boxed(el);
        if (!thing || !shown(el) || placed(el)) continue;
        const gap = startOf(el) - bottom;
        if (gap >= -1 && (!found || gap < found.gap)) found = { el, gap };
      }
      return found;
    };
    let next = nearest();
    // With no <header>, the paragraphs just under the <h1> are the title's own
    // lines, and the gap starts after them.
    if (title === h1)
      while (
        next &&
        next.gap < lineGap &&
        next.el.matches("p") &&
        worded(next.el) &&
        !boxed(next.el)
      ) {
        const line = next.el.getBoundingClientRect();
        left = Math.min(left, line.left);
        right = Math.max(right, line.right);
        bottom = line.bottom;
        next = nearest();
      }
    const below = next && Math.round(next.gap);

    // Each card's gap to the next one beside it and the next one under it.
    // Over 40px is another section, not a gap between cards, and a card in a
    // panel is only compared with the others in it.
    const cards = [...main.querySelectorAll(".card")]
      .filter((el) => !el.parentElement?.closest(".card"))
      .filter((el) => shown(el) && !placed(el))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          left: r.left,
          panel: panelOf(el),
        };
      });
    const gaps = new Map<number, number>();
    for (const a of cards) {
      const others = cards.filter((b) => b.panel === a.panel);
      const beside = others
        .filter((b) => Math.abs(b.top - a.top) <= 2 && b.left >= a.right)
        .map((b) => b.left - a.right);
      const under = others
        .filter((b) => b.top >= a.bottom && b.left < a.right)
        .filter((b) => b.right > a.left)
        .map((b) => b.top - a.bottom);
      for (const found of [beside, under]) {
        const gap = Math.round(Math.min(...found));
        if (gap <= 40) gaps.set(gap, (gaps.get(gap) ?? 0) + 1);
      }
    }
    const [usual] = [...gaps].toSorted((a, b) => b[1] - a[1]);

    // A band drawn round the title is where the title starts for a visitor.
    const start = boxed(title) ? title.getBoundingClientRect().top : top;
    return {
      top: Math.round(start + window.scrollY),
      centred: getComputedStyle(h1).textAlign === "center",
      above: firstAbove(main),
      below,
      unmeasured: below === null ? "nothing under the title" : null,
      cards: usual?.[0] ?? null,
    };
  }, LINE);
}

/** One measurement of one screen. */
type Measured = { page: SpacedScreen; value: number };

/** Those that differ from what most routes have, as sentences. */
function differences(
  measured: Measured[],
  sentence: (
    off: number,
    value: number,
    usual: number,
    peers: string,
  ) => string,
): string[] {
  // A route counts once, however many tabs or queries it has.
  const routesAt = (at: number) =>
    new Set(
      measured
        .filter(({ value }) => Math.abs(value - at) <= TOLERANCE)
        .map(({ page }) => page.route),
    ).size;
  // What most routes share; the smaller one on a tie.
  const [usual] = measured
    .map(({ value }) => value)
    .toSorted((a, b) => routesAt(b) - routesAt(a) || a - b);
  if (usual === undefined) return [];
  const count = routesAt(usual);
  const peers = `${count} other page${count === 1 ? "" : "s"}`;
  return measured
    .filter(({ value }) => Math.abs(value - usual) > TOLERANCE)
    .map(
      ({ page, value }) =>
        `${page.screen} (${page.route}): ${sentence(value - usual, value, usual, peers)}`,
    );
}

/**
 * The screens that aren't spaced as most pages are, as sentences. A title is
 * compared with those like it: with nothing above them, under the same thing
 * (a Back button), or centred. The gap between cards is compared across every
 * page. The gap under the title isn't here: it's a rule of the frame.
 */
export function compareSpacing(screens: SpacedScreen[]): string[] {
  const pages = screens.flatMap((page) =>
    page.spacing ? [{ page, spacing: page.spacing }] : [],
  );

  const titles = new Map<string, { like: string; measured: Measured[] }>();
  for (const { page, spacing } of pages) {
    const like = [
      spacing.centred ? "centred" : "",
      spacing.above ? `under ${spacing.above}` : "",
    ]
      .filter(Boolean)
      .join(", ");
    const group = titles.get(like) ?? { like, measured: [] };
    group.measured.push({ page, value: spacing.top });
    titles.set(like, group);
  }
  const cards = pages.flatMap(({ page, spacing }): Measured[] =>
    spacing.cards === null ? [] : [{ page, value: spacing.cards }],
  );

  return [
    ...[...titles.values()].flatMap(({ like, measured }) =>
      differences(
        measured,
        (off, value, usual, peers) =>
          `the title is ${Math.abs(off)}px ${off > 0 ? "lower" : "higher"} than on ${peers}${like ? ` with one ${like}` : ""} (${value}px from the top, not ${usual}px)`,
      ),
    ),
    ...differences(
      cards,
      (_, value, usual, peers) =>
        `the gap between cards is ${value}px, not ${usual}px as on ${peers}`,
    ),
  ];
}

/**
 * The screens with no gap under the title to measure, by why: said, so they
 * aren't taken for ones that are right.
 */
export function unmeasuredGaps(screens: SpacedScreen[]): string[] {
  const reasons = new Map<string, Set<string>>();
  for (const { screen, spacing } of screens) {
    const why = spacing ? spacing.unmeasured : "no title on show";
    if (why) reasons.set(why, (reasons.get(why) ?? new Set()).add(screen));
  }
  return [...reasons].map(([why, names]) => `${why}: ${[...names].join(", ")}`);
}
