// Whether a page sits in the frame every site shares: the same side margins for
// the header, the content and the footer, the same space above the content and
// under the title, the same bar heights, title size and body text, and a header
// that stays on screen while the page scrolls. The numbers
// are crew's own (src/styles/_crew-layout.scss, and _crew-rules.scss for text),
// not the site's: compared only with its other pages, a site that is wrong
// everywhere would pass. A page that differs on purpose says so in
// FRAME_EXCEPTIONS (e2e/project.ts), rule by rule, with why.
// pages.spec.mts fails a page that is off, and e2e/failures.ts draws the lines
// it should have been on.
// Shared baseline from crew's templates: don't edit per project.

import type { Page } from "@playwright/test";
import type { Box } from "./layout";
import type { Spacing } from "./spacing";
import type { FrameRule } from "./types";

/** Bootstrap's sm, md, lg and xxl. */
const [SM, MD, LG, XXL] = [576, 768, 992, 1400] as const;

/** From the header to the first thing on a page (--page-top). */
const TOP = 24;
/** From a page's title, with its lines, to what follows (Bootstrap's mb-4). */
const TITLE_GAP = 24;
/** The header on one row, and on two where a phone's links need their own. */
const HEADER = 61;
const HEADER_TWO_ROWS = 105;
/** What stays of it when the page scrolls: one row, or the links' row of two. */
const STAYS = 61;
const STAYS_OF_TWO_ROWS = 53;
/** On a screen shorter than this (30em: a phone on its side) it scrolls away. */
const SHORT = 480;
/** The footer from md up, on one line or two. */
const FOOTER = 61;
/** The page's title (--font-size-title-lg): on phones, and from md up. */
const TITLE_PHONE = 30;
const TITLE = 36;
/** Body text: its size and line height. */
const TEXT = 14;
const LINE = 22.4;

/** Edges and heights this close, in CSS pixels, are the same (rounding). */
const TOLERANCE = 2;
/** Text is the size its stylesheet says, so a pixel off is another size. */
const TEXT_TOLERANCE = 0.5;

/** An edge of the content: where it is, and what's there. */
export type Edge = { at: number; name: string; box: Box };

/** The bar above or below the page, and where what's in it starts and ends. */
type Bar = { left: number; right: number; box: Box };

/** A page's frame as it was drawn, in CSS pixels. */
export type Frame = {
  /** The window's width, the room in it beside a scrollbar, and its height. */
  screen: number;
  room: number;
  height: number;
  /** "standard" or "narrow" (--crew-page-width); "" without crew's layout. */
  width: string;
  header: Bar | null;
  /** How much of the header is on screen at the page's end; null: no scrolling. */
  stays: number | null;
  footer: Bar | null;
  /** The content's outer edges, `top` from the top of <main>; null: a blank page. */
  content: { left: Edge; right: Edge; top: Edge } | null;
  /** The title, as big as its biggest words; null: none on show. */
  title: { size: number; box: Box } | null;
  /** Under the title and its lines (spacingOf); null: nothing there. */
  titleGap: number | null;
  text: { size: number; line: number };
};

/** One thing that's off, as a sentence, and where. */
export type FrameProblem = { rule: FrameRule; what: string; box?: Box };

/** Where crew's .container starts and ends its content at this width. */
export function sidesAt({
  screen,
  room,
  width,
}: Pick<Frame, "screen" | "room" | "width">): { left: number; right: number } {
  let box = room;
  if (screen >= SM) box = 540;
  if (screen >= MD) box = 720;
  if (screen >= LG) box = width === "narrow" ? Math.min(1100, room) : room;
  if (screen >= XXL && width !== "narrow") box = Math.min(1600, room - 192);
  const gutter = screen >= LG ? 48 : 12;
  const left = (room - box) / 2;
  return { left: left + gutter, right: left + box - gutter };
}

/** Whether a size or an edge isn't where it should be, rounding aside. */
const off = (at: number, want: number, by = TOLERANCE) =>
  Math.abs(at - want) > by;

