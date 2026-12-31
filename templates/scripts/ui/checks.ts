// The UI audit's checks: what the page looks like, measured in the browser,
// whether it sits in the frame every site shares (e2e/frame.ts, the e2e tests'
// own check), and whether its title and grid match the other pages'. The audit
// spec (audit.spec.mts) runs these on every screen, writes the annotated
// screenshots and a report, and compares the pages.
// A review by reading source can't see a clipped label, a 2.8:1 contrast
// pair or a page indented 16px inside its margins; these checks can. They are
// deliberately conservative: a finding says "look here", not "this is wrong".
// Shared baseline from crew's templates: don't edit per project.

import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { ElementHandle, Locator, Page } from "@playwright/test";
import { type Frame, frameOf, frameProblems } from "../../e2e/frame";
import type { Box } from "../../e2e/layout";
import { FRAME_EXCEPTIONS } from "../../e2e/project";
import {
  compareSpacing,
  excused,
  type Spacing,
  spacingOf,
} from "../../e2e/spacing";

export type Severity = "blocking" | "should-fix" | "decision" | "note";

export type Issue = {
  category:
    | "overflow"
    | "contrast"
    | "overlap"
    | "grid"
    | "tap"
    | "focus"
    | "a11y"
    | "console"
    | "layout";
  /** The screen name, e.g. "offers" or "popup-family-add-person". */
  screen: string;
  /** A CSS selector, or a phrase such as "popup" / "page". */
  where: string;
  what: string;
  severity: Severity;
  selector?: string | undefined;
  /** Where it is on the page, when no one element is what's wrong. */
  box?: Box | undefined;
};

/** A page's measurements, compared across the site. */
type Measured = {
  /** Its margins, title gap, bars and body text, held to crew's own numbers. */
  frame: Frame;
  /** Where its title is, and its gaps; null without a title on show. */
  spacing: Spacing | null;
  title: string;
  h1Text: string;
  h1FontSize: number;
  h1FontWeight: number;
  h1Top: number;
  subtitleFontSize: number;
  bodyBg: string;
  gridColumns: number;
  gridCards: number;
  cards: number;
  tabs: number;
  buttons: number;
  minButtonHeight: number;
  scrollWidth: number;
  clientWidth: number;
};

export type PageAudit = {
  screen: string;
  route: string;
  device: string;
  /** Null for a popup, and a page that couldn't be opened. */
  page: Measured | null;
  issues: Issue[];
};

const severityOfImpact = (impact: string | null | undefined): Severity =>
  impact === "critical" || impact === "serious"
    ? "blocking"
    : impact === "moderate"
      ? "should-fix"
      : "decision";

/**
 * Measures one page or popup: clipped text, contrast, overlapping siblings,
 * unequal card columns, tiny buttons, and for a page the frame it should sit in
 * and what the other pages are compared on. Call it scrolled to the top.
 */
