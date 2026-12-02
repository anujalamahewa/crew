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

This project's part of the `crew:bootstrap` skill (from the [crew](https://github.com/anujalamahewa/crew) plugin): its own theme values, components, motion, allowed exceptions and known UI backlog. Everything else is the skill's shared theme (`src/styles/_crew-*.scss`). Where this file and the skill differ, this file wins. The values live in `src/app/globals.scss`; change a value there and here together.

## Setup

- `layout.tsx` wraps pages in `<main className="container <...>">`, loads Poppins and sets `data-bs-theme` before first paint (<how: a toggle, the system setting>).
- `npm run lint:repo` (`scripts/repo/check-repo.mjs`) fails on a raw font size and on a form field under 16px.

## Typography

The shared scale. <Extra tokens, if any, e.g. a countdown figure token for the homepage only; crew already has `display` (48px, phone 36px) for a homepage name.>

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

- `$container-max-widths` <the shared 1200px, or the project's>.
- <How sub-pages are tabs here: the tabs component, which pages.>

## Components

Shared components in `src/components/` to reuse before writing markup (rule 2), e.g.:

- `<Sheet>`: dialogs and bottom sheets, title left and close (X) right
- `<ConfirmDialog>`: "Are you sure?"
- `<Tabs>`: between sub-pages
- `<EmptyState>`, `<LoadError>`, `<Skeleton>`: list states
- Icons in `src/components/icons/icons.tsx`: inline SVGs with `currentColor`
- `<Snow>` (`src/components/snow/`, from crew's templates): December snow piling on the footer, off under reduced motion. Its looping animation and the `--snow-*` colours in `snow.module.css` are allowed exceptions (rules 5 and 11).

## Motion

- Presets in `src/components/motion/motion.tsx`: <what it exports>.
- <View Transitions: set up or not.>

## Allowed exceptions

Rule breaks that are on purpose, so reviews don't report them:

- `viewport.themeColor` in `layout.tsx` (rule 5: no CSS variables there)

## Known backlog

Pre-existing UI findings left for later, so reviews don't report them as new. The `crew:bootstrap` agent adds a row when a finding is left for later and removes it when fixed.

None right now.
