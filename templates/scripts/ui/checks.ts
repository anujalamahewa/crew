// The UI audit's checks: what the page looks like, measured in the browser,
// and the frame it shares with every other page. The audit spec
// (audit.spec.mts) runs these on every screen, writes the annotated
// screenshots and a report, and compares the frames across pages.
// A review by reading source can't see a clipped label, a 2.8:1 contrast
// pair or a page that is 720px wide while every other page is 1232px; these
// checks can. They are deliberately conservative: a finding says "look here",
// not "this is wrong".
// Shared baseline from crew's templates: don't edit per project.

import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { ElementHandle, Locator, Page } from "@playwright/test";
import { compareSpacing, type Spacing, spacingOf } from "../../e2e/spacing";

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
};

/** The structural measurements of a page, compared across the site. */
export type Frame = {
  title: string;
  h1Text: string;
  h1FontSize: number;
  h1FontWeight: number;
  h1Top: number;
  subtitleFontSize: number;
  navHeight: number;
  firstSectionTop: number;
  mainWidth: number;
  mainLeft: number;
  mainRight: number;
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
  frame: Frame | null;
  /** To compare across pages (a page only). */
  spacing?: Spacing | null;
  issues: Issue[];
};

const severityOfImpact = (impact: string | null | undefined): Severity =>
  impact === "critical" || impact === "serious"
    ? "blocking"
    : impact === "moderate"
      ? "should-fix"
      : "decision";

/**
 * Measures one page or popup: the frame (a page only), clipped text,
 * contrast, overlapping siblings, unequal card columns, tiny buttons, and the
 * browser's own layout problems (sideways scroll, tap targets, broken images).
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

      if (!isPage) return { issues, frame: null };

      const main =
        (document.querySelector("main") as HTMLElement | null) ?? document.body;
      const h1 = main.querySelector("h1") ?? document.querySelector("h1");
      const header =
        h1?.closest("header") ?? main.querySelector("header") ?? null;
      const subtitle =
        header?.querySelector("p") ??
        h1?.parentElement?.querySelector("p") ??
        null;
      const nav = document.querySelector("nav");
      const first = [...main.children].find(
        (el) =>
          el !== header && shown(el) && el.getBoundingClientRect().height > 1,
      );
      const mainRect = main.getBoundingClientRect();
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const h1Rect = h1?.getBoundingClientRect();
      const frame = {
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
        navHeight: nav ? Math.round(nav.getBoundingClientRect().height) : 0,
        firstSectionTop: first
          ? Math.round(first.getBoundingClientRect().top + window.scrollY)
          : 0,
        mainWidth: Math.round(mainRect.width),
        mainLeft: Math.round(mainRect.left),
        mainRight: Math.round(mainRect.right),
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
      return { issues, frame };
    },
    { handle: root },
  );

  return {
    screen,
    route,
    device,
    frame: result.frame as Frame | null,
    spacing: within ? null : await spacingOf(page),
    issues: (result.issues as RawIssue[]).map((issue) =>
      Object.assign(issue, { screen }),
    ),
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

/**
 * Tabs through the page and reports the stops with no visible focus ring and
 * stops on something invisible. This is a heuristic: a real keyboard and a
 * screen reader are still a manual check.
 */
