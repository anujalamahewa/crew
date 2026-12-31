# Theme values

<!--
Template from the crew plugin's bootstrap skill. Copy it to the project as
.claude/theme.md, replace every <placeholder> with the values in
src/app/globals.scss, and delete what the project doesn't have.
List only what's the project's own: the shared theme (type scale, buttons,
corners, cards, shadows, spacing, status colours) is in the skill, under
"Shared theme", and in src/styles/_crew-*.scss. Keep this file in step with
globals.scss.
-->

This project's part of the `crew:bootstrap` skill (from the [crew](https://github.com/anujalamahewa/crew) plugin): its own theme values, components, motion and allowed exceptions. UI findings left for later go in the workspace backlog (`backlog.md` in the folder above this repo). Everything else is the skill's shared theme (`src/styles/_crew-*.scss`). Where this file and the skill differ, this file wins. The values live in `src/app/globals.scss`; change a value there and here together.

## Setup

- `layout.tsx` wraps pages in `<main className="container <...>">`, loads Poppins and sets `data-bs-theme` before first paint (<how: a toggle, the system setting>).
- `npm run lint:repo` (`scripts/repo/check-repo.mjs`) fails on a raw font size, a form field under 16px, a fixed theme colour, a raw hex, `motion.*`, a literal inline style, `!important` and a removed outline. `npm run lint:out` (`scripts/repo/check-out.mjs`) does the same after a build for Bootstrap JS and v4/deprecated classes in `out/`.
- `npm run ui:audit` renders every screen and popup in the devices below, writes `e2e-ui/<device>/report.md` with screenshots and a table of each page's frame. `npm run frame:check`, in the gate, fails a page outside the frame every site shares. `FRAME_EXCEPTIONS` in `e2e/project.ts` lists the pages that leave the shared frame on purpose, which rules, and why (<e.g. "/play": no header, a full-screen game>).

## Typography

The shared scale. <Extra tokens, if any, e.g. a bigger figure for one page; crew already has `display` (48px, phone 36px) for figures like a countdown. Page titles are the plain `h1` everywhere.>

## Colours

| Role           | Light  | Dark   | Bootstrap class / variable                    |
| -------------- | ------ | ------ | --------------------------------------------- |
| Primary        | <#hex> | <#hex> | `btn-primary`, `$primary`                     |
| Links          | <#hex> | <#hex> | `--bs-link-color`                             |
| Page           | <#hex> | <#hex> | `bg-body-tertiary`, `--bs-tertiary-bg`        |
| Surface        | <#hex> | <#hex> | `bg-body`, `--bs-body-bg` (cards, navbar)     |
| Border         | <#hex> | <#hex> | `border`, `--bs-border-color`                 |
| Text           | <#hex> | <#hex> | `text-body`, `--bs-body-color`                |
| Secondary text | <#hex> | <#hex> | `text-body-secondary`, `--bs-secondary-color` |

Hover, active and focus colours are derived from these by Bootstrap. Status colours are the shared ones <unless: list the ones that differ>.

## Layout

- `$crew-page-width` <standard (the whole window with 3rem margins from lg, up to 1600px with 6rem more each side from xxl) or narrow (3rem margins from lg, never wider than 1100px), and why; `_crew-layout.scss` sets the width from it, and a project never sets its own>.
- <How sub-pages are tabs here: the tabs component, which pages.>

## Components

Shared components in `src/components/` to reuse before writing markup (rule 2), e.g.:

- `<PageHeader>` (`src/components/page-header/`, crew's starter): the one `<h1>`, the description line, an optional action and a slot for tabs; every normal page uses it on the full `.container` width
- `<SiteFooter>` (`src/components/site-footer/`, crew's starter): centred; the name and year and the credit, one line on iPad and desktop, one line each on phones
- `<Sheet>` + `<SheetFooter>` (`src/components/sheet/`, crew's shared files): dialogs, centred on every device (never a bottom sheet), title left and close (X) right; Back closes them
- `<PopupPanel onClose={…}>` (`src/components/popup-panel/`, crew's shared file): the moving part of `<Sheet>` and every dialog; grows from the tap, closes on Back, and keeps the page behind inert
- `<Swipe>`, `<CountUp>`, `<Morph>` (`src/components/swipe/`, `count-up/`, `morph/`, crew's shared files): <the ones this project uses, and where>
- `<ConfirmDialog>`: "Are you sure?"
- `<Tabs>`: between sub-pages
- `<EmptyState>`, `<LoadError>`, `<Skeleton>`: list states
- Icons in `src/components/icons/icons.tsx`: inline SVGs with `currentColor`

## Motion

- Shared springs, exits and `stagger()` in `src/components/motion/presets.ts` (crew's, never edited here); the project's own in `src/components/motion/motion.tsx`: <what it exports>.
- <View Transitions: set up or not.>

## Allowed exceptions

Rule breaks that are on purpose, so reviews don't report them:

- `viewport.themeColor` in `layout.tsx` (rule 5: no CSS variables there)