export async function auditPage(
  page: Page,
  {
    screen,
    route,
    device,
    within,
  }: {
    screen: string;
    route: string;
    device: string;
    within?: Locator | undefined;
  },
): Promise<PageAudit> {
  const root: ElementHandle | null = within
    ? await within.elementHandle()
    : null;
  const result = await page.evaluate(
    ({ handle }) => {
      type Raw = {
        category: Issue["category"];
        where: string;
        what: string;
        severity: Issue["severity"];
        selector?: string | undefined;
      };
      const issues: Raw[] = [];
      const scope = (handle ?? document.body) as Element;
      const isPage = !handle;
      const seen = new Set<string>();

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

      /** A short, stable selector for the report and the annotation. */
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const path = (el: Element) => {
        const parts: string[] = [];
        let node: Element | null = el;
        while (node && node.nodeType === 1 && parts.length < 5) {
          let part = node.tagName.toLowerCase();
          if (node.id) {
            parts.unshift(`${part}#${node.id}`);
            break;
          }
          const classes = [...node.classList]
            .filter((c) => !c.startsWith("crew-ui"))
            .slice(0, 2);
          if (classes.length) part += `.${classes.join(".")}`;
          const parent = node.parentElement;
          if (parent) {
            const siblings = [...parent.children].filter(
              (c) => c.tagName === node?.tagName,
            );
            if (siblings.length > 1)
              part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
          }
          parts.unshift(part);
          node = node.parentElement;
        }
        return parts.join(" > ");
      };

      /** Text the element itself shows (not its children's), trimmed. */
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const ownText = (el: Element) => {
        let text = "";
        for (const node of el.childNodes)
          if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? "";
        return text.replace(/\s+/g, " ").trim();
      };

      const add = (
        category: Issue["category"],
        el: Element | null,
        what: string,
        severity: Issue["severity"] = "decision",
      ) => {
        const selector = el ? path(el) : undefined;
        const key = `${category}|${selector ?? "page"}|${what}`;
        if (seen.has(key)) return;
        seen.add(key);
        issues.push({
          category,
          where: selector ?? "page",
          what,
          severity,
          selector,
        });
      };

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const parse = (
        value: string,
      ): [number, number, number, number] | null => {
        const match = value.match(
          /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i,
        );
        if (!match) return null;
        return [
          Number(match[1]),
          Number(match[2]),
          Number(match[3]),
          match[4] === undefined ? 1 : Number(match[4]),
        ];
      };

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const over = (
        top: [number, number, number, number],
        bottom: [number, number, number, number],
      ): [number, number, number, number] => {
        const a = top[3] + bottom[3] * (1 - top[3]);
        if (a === 0) return [0, 0, 0, 0];
        return [
          (top[0] * top[3] + bottom[0] * bottom[3] * (1 - top[3])) / a,
          (top[1] * top[3] + bottom[1] * bottom[3] * (1 - top[3])) / a,
          (top[2] * top[3] + bottom[2] * bottom[3] * (1 - top[3])) / a,
          a,
        ];
      };

      /** The effective background colour behind an element, or null (an image). */
      const background = (el: Element) => {
        const layers: [number, number, number, number][] = [];
        for (let node: Element | null = el; node; node = node.parentElement) {
          const style = getComputedStyle(node);
          if (style.backgroundImage !== "none") return null;
          const colour = parse(style.backgroundColor);
          if (colour && colour[3] > 0) layers.push(colour);
        }
        let out: [number, number, number, number] = [255, 255, 255, 1];
        for (let i = layers.length - 1; i >= 0; i--)
          out = over(layers[i] ?? [255, 255, 255, 0], out);
        return out;
      };

      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const luminance = ([r, g, b]: [number, number, number, number]) => {
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
        const channel = (v: number) => {
          const s = v / 255;
          return s <= 0.039_28 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };

      const ratio = (
        a: [number, number, number, number],
        b: [number, number, number, number],
      ) => {
        const one = luminance(a);
        const two = luminance(b);
        return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
      };

      // ── Contrast ────────────────────────────────────────────────
      const textElements = [...scope.querySelectorAll("*")].filter(
        (el) => ownText(el).length > 0 && shown(el),
      );
      for (const el of textElements) {
        if (issues.filter((i) => i.category === "contrast").length >= 30) break;
        if (
          el.closest(
            'input, select, textarea, option, script, style, noscript, svg, [aria-hidden="true"]',
          )
        )
          continue;
        const style = getComputedStyle(el);
        if (
          style.webkitTextFillColor === "transparent" ||
          style.backgroundClip === "text"
        )
          continue;
        const fg = parse(style.color);
        const bg = background(el);
        if (!fg || !bg) continue;
        const size = Number.parseFloat(style.fontSize);
        if (!Number.isFinite(size) || size < 12) continue;
        const weight = Number.parseInt(style.fontWeight, 10) || 400;
        const large = size >= 24 || (size >= 18.66 && weight >= 700);
        const need = large ? 3 : 4.5;
        const got = ratio(over(fg, bg), bg);
        if (got + 0.05 < need)
          add(
            "contrast",
            el,
            `${got.toFixed(2)}:1 contrast on ${need}:1 text (${Math.round(size)}px, weight ${weight})`,
            got < need * 0.8 ? "blocking" : "should-fix",
          );
      }

      // ── Clipped text ────────────────────────────────────────────
      for (const el of textElements) {
        if (issues.filter((i) => i.category === "overflow").length >= 20) break;
        const style = getComputedStyle(el);
        const clips = [style.overflowX, style.overflowY].some(
          (v) => v === "hidden" || v === "clip",
        );
        if (!clips || style.getPropertyValue("-webkit-line-clamp") !== "none")
          continue;
        const clipped =
          el.scrollWidth > el.clientWidth + 1 ||
          el.scrollHeight > el.clientHeight + 1;
        if (!clipped) continue;
        add(
          "overflow",
          el,
          `text is clipped (${el.clientWidth}×${el.clientHeight} box, ${el.scrollWidth}×${el.scrollHeight} content)`,
          "should-fix",
        );
      }

      // ── Overlapping siblings ────────────────────────────────────
      const containers = scope.querySelectorAll(
        'main .row, main .d-flex, main .btn-group, main [role="tablist"], main .card-body, .modal-header, .modal-footer, nav',
      );
      for (const container of containers) {
        if (issues.filter((i) => i.category === "overlap").length >= 20) break;
        const children = [...container.children].filter(shown);
        for (let i = 0; i < children.length; i++) {
          for (let j = i + 1; j < children.length; j++) {
            const a = children[i];
            const b = children[j];
            if (!a || !b || a.contains(b) || b.contains(a)) continue;
            const styleA = getComputedStyle(a);
            const styleB = getComputedStyle(b);
            if (
              ["absolute", "fixed", "sticky"].includes(styleA.position) ||
              ["absolute", "fixed", "sticky"].includes(styleB.position) ||
              styleA.pointerEvents === "none" ||
              styleB.pointerEvents === "none"
            )
              continue;
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const width =
              Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const height =
              Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (width <= 2 || height <= 2) continue;
            const share =
              (width * height) /
              Math.min(ra.width * ra.height, rb.width * rb.height);
            if (share > 0.2)
              add(
                "overlap",
                a,
                `overlaps a sibling by ${Math.round(share * 100)}% (check the row's gap and negative margins)`,
                "should-fix",
              );
          }
        }
      }

      // ── Card grid columns and heights ───────────────────────────
      const row = scope.querySelector('.row, [class*="row-cols-"]');
      let gridColumns = 0;
      let gridCards = 0;
      if (row) {
        const columns = [...row.children].filter(
          (el) =>
            shown(el) &&
            (el.classList.contains("col") ||
              [...el.classList].some((c) => c.startsWith("col-"))),
        );
        gridCards = columns.length;
        const lefts = new Set(
          columns.map((el) => Math.round(el.getBoundingClientRect().left)),
        );
        gridColumns = lefts.size;
      }

      // ── Card heights ────────────────────────────────────────────
      // In every grid, each card against the ones beside it: a second row
      // taller than the first is fine. Cards of different widths (a page and
      // its sidebar) aren't a row of the same thing.
      /** An item's one card: itself, or the only one in it. */
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const cardOf = (item: Element) => {
        if (item.matches(".card")) return item;
        const cards = [...item.querySelectorAll(".card")].filter(
          (card) => !card.parentElement?.closest(".card"),
        );
        return cards.length === 1 ? cards[0] : undefined;
      };
      for (const grid of scope.querySelectorAll("*")) {
        if (issues.filter((i) => i.category === "grid").length >= 20) break;
        if (!grid.matches(".row") && getComputedStyle(grid).display !== "grid")
          continue;
        const rows = new Map<number, Element[]>();
        for (const item of grid.children) {
          const card = shown(item) ? cardOf(item) : undefined;
          if (!card) continue;
          const top = Math.round(item.getBoundingClientRect().top);
          rows.set(top, [...(rows.get(top) ?? []), card]);
        }
        for (const cards of rows.values()) {
          const rects = cards.map((el) => el.getBoundingClientRect());
          const widths = rects.map(({ width }) => width);
          if (Math.max(...widths) - Math.min(...widths) > 2) continue;
          const heights = rects.map(({ height }) => height);
          const min = Math.min(...heights);
          const max = Math.max(...heights);
          if (max - min > 4)
            add(
              "grid",
              cards[heights.indexOf(min)] ?? grid,
              `cards side by side are ${Math.round(min)}px to ${Math.round(max)}px tall; a row's cards should match`,
              "decision",
            );
        }
      }

      // ── Tiny buttons (the e2e checks cover every target) ────────
      const buttons = [...scope.querySelectorAll(".btn")].filter(shown);
      const minButtonHeight = buttons.length
        ? Math.round(
            Math.min(...buttons.map((el) => el.getBoundingClientRect().height)),
          )
        : 0;
      if (minButtonHeight > 0 && minButtonHeight < 24)
        add(
          "tap",
          buttons.find(
            (el) => el.getBoundingClientRect().height === minButtonHeight,
          ) ?? null,
          `a button is ${minButtonHeight}px tall, under the 24px minimum`,
          "blocking",
        );

      if (!isPage) return { issues, page: null };

      const main =
        (document.querySelector("main") as HTMLElement | null) ?? document.body;
      const h1 = main.querySelector("h1") ?? document.querySelector("h1");
      const header =
        h1?.closest("header") ?? main.querySelector("header") ?? null;
      const subtitle =
        header?.querySelector("p") ??
        h1?.parentElement?.querySelector("p") ??
        null;
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const h1Rect = h1?.getBoundingClientRect();
      const measured = {
        title: document.title,
        h1Text: h1?.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) ?? "",
        h1FontSize: h1Style ? Number.parseFloat(h1Style.fontSize) : 0,
        h1FontWeight: h1Style
          ? Number.parseInt(h1Style.fontWeight, 10) || 400
          : 0,
        h1Top: h1Rect ? Math.round(h1Rect.top + window.scrollY) : 0,
        subtitleFontSize: subtitle
          ? Number.parseFloat(getComputedStyle(subtitle).fontSize)
          : 0,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        gridColumns,
        gridCards,
        cards: scope.querySelectorAll(".card").length,
        tabs: scope.querySelectorAll('[role="tablist"]').length,
        buttons: buttons.length,
        minButtonHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      };
      return { issues, page: measured };
    },
    { handle: root },
  );

  const issues = (result.issues as RawIssue[]).map((issue): Issue =>
    Object.assign(issue, { screen }),
  );
  if (!result.page) return { screen, route, device, page: null, issues };
  const spacing = await spacingOf(page);
  const frame = await frameOf(page, spacing);
  issues.push(
    ...frameProblems(frame, excused(route, FRAME_EXCEPTIONS)).map(
      ({ what, box }): Issue => ({
        category: "layout",
        screen,
        where: "page",
        what,
        severity: "should-fix",
        box,
      }),
    ),
  );
  return {
    screen,
    route,
    device,
    page: { ...result.page, frame, spacing },
    issues,
  };
}