export async function keyboardIssues(
  page: Page,
  screen: string,
): Promise<Issue[]> {
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    // oxlint-disable-next-line no-await-in-loop -- keys are pressed in order
    await page.keyboard.press("Tab");
    // oxlint-disable-next-line no-await-in-loop -- one focus stop at a time
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement)
        return { lost: true } as const;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const shown =
        rect.width > 1 &&
        rect.height > 1 &&
        style.visibility !== "hidden" &&
        style.display !== "none" &&
        style.opacity !== "0";
      const ring =
        (style.outlineStyle !== "none" &&
          Number.parseFloat(style.outlineWidth) > 0) ||
        (style.boxShadow !== "none" && style.boxShadow !== "");
      let part = el.tagName.toLowerCase();
      if (el.id) part += `#${el.id}`;
      const cls = [...el.classList]
        .filter((c) => !c.startsWith("crew-ui"))
        .slice(0, 2);
      if (cls.length) part += `.${cls.join(".")}`;
      const parent = el.parentElement;
      if (parent) {
        const siblings = [...parent.children].filter(
          (c) => c.tagName === el.tagName,
        );
        if (siblings.length > 1)
          part += `:nth-of-type(${siblings.indexOf(el) + 1})`;
      }
      return {
        lost: false,
        selector: part,
        shown,
        ring,
        name:
          el.getAttribute("aria-label") ??
          el.textContent?.replace(/\s+/g, " ").trim().slice(0, 40) ??
          "",
      } as const;
    });
    if (stop.lost) {
      issues.push({
        category: "focus",
        screen,
        where: "page",
        what: `Tab ${i + 1} left the page (nothing focused)`,
        severity: "should-fix",
      });
      break;
    }
    if (!stop.shown) {
      issues.push({
        category: "focus",
        screen,
        where: stop.selector,
        what: `focus lands on an invisible control ("${stop.name}")`,
        severity: "should-fix",
        selector: stop.selector,
      });
    } else if (!stop.ring && !seen.has(stop.selector)) {
      seen.add(stop.selector);
      issues.push({
        category: "focus",
        screen,
        where: stop.selector,
        what: `no visible focus ring on "${stop.name}"`,
        severity: "should-fix",
        selector: stop.selector,
      });
    }
    if (seen.size >= 40) break;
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
      const painted = new Set<string>();
      let count = 0;
      for (const [index, item] of items.entries()) {
        if (!item.selector || painted.has(item.selector)) continue;
        painted.add(item.selector);
        let elements: Element[];
        try {
          elements = [...document.querySelectorAll(item.selector)];
        } catch {
          continue;
        }
        for (const el of elements.slice(0, 3)) {
          const html = el as HTMLElement;
          html.dataset.crewUiOutline = "1";
          html.style.outline = "3px solid #e11d48";
          html.style.outlineOffset = "2px";
          html.style.boxShadow = "0 0 0 6px rgb(225 29 72 / 25%)";
          const rect = el.getBoundingClientRect();
          const badge = document.createElement("span");
          badge.dataset.crewUi = "1";
          badge.textContent = String(index + 1);
          Object.assign(badge.style, {
            position: pinned ? "fixed" : "absolute",
            left: `${pinned ? rect.left : rect.left + window.scrollX}px`,
            top: `${pinned ? rect.top : rect.top + window.scrollY}px`,
            zIndex: "2147483647",
            padding: "1px 5px",
            borderRadius: "999px",
            background: "#e11d48",
            color: "#fff",
            font: "600 11px/1.6 system-ui, sans-serif",
            pointerEvents: "none",
          });
          document.body.appendChild(badge);
          count++;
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

const median = (values: number[]) => {
  const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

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
 * Compares each page's frame with the site's median and reports the pages
 * that don't line up: the class of issue a review of one page can't see
 * ("the map is 720px wide while every other page is 1232px").
 */
export function compareFrames(audits: PageAudit[]): {
  deviations: string[];
  frames: PageAudit[];
} {
  const frames = audits.filter((audit) => audit.frame);
  const deviations: string[] = [];
  if (frames.length < 2) return { deviations, frames: audits };

  const metrics = [
    ["mainWidth", 8, "px wide"],
    ["mainLeft", 8, "px from the left"],
    ["mainRight", 8, "px from the right"],
    ["h1FontSize", 1, "px h1"],
    ["subtitleFontSize", 1, "px subtitle"],
    ["navHeight", 4, "px nav"],
    ["firstSectionTop", 16, "px to the first section"],
  ] as const;

  for (const [key, tolerance, label] of metrics) {
    const values = frames.map((audit) => audit.frame?.[key] ?? 0);
    const middle = median(values);
    for (const audit of frames) {
      const value = audit.frame?.[key] ?? 0;
      if (value === 0) continue;
      if (Math.abs(value - middle) > tolerance)
        deviations.push(
          `${audit.screen} (${audit.route}): ${value}${label} vs the site's ${Math.round(middle)}${label}`,
        );
    }
  }

  // A title at another height, or a gap of another size, than the rest have.
  deviations.push(
    ...compareSpacing(
      frames.map(({ screen, route, spacing }) => ({
        screen,
        route,
        spacing: spacing ?? null,
      })),
    ),
  );

  // A missing description line on a page whose peers have one.
  const withSubtitle = frames.filter(
    (audit) => (audit.frame?.subtitleFontSize ?? 0) > 0,
  ).length;
  if (withSubtitle >= Math.ceil(frames.length * 0.7))
    for (const audit of frames) {
      if ((audit.frame?.subtitleFontSize ?? 0) === 0)
        deviations.push(
          `${audit.screen} (${audit.route}): no description line under the h1; most pages have one`,
        );
    }

  // A grid that uses fewer columns than the site's list pages.
  const gridPages = frames.filter(
    (audit) => (audit.frame?.gridCards ?? 0) >= 2,
  );
  const columns = mode(gridPages.map((audit) => audit.frame?.gridColumns ?? 0));
  if (columns > 1)
    for (const audit of gridPages) {
      const value = audit.frame?.gridColumns ?? 0;
      if (value !== columns)
        deviations.push(
          `${audit.screen} (${audit.route}): ${value} grid column(s) vs the site's ${columns}`,
        );
    }

  return { deviations, frames: audits };
}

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
  lines.push("## Frame", "");
  lines.push(
    "| Screen | Route | Width | h1 | Subtitle | Nav | First section | Grid | Buttons |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  );
  for (const audit of audits) {
    const frame = audit.frame;
    if (!frame) continue;
    lines.push(
      `| ${audit.screen} | ${audit.route} | ${frame.mainWidth}px at ${frame.mainLeft} | ${frame.h1FontSize}px at ${frame.h1Top} | ${frame.subtitleFontSize || "none"} | ${frame.navHeight}px | ${frame.firstSectionTop}px | ${frame.gridColumns}/${frame.gridCards} | ${frame.buttons} (min ${frame.minButtonHeight}px) |`,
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