/** Whether the header is nearer to a phone's two rows than to one. */
const twoRows = ({ screen, header }: Pick<Frame, "screen" | "header">) =>
  screen < MD && (header?.box.h ?? 0) > (HEADER + HEADER_TWO_ROWS) / 2;

/** What should stay on screen of the header when the page scrolls. */
const staysAt = (frame: Frame) => {
  if (frame.height < SHORT) return 0;
  return twoRows(frame) ? STAYS_OF_TWO_ROWS : STAYS;
};

/** What's off the frame, leaving out the rules the page is excused from. */
export function frameProblems(
  frame: Frame,
  skip: ReadonlySet<FrameRule> = new Set(),
): FrameProblem[] {
  const problems: FrameProblem[] = [];
  const add = (rule: FrameRule, what: string, box?: Box) => {
    if (!skip.has(rule)) problems.push({ rule, what, ...(box && { box }) });
  };
  const px = Math.round;

  if (!frame.width) {
    add("sides", "the page doesn't use crew's src/styles/_crew-layout.scss");
    return problems;
  }

  const want = sidesAt(frame);
  /** "content starts 16px inside the page's left edge (28px, not 12px)". */
  const side = (
    rule: FrameRule,
    who: string,
    edge: "left" | "right",
    at: number,
    box: Box,
    name = "",
  ) => {
    if (!off(at, want[edge])) return;
    const inside = edge === "left" ? at > want.left : at < want.right;
    add(
      rule,
      `${who} ${edge === "left" ? "starts" : "ends"} ${px(Math.abs(at - want[edge]))}px ${inside ? "inside" : "outside"} the page's ${edge} edge (${px(at)}px, not ${px(want[edge])}px)${name && `: ${name}`}`,
      box,
    );
  };

  const { header, footer, content, title, text } = frame;
  if (header) {
    side("header", "the header", "left", header.left, header.box);
    side("header", "the header", "right", header.right, header.box);
    const fits = [HEADER, ...(frame.screen < MD ? [HEADER_TWO_ROWS] : [])];
    if (fits.every((height) => off(header.box.h, height)))
      add(
        "header",
        `the header is ${px(header.box.h)}px tall, not ${fits.join("px or ")}px`,
        header.box,
      );
    const stays = staysAt(frame);
    if (frame.stays !== null && off(frame.stays, stays)) {
      const wrong = !stays
        ? `the header stays on a screen only ${frame.height}px tall; it should scroll away`
        : off(frame.stays, 0)
          ? `${px(frame.stays)}px of the header stays on screen when the page scrolls, not ${stays}px`
          : `the header scrolls away with the page; ${stays}px of it should stay on screen`;
      add("header", wrong, header.box);
    }
  } else add("header", "the page has no header");

  if (content) {
    const { left, right, top } = content;
    side("sides", "the content", "left", left.at, left.box, left.name);
    side("sides", "the content", "right", right.at, right.box, right.name);
    if (off(top.at, TOP))
      add(
        "top",
        `the space above the content is ${px(top.at)}px, not ${TOP}px: ${top.name}`,
        top.box,
      );
  } else add("sides", "nothing shows in <main>");
  if (frame.titleGap !== null && off(frame.titleGap, TITLE_GAP))
    add(
      "spacing",
      `the gap under the title is ${frame.titleGap}px, not ${TITLE_GAP}px`,
    );

  if (footer) {
    side("footer", "the footer", "left", footer.left, footer.box);
    side("footer", "the footer", "right", footer.right, footer.box);
    if (frame.screen >= MD && off(footer.box.h, FOOTER))
      add(
        "footer",
        `the footer is ${px(footer.box.h)}px tall, not ${FOOTER}px`,
        footer.box,
      );
  } else add("footer", "the page has no footer");

  const size = frame.screen < MD ? TITLE_PHONE : TITLE;
  if (!title) add("text", "the page has no title");
  else if (off(title.size, size, TEXT_TOLERANCE))
    add("text", `the title is ${title.size}px, not ${size}px`, title.box);
  if (
    off(text.size, TEXT, TEXT_TOLERANCE) ||
    off(text.line, LINE, TEXT_TOLERANCE)
  )
    add(
      "text",
      `body text is ${text.size}px on ${text.line}px lines, not ${TEXT}px on ${LINE}px`,
    );
  return problems;
}

