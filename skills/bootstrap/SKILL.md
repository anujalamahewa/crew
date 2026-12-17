---
name: bootstrap
description: Build, design and review UI with Bootstrap 5.3 compiled from Sass and Motion, in light and dark mode - the rules, the theme (colours, type, buttons, spacing, motion) and the design judgement (hierarchy, states, copy). Use for any page, component, layout, styling, theme, animation or Sass change under src/.
---

# Bootstrap, Motion, theme and design

Shared rules for Next.js projects styled with Bootstrap 5.3 from Sass, used mostly on iPhones and iPads. Every page should feel like one calm, native-feeling app: quick to scan, obvious to act on, the same in light and dark mode.

**Two project files come first, and they win over this skill where they differ:**

- `CLAUDE.md`: the project's stack, commands and conventions. The user's brief wins over both.
- `.claude/theme.md`: the project's own theme values (colour hexes, anything that differs from the shared theme below), its shared components and its allowed exceptions (UI findings left for later go in the workspace `backlog.md`, in the folder above the repo). Read it when choosing a size, colour, radius or component, and update it together with `globals.scss` when a value changes. It lists only what's the project's own: don't copy this skill into it. If the project has none, create it from this skill's template (`${CLAUDE_SKILL_DIR}/theme-template.md`) by reading `globals.scss` and `src/components/`, and say so.

## Setup

- `bootstrap@5.3.x` from npm; don't move to Bootstrap 6 unless asked.
- **Sass, not prebuilt CSS.** `src/app/globals.scss` sets the project's variables, then `@import "../styles/crew-variables";`, `@import "../../node_modules/bootstrap/scss/bootstrap";` (the package path fails under Turbopack) and `@import "../styles/crew-rules";`, then the project's own rules. Never import `bootstrap/dist/css/...`. Sass deprecation warnings are silenced in `next.config.ts` (`silenceDeprecations`).
- **`src/styles/_crew-variables.scss` and `_crew-rules.scss` are crew's shared theme** (copied unchanged from `${CLAUDE_PLUGIN_ROOT}/templates/src/styles/`; never edit the copies). Every value in `_crew-variables.scss` is `!default`, so a project changes one by setting it in `globals.scss` before the import. A change every project should get goes into crew's template.
- `motion` (motion.dev) through the project's motion module (usually `src/components/motion/motion.tsx`), with a strict `LazyMotion` provider in `layout.tsx`.
- `layout.tsx` wraps pages in `<main className="container ...">`, loads the font, and sets `data-bs-theme` before first paint so dark mode never flashes.

## Shared theme

What crew's partials give every project that imports them, unless its `.claude/theme.md` says otherwise:

- **Type.** Poppins only (layout.tsx loads 400, 600, 700; `<code>` too), line height 1.6 for body sizes and 1.2 for headings. Eight sizes, each pinned so Bootstrap computes no others. The same kind of text gets the same size on every page, body text is 14px and never shrinks on phones (`small` is the same 14px: tell secondary text apart by colour or weight):

  | Token (`var(--font-size-*)`) | Size (phone) | Use                                                                 | Weight |
  | ---------------------------- | ------------ | ------------------------------------------------------------------- | ------ |
  | `caption`                    | 12px         | dates, badges, footer                                               | 400    |
  | `small`                      | 14px         | menu, breadcrumbs, labels like "Talk · date", secondary buttons     | 400    |
  | `body`                       | 14px         | every paragraph and bullet, buttons, placeholders                   | 400    |
  | `lead`                       | 18px         | tagline, intro paragraph under a page title                         | 400    |
  | `title-sm` (`h3`)            | 20px         | job and card titles, titles in lists, subsection headings           | 600    |
  | `title-md` (`h2`)            | 24px (20px)  | section headings; never smaller than the titles inside the section  | 600    |
  | `title-lg` (`h1`)            | 36px (30px)  | page title, one per page, the same on every page                    | 700    |
  | `display`                    | 48px (36px)  | the homepage name only (no markup default: set it in the module)    |        |
  | `input`                      | 16px         | `.form-control`, `.form-select` (typed text, so iPhones don't zoom) | 400    |
  | `icon-lg`                    | 32px         | icon glyphs only                                                    |        |

  `h1`/`h2`/`h3` render at `title-lg`/`title-md`/`title-sm` (`.h1`-`.h3` too); `h4` is 18px, `h5` 14, `h6` 14; `fs-4` (18px) / `fs-5` (14px) with `fw-bold` for key figures. `.btn` is body (`btn-sm` 14, `btn-lg` 18), `<small>` / `.small` 14, `.badge` 12. The phone sizes apply below 768px. `--line-height-body` and `--line-height-heading` exist for modules; set no other line heights on text. `h1` has -0.01em letter-spacing; `.tabular-nums` lines up money and counts.

- **Buttons.** `btn-primary` (one per group), `btn-outline-secondary`, `btn-soft` (a faint tint of the text colour, no border: the primary's neighbours) and `btn-danger-soft` (soft red: every Delete and Logout). Disabled soft buttons are plain grey at full strength. `btn-touch` keeps a `btn-sm` in a list row at least 36px tall and 3.5rem wide (44px on touch screens). Every `.btn`, `.nav-link`, `.page-link` and `.list-group-item-action` shrinks to 0.94 while pressed (rows 0.98) and springs back; buttons and page links lift 1px under a mouse.
- **Corners:** `$border-radius-sm` 6px, `$border-radius` 8px (buttons, inputs), `-lg` 12px; cards, menus and toasts 12px; dialogs and sheets 16px. Pills (`rounded-pill`) for chips and the account button.
- **Cards:** plain `.card` already has radius, border and `var(--bs-box-shadow-sm)`; padding is Bootstrap's 16px. A whole-card link adds `card-interactive` (lifts with a bigger shadow under a mouse, focus ring on its link). Something empty or not due yet steps back: transparent, dashed border, no shadow.
- **Shadows:** soft layered `$box-shadow-sm` (cards, chips, search box, stuck toolbar), `$box-shadow` (hovered cards) and `$box-shadow-lg` (dropdowns, toasts, dialogs), deeper in dark mode. Use `shadow-*` or `var(--bs-box-shadow*)`.
- **Spacing:** Bootstrap's scale, `1` 4px, `2` 8px, `3` 16px, `4` 24px; `5` (48px) only for large empty states; 12px in a module is `0.75rem`.
- **Status colours:** success `#16A34A`, danger `#DC2626`, warning `#F59E0B`, info `#2563EB`, with soft backgrounds and darker text-on-soft colours; dark mode derives its own.
- **Layout:** `.container` is Bootstrap's width on phones and tablets (full width, then 540/720px) and from `lg` (992px) up the whole window with 3rem margins, so desktop pages use the screen. From `xxl` (1400px) it grows with the screen up to 1600px and keeps 6rem more each side (`--content-width`, also for what sits beside the page, like a back-to-top button). All of it is in `_crew-rules.scss`, the same for every project: never set `.container`'s width, gutter or side padding in a project (`check-repo.mjs` fails on it); change crew. The header's and footer's content sit in a `.container` too, while their background runs edge to edge; `.container`'s gutters clear a landscape iPhone's notch (`env(safe-area-inset-*)`); the page background is `--bs-tertiary-bg`, surfaces `--bs-body-bg`; `scrollbar-gutter: stable`. Every target is at least 24px on every screen (WCAG's minimum for any pointer, checked by the e2e tests): switches are 44 × 24px, check labels and text-only buttons (`btn p-0`) at least 24px tall.

## Rules

Numbered so reviews can cite them.

1. **No Bootstrap JavaScript.** No `data-bs-toggle`/`dismiss`/`target`, no `bootstrap.bundle` or `window.bootstrap`. Dropdowns, modals, offcanvas and toasts are Bootstrap markup driven by React state and Motion. If a plugin is ever truly needed (ask first), import that single plugin in `useEffect` and dispose it on unmount.
2. **Reuse shared components** in `src/components/` before writing markup (the project's list is under Components in `.claude/theme.md`). When the same markup is needed a second time, make it a component (one folder each, `src/components/<name>/<name>.tsx`, with its `.module.css` beside it). Icons are inline SVGs with `currentColor`; no icon library.
3. **Bootstrap 5.3 names only.** No v4 classes (`ml-*`/`mr-*`, `pl-*`/`pr-*`, `float-left`, `text-left`, `badge-*`, `btn-block`, `form-group`, `custom-*`, `sr-only`, `no-gutters`, `thead-*`, `font-weight-*`). No deprecated 5.3 ones (`text-muted` → `text-body-secondary`, `navbar-dark`, `dropdown-menu-dark`, `btn-close-white`). Unsure? Check `node_modules/bootstrap/scss/`.
4. **Utilities before styles.** Use spacing, flex and display utilities. Inline `style` only for computed values. Anything else goes in a CSS Module next to the component (`*.module.css`), using `var(--bs-*)` and the font tokens. `globals.scss` is the only global stylesheet. No Tailwind.
5. **Light and dark.** Use adaptive classes and variables only:

   | Use this                                          | Not this                                    |
   | ------------------------------------------------- | ------------------------------------------- |
   | `bg-body` (surface), `bg-body-tertiary` (page)    | `bg-white`, `bg-light`                      |
   | `text-body`, `text-body-secondary`                | `text-dark`, `text-muted`, `text-black-50`  |
   | `badge border text-body-secondary`                | `text-bg-light`, `text-bg-dark`             |
   | `bg-*-subtle text-*-emphasis` for status          | `text-bg-danger` etc. on small badges       |
   | `var(--bs-tertiary-bg)`, `var(--bs-border-color)` | hex colours anywhere outside `globals.scss` |

   `text-primary` and `btn-outline-primary` are often too dim on a dark page: brand-coloured text uses a link or `var(--bs-link-color)`. Every colour is defined in `globals.scss` (the palette is in `.claude/theme.md`). Always allowed: `bg-white` behind third-party logos, which need white in both modes, and `viewport.themeColor` in `layout.tsx` (no CSS variables there). Other exceptions are listed in `.claude/theme.md`.

6. **Layout.** Pages start with rows, never another container. Responsive classes go small to large (`col-12 col-md-6`). Media queries use Bootstrap's breakpoints (`min-width` 576/768/992/1200/1400px), and touch-only sizing uses `@media (pointer: coarse)`. Design for a 390px phone first: no sideways page scroll (long chip rows scroll inside their own row), touch targets at least 44px on touch screens. **Page width and header:** every page except ones with their own full-screen or hero layout (a home page, a map) uses the project's page header component (`PageHeader` in `src/components/page-header/`; crew ships a starter) and the **full width of `.container`** on every screen: an `<h1>` with the page's plain name (`Admin`, `Updates`; no nicknames like "Mission control"), one short `text-body-secondary` line under it saying what the page is for (on every page, signed in or not), and an optional action beside the title. Never a narrower column inside it (`col-lg-8`, `max-width: 30rem`, `mx-auto` with a fixed width), so desktop uses its width and every page lines up with the header. Pages that legitimately use another frame are listed in `FRAME_EXCEPTIONS` (`e2e/project.ts`), never silently. **Lists of cards** (updates, posts, photos) are a grid that fills that width, `row g-3` with `col-12 col-md-6 col-lg-4` (one column on phones, two on tablets, three on desktops; each card `w-100` in a `d-flex` column so a row's cards are the same height), never one card stretched across a desktop. **Long lists are numbered pages**, not endless scrolling: 12 per page (whole rows of 1, 2 and 3), the project's pagination component under the grid (Previous, the numbers with "…" gaps, Next; 44px buttons; `aria-current="page"`), and the page in the address (`?page=2`) so Back and links work. Fixed elements render through a portal, and edge-to-edge ones respect `env(safe-area-inset-*)`. **Fill the row**, on every screen: controls that sit together (a search box and a filter, two fields) share the row's full width through the grid (`row g-2` with `col-12 col-md-6`, or `col-md-4` for three), never fixed widths that leave a gap at the end; one control alone takes the whole row; phones stack them full width. **Buttons share a row**, on every screen size: up to three side by side (equal widths on phones, the main action last, under the thumb), and a fourth starts a new row. Never stack buttons one per row full width. Phone sheets float 0.5rem in from the screen's edges. **Every popup has its title on the left and a close button (X) on the right** of its header, on phones, iPads and desktop. So no popup has its own Cancel or Close button: the footer holds only actions (Save, Delete, Edit), and a popup with nothing to do but read has no footer. The one exception is a confirmation ("Are you sure?"), where saying no keeps its own Cancel. On iPad and desktop a tall popup keeps its header and footer in view and scrolls its body.
7. **Accessibility is part of the look.** `<button>` for actions, links for navigation, never a clickable `div`. One `<h1>` per page, then headings in order. Every control has an accessible name (label, `aria-label` or `visually-hidden`). Keep focus rings. ARIA only for what HTML can't express. Accessible names add context the visual label leaves out ("Edit payment of 1,250.00 on 05 Mar 2026"). WCAG 2.2 AA is the floor; the **Accessibility checklist** below covers the parts a UI change breaks most often: dialogs, forms, live regions, keyboard, contrast, zoom and images.
8. **Overrides.** Theme changes go in `globals.scss`: prefer a Sass variable set **before** the import (check the name exists in `_variables.scss` / `_variables-dark.scss`), else a rule after it that sets component variables (`--bs-btn-bg`, ...). A CSS Module may restyle a Bootstrap class only under its own local class (`.actions :global(.btn)`). No `!important`, no edits in `node_modules`.
9. **Type.** Only the sizes in the project's type scale (crew's 12/14/16/18/20/24/36/48px, plus anything `.claude/theme.md` adds). In markup use headings, `small` and `fs-*`; in modules and inline styles use `var(--font-size-*)` (never `rem`/`px`). Form fields are always 16px, because iPhones zoom into smaller ones: never shrink a `form-control` or `form-select`, and don't use their `-sm` variants. Only the font weights `layout.tsx` loads. Money, counts and numbers that line up use `tabular-nums`.
10. **Theme components.** One `btn-primary` per group; its neighbours use `btn-soft`. Every Delete and Logout uses `btn-danger-soft` (never solid `btn-danger`). Plain `.card` already has radius, border and shadow (no `rounded-*` or `shadow` classes); a whole-card link gets press feedback (a pressable wrapper or `whileTap`). Status is an icon plus a word in `text-*-emphasis`, never colour alone; soft badges are for short urgent labels ("2 days left", "New"). **Moving between a section's sub-pages is always tabs** (`nav nav-underline border-bottom`, through the project's tabs component when it has one). Chips and segmented controls filter or switch views within one page (the path stays the same, only the query changes); they never link to another page.
11. **Motion: big and expressive on every device.** The site should feel like a native app: things visibly arrive, leave, slide and spring back, on iPhone, iPad and desktop alike. Build each animation touch-first (presses, swipes, sheets, page pushes), then make sure desktop gets the same animation plus its own feedback: hover lifts under `@media (hover: hover)`, swipes also work by mouse drag and arrow keys (with visible previous/next buttons), and nothing is touch-only. Hover is never the only feedback, since touch screens have none.
    - **View Transitions** (the browser's) for page and tab changes, not Motion, with their CSS in `globals.scss`. The navbar stays still.
    - **Motion** for everything inside a page. Use `m.*` from `motion/react`, never `motion.*` (strict `LazyMotion` throws). Reuse what the motion module exports (springs, reveal, list-item presets, a pressable wrapper, a count-up) and add new shared presets there the first time a page needs one, rather than inlining numbers in pages.
    - Every `.btn` and `.nav-link` already shrinks when pressed and springs back (`globals.scss`), and lifts on desktop hover; don't add `whileTap` to plain buttons. The exception is a button or row that is itself an `m.*` element: Motion's inline `transform` beats the CSS, so give it `whileTap={{ scale: 0.98 }}`.
    - Be generous: entrances 24–40px with a spring, list changes animated, numbers counting, progress bars filling, sheets and toasts springing. Motion answers an action, a page change or data arriving, and it never delays a tap (exits under 200ms). **Ambient loops** are welcome as decoration (a glow that breathes, an arc round an icon, the snow): slow (3s or more a cycle), small or in the background, never on text or a control being used, never the only sign of anything, never moving the layout, and off under `prefers-reduced-motion`. A large or distracting one also needs a way to stop it.
    - Animate `transform` and `opacity` (cheap on iPhone), not `top`/`height`/`margin`; use `layout` for reflow (skip it on long lists). Animated rows sit in `<AnimatePresence initial={false}>` with keyed children, or they drop in on every page load. Nothing may widen the page on a 390px phone while it moves (clip with `overflow-x: clip`).
    - Anything given a `view-transition-name` becomes its own stacking layer: check its `z-index` against menus and sticky toolbars.
    - Reduced motion: `MotionConfig reducedMotion="user"` drops Motion's transforms; anything else (a `width`) checks `useReducedMotion()` itself, View Transition slides fall back to fades, and any CSS transition or transform needs its own `prefers-reduced-motion` rule.

## Check the rendered page

Source alone can't show a clipped label, a 2.8:1 pair in dark mode, a card grid that loses a column, or a page 720px wide while every other page is 1232px. The project's UI audit renders the built `out/` in real browsers and measures it:

```bash
npm run ui:audit -- --project=mobile --project=mobile-dark --project=desktop
UI_ROUTES=/offers npm run ui:audit   # one route (PowerShell: $env:UI_ROUTES="/offers"; ...)
```

It writes `e2e-ui/<device>/report.md` and `report.json`, annotated screenshots (each finding outlined and numbered), and a frame table: content width and margins, h1 size and position, description line, nav height, first-section top, grid columns, buttons and the smallest tap target. It also reports the pages that don't line up with the site's median. `FRAME_EXCEPTIONS` in `e2e/project.ts` is for a page with its own layout (a home page, a map, a hero), not for drift.

Use it as evidence, not as a gate:

- **Seen:** a finding the audit measured or the screenshot shows. Name the screen, device and selector.
- **Read only:** a source finding. Say so.
- Confirm a reported contrast/overflow/overlap candidate in the screenshot or source before calling it a defect; the audit is deliberately conservative.
- The audit can't judge keyboard order, a screen reader, forced colours, 200% zoom or a real iPhone. Those stay manual checks; say which pages need them.
- After a fix, rebuild and rerun the audit for the touched screens; compare the frame row and the screenshot with the old one.

If the project has no `ui:audit` script, run `npx playwright test -c playwright.ui.config.ts` when `scripts/ui/` and `playwright.ui.config.ts` exist (copied from crew's templates). If neither exists, say the rendered check is unavailable rather than reviewing UI from source alone.

## Accessibility checklist

Use this with rule 7. It is the minimum for every page, popup and form; the full WCAG 2.2 rules are in the `crew:a11y` skill when the project has it.

- **Dialogs and sheets.** Use the project's dialog component, not a bare `div`. It has `role="dialog"` and `aria-modal="true"` (or a native `<dialog>` opened with `showModal()`), named by its title with `aria-labelledby`. On open, focus moves into it: the first field, else the title or the close button. Tab and Shift+Tab stay inside; the page behind is `inert`, not just covered. Escape closes it (a confirmation mid-write may ask first), the body doesn't scroll behind it, and focus returns to the control that opened it. Closing by the X, Escape, the backdrop or a footer action all return focus. Don't put a dialog inside a dialog; a second step replaces the first.
- **Forms.** Every field has a visible `<label for>`, never a placeholder used as its label. Help and error text are linked with `aria-describedby`; an invalid field has `aria-invalid="true"` and its error is announced (in a `role="alert"` region, or by focusing the first invalid field). Use the right `type` and `inputmode` (`email`, `tel`, `url`, `numeric`, `decimal`) and `autocomplete` tokens (`name`, `email`, `tel`, `street-address`, `one-time-code`, `current-password`, `new-password`). Mark required/optional and real constraints. Radio and checkbox groups sit in a `<fieldset>` with a `<legend>`. The submit button stays enabled unless there is a real reason; validate on submit, not on every keystroke, and never rely on colour alone.
- **Live regions and loading.** Toasts that report success are `role="status"` (polite); errors and failures are `role="alert"` (assertive). Keep the region mounted before the message arrives. Loading state is text or an `aria-busy` region, with the skeleton `aria-hidden`; don't announce the same thing twice. A dismiss button has a name ("Dismiss notification").
- **Keyboard.** Tab order follows the visual order, and every action and control is reachable and operable: Enter/Space activates, Escape closes, arrows move within tabs, menus, segmented controls and photo dialogs, Home/End jump to the first/last. Tabs use `role="tablist"`, `role="tab"`, `role="tabpanel"` with a roving `tabindex`; no keyboard trap; no drag-only or hover-only action. The focus ring is always visible and at least 3:1 against its surroundings. A skip link reaches the main content. A dialog's close button is reachable before its content in the tab order.
- **Contrast, forced colours and zoom.** Body text is at least 4.5:1, large text (24px, or 18.66px bold) and UI boundaries/focus at least 3:1, in light and dark. Check Windows high contrast (`@media (forced-colors: active)`): system colours, visible borders, no information lost. At 200% zoom (or a 320px-wide viewport) nothing is cut off or hidden and the page doesn't scroll sideways (a data table may scroll inside its own wrapper); text spacing still works; sticky headers and footers don't cover the focused control.
- **Images and media.** Every `<img>` has `alt`: what it shows, or `alt=""` when decorative. Give every image `width` and `height` (or a CSS `aspect-ratio`) so nothing jumps. The largest image above the fold gets `fetchpriority="high"` and is never lazy; images below it lazy-load. Under a static export `next/image` needs `images.unoptimized` or a custom loader, and still gives the dimensions, `sizes` and lazy defaults; ship the file at the size shown. Video and audio have captions or a transcript, no autoplay with sound, and a visible pause control.
- **Motion and timing.** Reduced motion is honoured (rule 11), nothing flashes more than three times a second, and a timed message gives enough time or can be paused. No keyboard or screen-reader flow depends on an animation finishing.

## Design judgement

- **Start from the job.** Who uses the page and for what, the one thing to see first (on a bill: the total and whether it's paid), and the main action. Screenshots show content and problems, not a style to copy.
- **Hierarchy and restraint.** One focal point per card or section; everything else smaller and quieter. Borders, dividers, badges and icons must carry information. No card inside a card, and no tinted panels in cards: group with spacing, small labels and thin dividers. Plain facts are text, not badges. Before finishing, remove one accessory.
- **States.** Every list has empty, loading (skeleton first, then a `progress` bar on reloads) and error states. Empty states say what to do next. Errors say what happened without apologising, and keep cached data on screen. Things that don't need attention step back (dashed, transparent).
- **Avoid generic patterns:** a small label above every heading, ALL-CAPS labels, long `A · B · C` meta strings (write a phrase: "Paid by Sam on 27 Jan"), arrows appended to button text, identical cards for things that aren't a list, gradient washes, jargon the user didn't choose.
- **Writing.** Plain words, the user's names for things, sentence case, active verbs ("Edit bill"). Popups: the title says what it does ("Add person", "Edit Sam Perera": the thing's name when it has one, else "Edit payment"), and the main button is just "Add" or "Save" ("Add anyway" after a warning), since the title already names the thing. Tests find buttons by these names (`getByRole`), so no `data-testid`. The same action keeps its name in its toast. Each line does one job.

## Before you finish

1. Build and run the UI audit for the changed screens (the "Check the rendered page" section), read its report and screenshots, and fix what it confirms. Say **seen** for what the audit rendered and **read only** for what it didn't.
2. Check the page at about 390px and 1360px, in light and dark mode: hierarchy at a glance, one primary per group, no sideways scroll, dark-mode contrast, tap targets, focus rings, empty and error states. For signed-in pages, serve it the way `CLAUDE.md` describes.
3. Use it with the keyboard: Tab to every control, open and close each dialog, check the focus visible, trapped and returned, and Escape. At 200% zoom (or 320px wide), check nothing is cut off. A screen reader is the owner's check: say what you couldn't verify.
4. Run `npm run lint:repo` and `npm run lint:out` (after a build), then the project's full check (the gate command in `CLAUDE.md`).
5. Report what changed and what you couldn't check (states the local data lacks, real devices, screen readers).
