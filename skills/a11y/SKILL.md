---
name: a11y
description: WCAG 2.2 AA rules for Bootstrap pages - dialogs and sheets (focus trap, initial and return focus, Escape, inert background, scroll lock), forms (labels, descriptions, errors, autocomplete, inputmode, grouping), live regions and loading, keyboard patterns for tabs/menus/photo dialogs, semantics and ARIA, contrast and forced colours, 200% zoom and reflow, target sizes, motion and timing, media. Use when building or reviewing a page, component, form, dialog, menu or animation, or when asked about accessibility, keyboard use, screen readers, contrast or zoom.
---

# Accessibility: WCAG 2.2 AA

Shared rules for the Bootstrap sites in this workspace. Accessibility is part of the design, not a pass at the end: a page that can't be used with a keyboard or a screen reader is unfinished. The target is **WCAG 2.2 level AA**, with the parts this codebase breaks most often called out. The `crew:bootstrap` skill's "Accessibility checklist" is the short version for a UI change; this skill is the full reference behind it.

**The project comes first.** `CLAUDE.md` and `.claude/theme.md` hold its components, exceptions and design decisions and win over this skill. Where the project uses Bootstrap 5.3, a native element or a Bootstrap component is preferred over a hand-built ARIA widget; Bootstrap's JavaScript is not loaded in these projects, so its interactive components (modal, dropdown, offcanvas, tooltip) need their own behaviour before use.

## Principles

- **Native first.** `<button>` for an action, `<a href>` for navigation, `<input>`/`<select>`/`<textarea>` for fields, `<dialog>` for a dialog, `<table>` for tabular data. ARIA is for what HTML can't express; a wrong role is worse than none.
- **One name, one purpose.** Every control has an accessible name that matches its visible label (or starts with it), plus context when several look alike ("Edit payment of 1,250.00 on 05 Mar 2026").
- **Everything works with a keyboard and a screen reader.** A pointer-only or hover-only path is a finding, even if a mouse user never notices.
- **The same content in every mode.** Light, dark, high contrast, 200% zoom and reduced motion show the same information; nothing is conveyed by colour or animation alone.

## Dialogs and sheets

