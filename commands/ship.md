---
description: "Ships the current change: read-only review, then the rendered UI check when it touches UI, then the gate, then a look at the deployed result."
argument-hint: [what shipped, or leave empty for the working tree]
allowed-tools: Read, Grep, Glob, Bash, PowerShell, Edit, Write, Agent
---

Ship the current change with evidence at each step. `$ARGUMENTS` names what shipped; empty means the working tree.

1. **Review first, read-only.** Run the `crew:review` agent on the change (`git diff HEAD` plus untracked files, and unpushed commits). If it finds a blocking problem, stop and report it; fix it only when the user asks. Note the files it flags as UI.
2. **Render the UI change.** If the change touched a `.tsx`, a CSS Module or `globals.scss`, run the `crew:bootstrap` UI review, not a source read: the UI audit's screenshots, DOM metrics and page frame (`npm run ui:audit`, or `/crew:ui <route>`). A source-only pass is not a UI review. Confirm the frame still matches the site's other pages and that nothing new appeared.
3. **Run the gate.** Run the project's gate command from `CLAUDE.md` (`npm run check` unless it says otherwise), including the built-output checks: `npm run build`, `npm run lint:out` and, when the project has it, `npm run csp:check`, `npm run seo:check` and `npm run frame:check`. Fix what fails. Don't skip a step to get a green run; say which steps the project doesn't have.
4. **Ship.** Use the `crew:build` agent to commit and push under the project's policy (never commit a secret, a database copy or a screenshot). Watch the CI run it starts.
5. **Look at the result.** After a successful deploy, screenshot the changed public routes on the live site with `node scripts/preview/shot.mjs` and read them. A blank page, missing content, a layout broken at one width, or a console/CSP error is a failed deploy: report it, don't patch production. A private route needs a signed-in check: say so, and point at the local UI audit.
6. **Report** what shipped, the evidence at each step (review verdict, audit totals and frame, gate result, deploy and live check), and what is still unseen (a real device, a screen reader, a private page's live look).