type RawIssue = Omit<Issue, "screen">;

type AxeNode = { target: string[] };
type AxeViolation = {
  id: string;
  help: string;
  impact?: string | null;
  nodes: AxeNode[];
};
type AxeResults = { violations: AxeViolation[] };
type AxeBuilder = {
  withTags: (tags: string[]) => AxeBuilder;
  disableRules: (rules: string[]) => AxeBuilder;
  include: (selector: string) => AxeBuilder;
  analyze: () => Promise<AxeResults>;
};
type AxeBuilderConstructor = new (options: { page: Page }) => AxeBuilder;

/**
 * Loads @axe-core/playwright only when the project installed it. The import is
 * by path so a project without it still type-checks and runs the rest. Not from
 * import.meta.url: Playwright loads this file as CommonJS, and import.meta makes
 * Node read it as an ES module, which fails.
 */
async function loadAxe(): Promise<AxeBuilderConstructor | null> {
  try {
    const require = createRequire(join(process.cwd(), "package.json"));
    const file = require.resolve("@axe-core/playwright");
    const loaded = (await import(pathToFileURL(file).href)) as {
      default?: AxeBuilderConstructor;
    } & AxeBuilderConstructor;
    return loaded.default ?? loaded;
  } catch {
    return null;
  }
}

/**
 * Runs axe (when the project has `@axe-core/playwright`) over the page or a
 * popup and turns its violations into findings.
 */
