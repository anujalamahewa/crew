# Theme

<!--
Template from the crew plugin's bootstrap skill. Copy it to the project as
.claude/theme.md, replace every <placeholder> with the values in
src/app/globals.scss, and delete what the project doesn't have.
The bootstrap skill and agent read this file; keep it in step with globals.scss.
-->

The project's theme values, its shared components, its allowed exceptions and its known UI backlog. The values live as Bootstrap Sass variables in `src/app/globals.scss`; change a value there and here together.

## Typography

- Font: **<font>**, loaded with `next/font/google` in `src/app/layout.tsx`. It's the only font. Don't add another.
- Weights: <400, 600, 700>, the ones loaded in `layout.tsx`. Don't use a weight that isn't loaded.
- Line height: <1.4> for headings, <1.6> for body text.

Text uses **only these sizes: <12, 14, 16, 18 and 20px>**. `globals.scss` pins every size Bootstrap would otherwise compute (`$font-size-sm`/`-lg`, `$h1`–`$h6`, lead, badge, legend, ...). Never write a size by hand: in markup use the elements and classes below, in a CSS Module or inline style use the tokens.

| Token                      | Size   | Same as                  |
| -------------------------- | ------ | ------------------------ |
| `var(--font-size-small)`   | <12px> | `<small>`, `.small`      |
| `var(--font-size-body)`    | <14px> | body text                |
| `var(--font-size-h3)`      | <16px> | `<h3>`                   |
| `var(--font-size-h2)`      | <18px> | `<h2>`                   |
| `var(--font-size-h1)`      | <20px> | `<h1>`                   |
| `var(--font-size-input)`   | 16px   | text boxes and dropdowns |

| Use           | Element / class             | Size   | Weight |
| ------------- | --------------------------- | ------ | ------ |
| Page title    | `<h1>` (one per page)       | <20px> | <700>  |
| Section title | `<h2>` or `.h2`             | <18px> | <700>  |
| Card title    | `<h3>` or `.h3`             | <16px> | <700>  |
| Body          | default                     | <14px> | 400    |
| Small / meta  | `<small>`, `.small`, `.badge` | <12px> | 400  |
| Button        | `.btn`                      | <14px> | <600>  |
| Typed input   | `.form-control`, `.form-select` | 16px | 400  |

Form fields are always 16px: iPhones zoom the whole page into any smaller field when it's focused.

## Colours

| Role           | Light   | Dark    | Bootstrap class / variable                    |
| -------------- | ------- | ------- | --------------------------------------------- |
| Primary        | <#hex>  | <#hex>  | `btn-primary`, `$primary`                     |
| Links          | <#hex>  | <#hex>  | `--bs-link-color`                             |
| Page           | <#hex>  | <#hex>  | `bg-body-tertiary`, `--bs-tertiary-bg`        |
| Surface        | <#hex>  | <#hex>  | `bg-body`, `--bs-body-bg` (cards, navbar)     |
| Border         | <#hex>  | <#hex>  | `border`, `--bs-border-color`                 |
| Text           | <#hex>  | <#hex>  | `text-body`, `--bs-body-color`                |
| Secondary text | <#hex>  | <#hex>  | `text-body-secondary`, `--bs-secondary-color` |

Hover, active and focus colours are derived from these by Bootstrap. Don't define them separately.

### Semantic

| Meaning | Colour | Soft background (light) | Text on soft background (light) |
| ------- | ------ | ----------------------- | ------------------------------- |
| Success | <#hex> | <#hex>                  | <#hex>                          |
| Danger  | <#hex> | <#hex>                  | <#hex>                          |
| Warning | <#hex> | <#hex>                  | <#hex>                          |
| Info    | <#hex> | <#hex>                  | <#hex>                          |

Status badges use `badge bg-*-subtle text-*-emphasis`. In dark mode Bootstrap generates matching soft backgrounds and lighter text.

## Buttons

| Action      | Classes                     | Look                                         |
| ----------- | --------------------------- | -------------------------------------------- |
| Primary     | `btn btn-primary`           | filled brand colour, white text              |
| Secondary   | `btn btn-outline-secondary` | neutral grey border and text, fills on hover |
| Quiet       | `btn btn-soft`              | faint tint of the text colour, no border     |
| Destructive | `btn btn-danger-soft`       | soft red background, red text                |

Small buttons inside list rows keep a 36px minimum height (44px on touch screens).

## Corners

| Variable              | Size   | Used by                  |
| --------------------- | ------ | ------------------------ |
| `$border-radius-sm`   | <6px>  | `btn-sm`, small inputs   |
| `$border-radius`      | <8px>  | buttons, inputs, selects |
| `$border-radius-lg`   | <12px> | `btn-lg`, `rounded-3`    |
| `$card-border-radius` | <12px> | cards                    |
| modal                 | <16px> | dialogs and sheets       |

## Shadows

Set as `$box-shadow-sm`, `$box-shadow` and `$box-shadow-lg`, with deeper values for dark mode. Use them through `shadow-sm` / `shadow` / `shadow-lg` or `var(--bs-box-shadow*)`.

| Level | Used for                                    |
| ----- | ------------------------------------------- |
| `sm`  | cards, chips, search box, stuck toolbar     |
| base  | hovered interactive cards                   |
| `lg`  | floating things: dropdowns, toasts, dialogs |

## Spacing

Bootstrap's spacing utilities: `1` = 4px, `2` = 8px, `3` = 16px, `4` = 24px. Avoid `5` (48px) except for large empty states. For 12px in a CSS Module, use `0.75rem`.

## Layout

- The page is `<main className="container ...">`; `$container-max-widths` sets its width.
- A page opens with its `<h1>` and a one-line `text-body-secondary` description, then `mb-4` before the content.
- Sub-pages of a section are tabs (`nav nav-underline border-bottom`).

## Components

Shared components in `src/components/` to reuse before writing markup (rule 2), e.g.:

- `<Sheet>`: dialogs and bottom sheets, title left and close (X) right
- `<ConfirmDialog>`: "Are you sure?"
- `<Tabs>`: between sub-pages
- `<EmptyState>`, `<LoadError>`, `<Skeleton>`: list states
- Motion presets in `src/components/motion/motion.tsx`

## Allowed exceptions

Rule breaks that are on purpose, so reviews don't report them:

- `viewport.themeColor` in `layout.tsx` (rule 5: no CSS variables there)

## Known backlog

Pre-existing UI findings left for later, so reviews don't report them as new. The bootstrap agent adds a row when a finding is left for later and removes it when fixed.

None right now.