Use one dialog component per project (Bootstrap's modal markup or a native `<dialog>`), and fix behaviour there, not on each page.

- **Name:** `role="dialog"` + `aria-modal="true"` + `aria-labelledby` pointing at the title (or a native `<dialog>` with an accessible name). A confirmation that interrupts is `alertdialog`. Don't put a dialog inside a dialog; a second step replaces the first.
- **Open:** move focus into the dialog: the first field, else the title (with `tabindex="-1"`) or the close button. The close button comes before the content in the tab order. Body scroll is locked; the page behind is `inert` (or `aria-hidden` on the non-dialog siblings), not just visually covered.
- **While open:** Tab and Shift+Tab cycle inside; no focus escapes to the page behind. Escape closes (a confirmation mid-write may ask first). Don't trap focus in a dialog that isn't open.
- **Close:** the X, Escape, the backdrop and a footer action all close the same way, return focus to the control that opened it and unlock scroll. A destructive action asks before closing, and the question is reachable and named.
- **A native `<dialog>`:** open with `showModal()`, listen for `cancel`/`close`, and return focus yourself; `showModal()` locks the background but does not label or return focus for you. `autofocus` on the first field is fine.

## Forms

- **Labels:** every field has a visible `<label for="...">`. A placeholder is never the label. A field whose purpose isn't obvious has help text linked with `aria-describedby`.
- **Errors:** on submit, validate; focus the first invalid field or an error summary; that field gets `aria-invalid="true"` and its error text is linked with `aria-describedby` and announced (in a `role="alert"` region, or by moving focus to it). Don't validate on every keystroke and don't clear a good value on a failed submit. Never rely on red alone; the error is text.
- **Required and constraints:** mark required/optional in the label or help, and use real constraints (`required`, `min`, `max`, `minlength`, `pattern`, `type`). A field that accepts 10 to 100 has that in its help, not only in a toast after submit.
- **Input types and hints:** the right `type` (`email`, `tel`, `url`, `number`), `inputmode` (`numeric`, `decimal`, `tel`, `email`), and `autocomplete` tokens (`name`, `email`, `tel`, `street-address`, `one-time-code`, `current-password`, `new-password`, `bday`). A date has a real date control or a clearly formatted text field.
- **Groups:** radio and checkbox groups sit in a `<fieldset>` with a `<legend>`; a segmented control is a radio group or tabs with the right keyboard pattern, not a row of buttons. A stepper has a text input or a value that can be typed, not only +/− buttons.
- **Submission:** the submit button stays enabled unless there is a real reason; a disabled one is explained. A failed request shows an error next to the form and keeps the input. The button's busy state is text or `aria-busy`, not only a spinner.
- **Authentication (2.2):** don't require a cognitive test (a puzzle, remembering a code) when a paste, a password manager or a one-time code would do. Allow pasting into password and code fields. Redundant entry (2.2): don't ask for the same information twice in one flow.
- **Consistent help (2.2):** help, contact and cancel controls appear in the same relative place on every page that has them.

## Live regions, loading and status

- **Toasts and results:** success is `role="status"` (polite), an error or failure is `role="alert"` (assertive). The region exists in the DOM before the message arrives; changing its text is what announces it. Don't put the same message in two live regions.
- **Loading:** a visible "Loading…" or an `aria-busy="true"` region, with the skeleton `aria-hidden="true"`; when the data arrives, remove the busy state and let the content be read. A refresh that keeps the old data shouldn't announce the whole page again.
- **Counts and timers:** a countdown or a changing figure that matters is readable on demand; a live announcement every second is noise. A time limit can be extended or turned off (2.2.1), unless it's a real security limit.
- **Dismiss:** a close/dismiss button has a name ("Dismiss notification"), and the message can be reached and read before it disappears or is dismissed.

## Keyboard and focus

- **Order:** tab order follows the visual order; every action and field is reachable and operable. Enter/Space activates a button; Escape closes a dialog/menu; arrows move within tabs, menus, segmented controls, a photo dialog and a listbox; Home/End jump to the first/last. Tab leaves a composite widget as one stop; the active item gets the roving `tabindex="0"`, the rest `-1`.
- **Tabs:** `role="tablist"` with `role="tab"` children, `aria-selected`, `aria-controls`, and `role="tabpanel"` with `aria-labelledby`; arrow keys move, Home/End jump, Tab goes to the panel. The panel is in the DOM; don't unmount the active one on focus.
- **Menus and popovers:** the trigger has `aria-expanded` and `aria-controls`; Escape closes and returns focus; arrows move; a click outside closes. A CSS-only hover menu is not enough on a phone.
- **Focus visible:** never `outline: none` without a replacement. The ring is at least 3:1 against its background and isn't hidden under a sticky header or footer (2.4.11). A skip link to the main content is the first tab stop: `<JumpLink to="content">` (`src/components/jump-link/`, crew's shared file), like every link within a page. A plain `<a href="#…">` breaks Back once the visitor goes on to another page.
- **No traps:** a keyboard user can always leave a widget with Tab (except a modal dialog, where Escape is the exit). No shortcut fires while typing in a field; no single-character shortcut can't be turned off (2.1.4).
- **Target size (2.5.8):** a pointer target is at least 24 × 24 CSS px, and 44 × 44 is the aim on phones. Links inside a sentence and a native control's default size are exceptions; a tiny icon button is not. Spacing counts: a 20px button with 4px clear on every side can pass, but don't rely on it.
- **Dragging (2.5.7):** a drag interaction (reorder, slider, map) has a single-pointer alternative (buttons, a menu, arrow keys).
- **Focus not obscured (2.4.11):** a sticky header, cookie bar or fixed footer must not cover the focused field or button, including when the on-screen keyboard is open.

## Structure and semantics

