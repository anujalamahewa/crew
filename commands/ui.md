---
description: Audits the UI of one route (or the whole site) with rendered evidence - annotated screenshots, DOM metrics, contrast, focus, the shared frame and how the pages compare - or walks through a task on a phone and counts the taps, then reports what is wrong and fixes it when asked.
argument-hint: [route, e.g. /offers, or a task, e.g. walk add a bill]
allowed-tools: Read, Grep, Glob, Bash, PowerShell, Edit, Write, Agent
---

Run the rendered UI review for `$ARGUMENTS` (the whole site when it's empty), using the `crew:bootstrap` agent. A source read is not a UI review.

**A task instead of a route** (it starts with `walk`, or describes something to do): build as in step 1, then have the agent follow its "Walk a task" section instead of steps 2 to 5, and report its steps table, totals and changes. Step 6 still applies.

1. **Build what the audit reads.** The audit serves `out/` through `wrangler pages dev`, not `next dev`. If `out/` is missing or older than `src/`, run the project's build. If the project has a database and `e2e/project.ts` sets `SIGN_IN_AS`, run `npm run db:pull` first so signed-in pages render real data.
2. **Run the audit** for the devices that matter (the changed route only, when one was given):

   ```bash
   npm run ui:audit -- --project=mobile --project=mobile-dark --project=desktop
   ```

   To limit it to one route, set `UI_ROUTES` (`UI_ROUTES="/offers" npm run ui:audit ...`; PowerShell: `$env:UI_ROUTES="/offers"; npm run ui:audit ...`). If the project has no `ui:audit` script, use `npx playwright test -c playwright.ui.config.ts` when `scripts/ui/` and `playwright.ui.config.ts` exist. If neither exists, stop and say the project hasn't synced crew's UI templates - don't fall back to reading source.
3. **Read `e2e-ui/<device>/report.md`**, then the annotated screenshots for the blocking and should-fix findings. Look at every frame-table entry and every "pages that don't line up" row: a page that drifted from its peers is a finding even when it looks fine alone.
4. **Judge, don't just repeat.** Confirm each audit candidate in the screenshot or source before calling it a defect. Keep **seen** (audit or screenshot, with the selector) apart from **read only** (source). Check the states the audit can't reach - loading, empty, error, a dialog's focus trap and Escape - in source, and say they are read only.
5. **Report** in the `crew:bootstrap` format: result, rendered screens and devices, a findings table with evidence and severity, then **Needs a decision**, **Not seen / check by hand** (keyboard, screen reader, 200% zoom, real devices) and **Instructions to update** for `CLAUDE.md` or `.claude/theme.md`.
6. Fix only if the user asked. After a fix, rebuild, rerun the audit for the touched screens, and compare the report and frame row with the old one: the finding is gone, the frame still matches, and nothing new appeared. Run `npm run lint:repo`, `npm run lint:out` and the project's gate. Don't commit.