export async function axeAudit(
  page: Page,
  screen: string,
  within?: Locator,
): Promise<{ issues: Issue[]; installed: boolean }> {
  const Builder = await loadAxe();
  if (!Builder) return { issues: [], installed: false };
  const axe = new Builder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .disableRules(["color-contrast"]); // measured above, with dark mode and fonts
  if (within) {
    const handle = await within.elementHandle();
    if (handle)
      axe.include(
        await handle.evaluate((el) => {
          if (el.id) return `#${el.id}`;
          const path: string[] = [];
          for (
            let node: Element | null = el;
            node && path.length < 5;
            node = node.parentElement
          ) {
            let part = node.tagName.toLowerCase();
            const cls = [...node.classList].slice(0, 2);
            if (cls.length) part += `.${cls.join(".")}`;
            path.unshift(part);
          }
          return path.join(" ");
        }),
      );
  }
  const result = await axe.analyze();
  const issues: Issue[] = [];
  for (const violation of result.violations) {
    for (const node of violation.nodes.slice(0, 3)) {
      const where = node.target.join(" ").replace(/\s+/g, " ").trim();
      issues.push({
        category: "a11y",
        screen,
        where,
        what: `${violation.id}: ${violation.help}`,
        severity: severityOfImpact(violation.impact),
        selector: node.target[0],
      });
    }
  }
  return { issues, installed: true };
}