/** The lines a page should sit on, for its picture: across, then down. */
export function frameLines(frame: Frame): {
  vertical: number[];
  horizontal: number[];
} {
  const { left, right } = sidesAt(frame);
  const header = twoRows(frame) ? HEADER_TWO_ROWS : HEADER;
  return { vertical: [left, right], horizontal: [header, header + TOP] };
}

/**
 * Measures the page's frame, given its spacing (spacingOf in e2e/spacing.ts).
 * Call it scrolled to the top.
 */
export async function frameOf(
  page: Page,
  spacing: Spacing | null,
): Promise<Frame> {
  const frame = await page.evaluate(() => {
    type Rect = { x: number; y: number; w: number; h: number };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const px = (value: string) => Number.parseFloat(value) || 0;
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const boxOf = (el: Element): Rect => {
      const r = el.getBoundingClientRect();
      return {
        x: r.x + window.scrollX,
        y: r.y + window.scrollY,
        w: r.width,
        h: r.height,
      };
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const nameOf = (el: Element) => {
      const words = (
        el.getAttribute("aria-label") ??
        (el as HTMLElement).innerText ??
        ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const name = [el.tagName.toLowerCase(), ...el.classList]
        .slice(0, 3)
        .join(".");
      return words
        ? `${name} "${words.length > 24 ? `${words.slice(0, 23)}…` : words}"`
        : name;
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const shown = (el: Element, style: CSSStyleDeclaration) => {
      const r = el.getBoundingClientRect();
      return (
        Math.round(r.width) > 1 &&
        Math.round(r.height) > 1 &&
        style.visibility !== "hidden" &&
        style.opacity !== "0"
      );
    };

    /** Whether an element has words of its own, beside those of its parts. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const hasWords = (el: Element) =>
      [...el.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
      );

    const root = document.documentElement;
    const body = getComputedStyle(document.body);
    const room = document.body.getBoundingClientRect().width;
    const main = document.querySelector("main") ?? document.body;

    // ── The header and footer ───────────────────────────────────
    /** The bar round a .container, and the .container's inner edges. */
    const barOf = (container: Element | undefined, bar: string) => {
      const outer = container?.closest(bar);
      if (!container || !outer) return null;
      const { x, w } = boxOf(container);
      const style = getComputedStyle(container);
      return {
        left: x + px(style.paddingLeft),
        right: x + w - px(style.paddingRight),
        box: boxOf(outer),
      };
    };
    const containers = [...document.querySelectorAll(".container")].filter(
      (el) =>
        !main.contains(el) &&
        el.getClientRects().length > 0 &&
        !el.closest('dialog, [role="dialog"]'),
    );
    const headerBox = containers.find((el) => !el.closest("footer"));
    /**
     * How much of the header is still on screen at the end of the page, where
     * one that doesn't stay is long gone. There and back at once, before the
     * browser draws or tells the page that it scrolled.
     */
    const staysOf = (bar: Element | null | undefined) => {
      const end = root.scrollHeight - window.innerHeight;
      if (!bar || end < bar.getBoundingClientRect().height) return null;
      window.scrollTo({ top: end, behavior: "instant" });
      const { bottom } = bar.getBoundingClientRect();
      window.scrollTo({ top: 0, behavior: "instant" });
      return Math.max(0, bottom);
    };

    // ── The title ───────────────────────────────────────────────
    // The one spacingOf measures from (e2e/spacing.ts).
    const h1 = [...document.querySelectorAll("h1")].find(
      (el) =>
        shown(el, getComputedStyle(el)) &&
        !el.closest('dialog, [role="dialog"]'),
    );
    /** As big as its biggest words: a part can have a size of its own. */
    const titleOf = (el: Element) => {
      const words = [el, ...el.querySelectorAll("*")].filter(hasWords);
      const sizes = (words.length ? words : [el]).map((part) =>
        px(getComputedStyle(part).fontSize),
      );
      return { size: Math.max(...sizes), box: boxOf(el) };
    };

    // ── The content ─────────────────────────────────────────────
    // Its outermost things on show: words, controls, pictures and boxes you
    // can see. A wrapper isn't one (a .row sticks out of the page by its
    // gutters), nor is a band across the whole window, whose content counts.
    const things =
      "table, img, svg, video, canvas, iframe, input, select, textarea, hr";
    /** A colour's red, green and blue; "" when it can't be seen. */
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
    const paint = (colour: string) => {
      const parts = colour.match(/[\d.]+/g) ?? [];
      return parts.length > 3 && Number(parts[3]) === 0
        ? ""
        : parts.slice(0, 3).join();
    };
    /** Whether an element draws a box: an edge, or not the page's colour. */
    const drawn = (style: CSSStyleDeclaration) =>
      style.backgroundImage !== "none" ||
      !["", paint(body.backgroundColor)].includes(
        paint(style.backgroundColor),
      ) ||
      (["Top", "Right", "Bottom", "Left"] as const).some(
        (edge) =>
          style[`border${edge}Style`] !== "none" &&
          px(style[`border${edge}Width`]) > 0 &&
          paint(style[`border${edge}Color`]) !== "",
      );

    type Side = { at: number; name: string; box: Rect };
    let left: Side | undefined;
    let right: Side | undefined;
    let top: Side | undefined;
    const from = boxOf(main).y;
    const visit = (parent: Element) => {
      for (const el of parent.children) {
        const style = getComputedStyle(el);
        // Placed over the page (a badge, a floating button), or not there.
        if (["absolute", "fixed"].includes(style.position)) continue;
        if (style.display === "none") continue;
        if (style.display === "contents") {
          visit(el);
          continue;
        }
        if (!shown(el, style)) continue;
        const box = boxOf(el);
        const band = box.w >= room - 1;
        const visible = drawn(style);
        // What's past the edges of a row that scrolls (chips on a phone, to
        // the screen's own edge) is meant to be: the row counts, not what's in
        // it. So does a box that clips, unless it's a band.
        const scrolls = /auto|scroll/.test(style.overflowX);
        const holds = visible || style.overflowX !== "visible";
        if (
          !hasWords(el) &&
          !el.matches(things) &&
          !scrolls &&
          (band || !holds)
        ) {
          visit(el);
          continue;
        }
        // Words and quiet buttons start where their text does, not where
        // their padding does; a box you can see starts at its edge.
        const solid = visible || el.matches(things);
        const starts = solid ? box.x : box.x + px(style.paddingLeft);
        const ends = box.x + box.w - (solid ? 0 : px(style.paddingRight));
        const at = (value: number): Side => ({ at: value, name: "", box });
        const mark = (side: Side): Side => ({ ...side, name: nameOf(el) });
        if (!left || starts < left.at) left = mark(at(starts));
        if (!right || ends > right.at) right = mark(at(ends));
        if (!top || box.y - from < top.at) top = mark(at(box.y - from));
      }
    };
    visit(main);

    return {
      screen: window.innerWidth,
      room,
      height: window.innerHeight,
      width: getComputedStyle(root)
        .getPropertyValue("--crew-page-width")
        .trim(),
      header: barOf(headerBox, ".navbar, header, nav"),
      stays: staysOf(headerBox?.closest(".navbar, header, nav")),
      footer: barOf(
        containers.find((el) => el.closest("#site-footer")),
        "#site-footer",
      ),
      content: left && right && top ? { left, right, top } : null,
      title: h1 ? titleOf(h1) : null,
      text: { size: px(body.fontSize), line: px(body.lineHeight) },
    };
  });
  return { ...frame, titleGap: spacing?.below ?? null };
}