- **Landmarks:** one `<main>`, a `<header>`/`<nav>`/`<footer>` as appropriate, and a skip link. A page has one `<h1>`; headings descend without skipping levels and describe their section; don't use a heading for size.
- **Lists and tables:** a real `<ul>`/`<ol>` for a list, `<table>` with `<caption>`, `<th scope>` and a header row for data; don't use a table for layout. A responsive table may scroll inside its own wrapper.
- **Links and buttons:** a link navigates (has an `href`), a button acts. A link that opens a new tab says so; a download says what it is and its type/size when it matters.
- **Images:** every `<img>` has an `alt`: what it shows, or `alt=""` when it's decorative. An icon-only button has an `aria-label` or visually hidden text. A complex image (a chart, a map) has a text alternative nearby. An SVG used as an icon is `aria-hidden="true"` with a text label on the control.
- **ARIA:** use it only when native HTML can't do the job, and keep the role's required states/properties in step (a `role="tab"` needs `aria-selected`; an `aria-expanded` trigger needs the state updated). Don't put `aria-hidden` on something focusable, and don't add `role="button"` to a `<button>`.
- **Language:** `<html lang="en">` (or the page's language); a phrase in another language gets `lang`. A page title is unique and describes the page.
- **Zoom and reflow:** at 200% zoom (or a 320px-wide viewport) content reflows into one column with no sideways scrolling, except a data table or a wide figure inside its own scroll container. Text spacing (line height 1.5, letter/word spacing, paragraph spacing) doesn't clip content. A fixed width or height in `px` on a text container is a common cause.
- **Orientation:** a phone in landscape shows the same content; don't lock orientation.

## Contrast, colour and forced colours

- Body text is at least 4.5:1 against its background; large text (24px, or 18.66px bold) and UI boundaries, icons and focus rings at least 3:1, in light and dark. Placeholder text is text and needs the same contrast.
- Colour is never the only signal: an error has text and an icon, a status has a label, a selected tab has more than a colour change.
- Windows high contrast / forced colours (`@media (forced-colors: active)`): use system colours, keep borders and focus visible, and check that a background image or SVG doesn't disappear. Don't set a background without a border if the border is the only boundary.
- A dark theme is a second design, not an inversion: check every token, image and shadow in both. Bootstrap's `data-bs-theme` variables are the starting point; a raw hex in a module is a finding unless it's an allowed illustration.

## Motion, timing and media

- **Reduced motion:** honour `prefers-reduced-motion` for transforms, parallax, autoplay and looping animation. Keep the same markup, stop the motion in CSS/MotionConfig; a render-time branch causes a hydration mismatch and a different page for a screenshot.
- **Flashing:** nothing flashes more than three times a second. A moving or blinking element that lasts more than 5 seconds can be paused, stopped or hidden (2.2.2).
- **Autoplay:** no sound autoplays; a video that autoplays is muted and has a visible pause. A carousel doesn't advance on its own without a pause control.
- **Media:** video has captions; audio has a transcript; a video with important visual information has audio description or a described alternative. A player's controls are keyboard reachable.
- **Animation as information:** no flow depends on an animation finishing; the content is there for a reduced-motion user and a screen reader.

## How to check

1. **Keyboard:** Tab through the page from the top. Every control gets a visible focus, the order matches the page, Enter/Space works, Escape closes each dialog, arrows work in tabs/menus, focus returns after a dialog. Try it at 390px with the on-screen keyboard in mind.
2. **Zoom and reflow:** 200% browser zoom and a 320px viewport; no sideways scroll (except a data table's own wrapper), nothing clipped, text spacing still works, sticky elements don't cover the focused control.
3. **Contrast:** check body, secondary, placeholder, disabled, link, button and focus colours in both themes with a contrast tool; check forced-colours mode in Windows if you can.
4. **Screen reader:** a real screen reader is the owner's check. Say what you couldn't verify rather than claiming it works.
5. **Automated tools:** axe/Lighthouse catch missing labels, alt text and contrast, but not focus order, a trap or a confusing announcement. Use them as a first pass, not the review.
6. The project's e2e checks tap targets (24px failed, 44px noted) and console errors; they don't check keyboard or screen readers.

## Rules for you

- Fix the component, not each page: a dialog's focus behaviour belongs in the dialog component, a field's label/error in the field component.
- Don't add ARIA that repeats native semantics, don't remove a focus outline, don't use `aria-hidden` on focusable content, and don't build a modal without Escape and return focus.
- Don't claim a screen reader or a real device was tested when it wasn't. Name the pages that need a manual keyboard, zoom, forced-colours or screen-reader check.
- Don't "fix" contrast by changing the design app-wide without the owner; list the token and the required ratio as a decision.
- Keep the project's theme: a new colour or size goes in `globals.scss` and `.claude/theme.md`, not a module. `crew:bootstrap` owns the visual review, `crew:security` the headers and CSP.