/** A Tab stop, kept in the page until the focus has moved on. */
type Stop = {
  el: Element;
  /** What could draw its ring, and the ring on each while it had the focus. */
  near: Element[];
  rings: string[];
  shown: boolean;
  selector: string;
  name: string;
};

/**
 * Tabs through the page and reports the stops with no visible focus ring, the
 * ones on something invisible, and one that loses the focus. This is a
 * heuristic: a real keyboard and a screen reader are still a manual check.
 */
export async function keyboardIssues(
  page: Page,
  screen: string,
): Promise<Issue[]> {
  const issues: Issue[] = [];
  const add = (where: string, what: string, selector?: string) =>
    issues.push({
      category: "focus",
      screen,
      where,
      what,
      severity: "should-fix",
      selector,
    });
  const told = new Set<string>();
  // Every stop so far, the last one, and the one the focus was lost after.
  const memory = await page.evaluateHandle(() => ({
    stops: new Set<Element>(),
    last: null as Stop | null,
    lost: null as Stop | null,
  }));

  let nowhere = 0;
  for (let i = 1; i <= 60; i++) {
    // oxlint-disable-next-line no-await-in-loop -- keys are pressed in order
    await page.keyboard.press("Tab");
    // oxlint-disable-next-line no-await-in-loop -- one focus stop at a time
    const { state, left, dropped } = await page.evaluate((kept) => {
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs in the browser: page.evaluate sends only this function
      const shown = (el: Element) => {
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
          rect.width > 1 &&
          rect.height > 1 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          style.opacity !== "0"
        );
      };
      /** The outline and shadow on an element and on the boxes it draws itself. */
      const ringsOn = (el: Element) => {
        const seen = shown(el);
        return [undefined, "::before", "::after"].map((part) => {
          const style = getComputedStyle(el, part);
          if (!seen || (part && style.content === "none")) return "";
          const outline =
            style.outlineStyle !== "none" &&
            Number.parseFloat(style.outlineWidth) > 0
              ? `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`
              : "";
          return outline + (style.boxShadow === "none" ? "" : style.boxShadow);
        });
      };

      const active = document.activeElement;
      const el =
        active === document.body || active === document.documentElement
          ? null
          : active;
      const { last, lost, stops } = kept;
      // Still in it: a date's day, month and year, or a frame's own controls.
      if (el && el === last?.el)
        return { state: "same" as const, left: null, dropped: null };

      // A ring is what the last stop had and has no more, wherever it's drawn: a
      // shadow that's always there isn't one.
      const now = last?.near.flatMap(ringsOn) ?? [];
      const previous = last && {
        selector: last.selector,
        name: last.name,
        shown: last.shown,
        ring: last.rings.some((ring, at) => ring !== "" && ring !== now[at]),
      };
      if (!el) {
        kept.lost = last ?? lost;
        kept.last = null;
        return { state: "nowhere" as const, left: previous, dropped: null };
      }

      let selector = el.tagName.toLowerCase();
      if (el.id) selector += `#${el.id}`;
      const classes = [...el.classList]
        .filter((c) => !c.startsWith("crew-ui"))
        .slice(0, 2);
      if (classes.length) selector += `.${classes.join(".")}`;
      const siblings = [...(el.parentElement?.children ?? [])].filter(
        (c) => c.tagName === el.tagName,
      );
      if (siblings.length > 1)
        selector += `:nth-of-type(${siblings.indexOf(el) + 1})`;

      // The control, what's in it, the label or button that stands in for a
      // hidden one, and the card round it.
      const near = [el, ...el.children];
      if (el instanceof HTMLInputElement) near.push(...(el.labels ?? []));
      if (el.nextElementSibling) near.push(el.nextElementSibling);
      for (
        let up = el.parentElement;
        up && up !== document.body;
        up = up.parentElement
      )
        near.push(up);
      kept.last = {
        el,
        near,
        rings: near.flatMap(ringsOn),
        shown: shown(el),
        selector,
        name:
          el.getAttribute("aria-label") ??
          el.textContent?.replace(/\s+/g, " ").trim().slice(0, 40) ??
          "",
      };
      kept.lost = null;
      // After the page's last control the focus leaves it, then comes round to
      // the first one. Lost anywhere else, it goes on from there. (WebKit starts
      // at the top again after both, so only Chromium tells them apart.)
      const onward =
        lost &&
        (!lost.el.isConnected ||
          lost.el.compareDocumentPosition(el) &
            Node.DOCUMENT_POSITION_FOLLOWING);
      const again = stops.has(el);
      stops.add(el);
      return {
        state: again ? ("again" as const) : ("new" as const),
        left: previous,
        dropped: lost && onward && !again ? lost.name : null,
      };
    }, memory);

    if (left && !left.ring && !told.has(left.selector)) {
      told.add(left.selector);
      add(
        left.selector,
        left.shown
          ? `no visible focus ring on "${left.name}"`
          : `focus lands on an invisible control ("${left.name}")`,
        left.selector,
      );
    }
    if (dropped !== null)
      add(
        "page",
        `Tab ${i - 1} loses the focus after "${dropped}" (nothing is focused until the next Tab)`,
      );
    nowhere = state === "nowhere" ? nowhere + 1 : 0;
    if (state === "again" || nowhere > 1) break;
  }
  return issues;
}

/** Draws the findings on the page and numbers them, for the screenshot. */
export async function annotate(
  page: Page,
  issues: Issue[],
  { fixed = false } = {},
): Promise<number> {
  return page.evaluate(
    ({ items, pinned }) => {
      const RED = "#e11d48";
      const HALO = "0 0 0 6px rgb(225 29 72 / 25%)";
      const painted = new Set<string>();
      let count = 0;
      /** Puts something of the audit's own on the page, at this place in it. */
      const place = (
        tag: string,
        x: number,
        y: number,
        style: Partial<CSSStyleDeclaration>,
      ) => {
        const el = document.createElement(tag);
        el.dataset.crewUi = "1";
        Object.assign(el.style, {
          position: pinned ? "fixed" : "absolute",
          left: `${pinned ? x - window.scrollX : x}px`,
          top: `${pinned ? y - window.scrollY : y}px`,
          zIndex: "2147483647",
          pointerEvents: "none",
          ...style,
        });
        document.body.appendChild(el);
        return el;
      };
      const badge = (index: number, x: number, y: number) => {
        place("span", x, y, {
          padding: "1px 5px",
          borderRadius: "999px",
          background: RED,
          color: "#fff",
          font: "600 11px/1.6 system-ui, sans-serif",
        }).textContent = String(index + 1);
        count++;
      };
      for (const [index, item] of items.entries()) {
        const { box, selector = box && JSON.stringify(box) } = item;
        if (!selector || painted.has(selector)) continue;
        painted.add(selector);
        if (box) {
          place("div", box.x, box.y, {
            boxSizing: "border-box",
            width: `${box.w}px`,
            height: `${box.h}px`,
            border: `3px solid ${RED}`,
            boxShadow: HALO,
          });
          badge(index, box.x, box.y);
          continue;
        }
        let elements: Element[];
        try {
          elements = [...document.querySelectorAll(selector)];
        } catch {
          continue;
        }
        for (const el of elements.slice(0, 3)) {
          const html = el as HTMLElement;
          html.dataset.crewUiOutline = "1";
          html.style.outline = `3px solid ${RED}`;
          html.style.outlineOffset = "2px";
          html.style.boxShadow = HALO;
          const { left, top } = el.getBoundingClientRect();
          badge(index, left + window.scrollX, top + window.scrollY);
        }
      }
      return count;
    },
    { items: issues, pinned: fixed },
  );
}

/** Removes the annotations (a popup is screenshotted before the next one). */
export async function unannotate(page: Page) {
  await page.evaluate(() => {
    for (const badge of document.querySelectorAll("[data-crew-ui]"))
      badge.remove();
    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-crew-ui-outline]",
    )) {
      el.style.outline = "";
      el.style.outlineOffset = "";
      el.style.boxShadow = "";
      el.removeAttribute("data-crew-ui-outline");
    }
  });
}

/** The most common one: the first on a tie, 0 for none. */
const mode = (values: number[]) => {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best = 0;
  let bestCount = -1;
  for (const [value, count] of counts)
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  return best;
};

/**
 * The pages whose title, description, gaps or grid aren't like the others': the
 * class of issue a review of one page can't see. Their margins and bars are in
 * their own findings, held against crew's numbers.
 */
export function comparePages(audits: PageAudit[]): string[] {
  const pages = audits.flatMap(({ screen, route, page }) =>
    page ? [{ screen, route, page }] : [],
  );
  const deviations: string[] = [];
  if (pages.length < 2) return deviations;

  for (const [key, label] of [
    ["h1FontSize", "px h1"],
    ["subtitleFontSize", "px subtitle"],
  ] as const) {
    const usual = mode(pages.map(({ page }) => page[key]).filter(Boolean));
    for (const { screen, route, page } of pages) {
      const value = page[key];
      if (value > 0 && Math.abs(value - usual) > 1)
        deviations.push(
          `${screen} (${route}): ${value}${label} vs the site's ${usual}${label}`,
        );
    }
  }

  // A title at another height, or a gap of another size, than the rest have.
  deviations.push(
    ...compareSpacing(
      pages.map(({ screen, route, page }) => ({
        screen,
        route,
        spacing: page.spacing,
      })),
    ),
  );

  // A missing description line on a page whose peers have one.
  const bare = pages.filter(({ page }) => page.subtitleFontSize === 0);
  if (pages.length - bare.length >= Math.ceil(pages.length * 0.7))
    for (const { screen, route } of bare)
      deviations.push(
        `${screen} (${route}): no description line under the h1; most pages have one`,
      );

  // A grid that uses fewer columns than the site's list pages.
  const grids = pages.filter(({ page }) => page.gridCards >= 2);
  const columns = mode(grids.map(({ page }) => page.gridColumns));
  if (columns > 1)
    for (const { screen, route, page } of grids)
      if (page.gridColumns !== columns)
        deviations.push(
          `${screen} (${route}): ${page.gridColumns} grid column(s) vs the site's ${columns}`,
        );

  return deviations;
}

/** A size in the report's table. */
const px = (size: number | undefined) =>
  size === undefined ? "none" : `${Math.round(size)}px`;

/** The report the bootstrap agent reads: findings, the frame table, caveats. */
export function formatReport(
  device: string,
  audits: PageAudit[],
  deviations: string[],
  notes: string[],
): string {
  const issues = audits.flatMap((audit) => audit.issues);
  const order: Severity[] = ["blocking", "should-fix", "decision", "note"];
  const lines = [
    `# UI audit: ${device}`,
    "",
    `${audits.length} screen(s), ${issues.length} finding(s).`,
    "",
  ];
  for (const severity of order) {
    const group = issues.filter((issue) => issue.severity === severity);
    if (!group.length) continue;
    lines.push(
      `## ${severity === "should-fix" ? "Should fix" : severity[0]?.toUpperCase() + severity.slice(1)} (${group.length})`,
      "",
      "| Screen | Category | Where | What |",
      "| --- | --- | --- | --- |",
    );
    for (const issue of group)
      lines.push(
        `| ${issue.screen} | ${issue.category} | \`${issue.where}\` | ${issue.what} |`,
      );
    lines.push("");
  }
  // The content's edges and the space above it, the bars' heights, then the
  // title and what's under it.
  lines.push(
    "## Frame",
    "",
    "| Screen | Route | Content | Above | Header | Footer | h1 | Subtitle | Under the title | Grid | Buttons |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const { screen, route, page } of audits) {
    if (!page) continue;
    const { content, header, footer } = page.frame;
    const { spacing } = page;
    const under = spacing
      ? (spacing.unmeasured ?? px(spacing.below ?? undefined))
      : "no title on show";
    lines.push(
      `| ${screen} | ${route} | ${content ? `${px(content.left.at)} to ${px(content.right.at)}` : "none"} | ${px(content?.top.at)} | ${px(header?.box.h)} | ${px(footer?.box.h)} | ${page.h1FontSize}px at ${page.h1Top} | ${page.subtitleFontSize || "none"} | ${under} | ${page.gridColumns}/${page.gridCards} | ${page.buttons} (min ${page.minButtonHeight}px) |`,
    );
  }
  lines.push("");
  if (deviations.length) {
    lines.push("## Pages that don't line up", "");
    for (const deviation of deviations) lines.push(`- ${deviation}`);
    lines.push("");
  }
  if (notes.length) {
    lines.push("## Notes", "");
    for (const note of notes) lines.push(`- ${note}`);
    lines.push("");
  }
  lines.push(
    "## Not checked",
    "",
    "- Keyboard order, a screen reader, forced colours and a real iPhone: read the code and say so; don't claim they were tested.",
    "- At 200% zoom (or 320px wide) the audit's 390px phone view is close, not the same.",
    "",
    "Screenshots: `e2e-ui/" +
      device +
      "/` (the findings are outlined and numbered).",
    "",
  );
  return lines.join("\n");
}
