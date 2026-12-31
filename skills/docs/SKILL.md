---
name: docs
description: Keeps a project's docs true to its code - the required CLAUDE.md sections (Commands, Checks, Deployment, Git workflow, Sign-in), the gate and every npm script it names, the dev/test/API ports, .claude/theme.md's colours and tokens against globals.scss, and .claude/crew-templates.json's own files. Runs a read-only check script and reports what is stale or missing. Use after setup, after a command/port/theme/route change, or when asked to review CLAUDE.md, the docs or a project's documentation.
---

# Docs that match the code

A stale instruction is worse than no instruction: the next agent runs a command that no longer exists, trusts a port that moved, or edits a file the project keeps its own way. This skill checks the mechanical parts and tells you what a person still has to write.

**The project comes first.** `CLAUDE.md` describes the project; this skill checks that the description is still true. Fix the doc or the code, whichever is wrong, but don't change code to match a stale sentence. A missing section is not a reason to invent a value: read the repo, the workflow and the config.

## The check

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/docs/check.mjs" [project-dir] [--crew <crew-dir>] [--json]
```

From a crew checkout: `node skills/docs/check.mjs <project> --crew .`. It is read-only and exits 1 on a problem, 0 when the docs match the code. `--json` is for another tool. `--crew` also compares the dev port with crew's README Local ports table.

It checks:

1. **`CLAUDE.md` sections.** `Commands` (or `Setup and commands`), `Checks`, `Deployment` and `Git workflow`; `Sign-in` when `src/lib/sign-in/` or `functions/api/auth/` exists.
2. **The gate and scripts.** The `Gate:` line names an npm script (usually `check`); that script exists and every `npm run <name>` it or its child scripts call exists. Every `npm run <name>` mentioned in `CLAUDE.md` exists too.
3. **Ports.** `package.json`'s `dev -p <port>` equals `e2e/project.ts`'s `PORT`; `dev:api`'s port equals the `/api` proxy target in `next.config`; with `--crew`, the crew README's port row.
4. **Theme.** Every hex colour and `--app-*` token in `.claude/theme.md` appears somewhere under `src/` (a colour only in a module, not `globals.scss`, is theme drift). A theme value that exists only in the doc is a typo or an unimplemented design. A value Bootstrap computes from another (the auto-lightened dark link) is skipped when its line says computed, derived or automatically; write it that way rather than making the code repeat it. Every component in the **Components** section (`<Sheet>`, `<PageHeader>`, a `src/components/...` path) still exists under `src/components/`.
5. **Templates.** Every file under `own` in `.claude/crew-templates.json` exists; the file is valid JSON.
6. **Notes, not failures:** no `public/_headers`, no API middleware, no SessionStart hook. These are decisions for `crew:security`/`crew:setup`, not doc errors.

## What to fix

- **A missing section:** add it with the project's real values. `Deployment` covers CI, the Pages project, secrets, migrations and the push policy; `Git workflow` the branch and the push rule; `Sign-in` who may sign in and what is admin-only. Use `crew:setup`'s section list.
- **A stale command:** update `CLAUDE.md` (and `README.md` if it has one) to the script that exists. If the script was meant to exist, add it; don't leave a command in the gate that can't run.
- **A gate that doesn't match:** the gate is one command that runs what CI runs, after a build. If CI runs a step the local gate doesn't, add it or say in `CLAUDE.md` why it's skipped. The e2e tests and the UI audit stay out of the gate; the frame check (`npm run frame:check`) is in it.
- **A port mismatch:** decide which is right. `package.json`'s dev script and `e2e/project.ts` share the project's port; `dev:api` and the Next proxy share the internal one. A new project takes a free port from crew's README table, then updates the Google client (owner task) and the table.
- **A theme mismatch:** move a hex to `globals.scss` (or the shared `_crew-*.scss` if it's a shared value), add the `--app-*` token where it belongs, or correct `.claude/theme.md`. Keep the table and the code in the same change.
- **An `own` file that's gone:** remove it from `.claude/crew-templates.json`, or restore the copy if the project still needs it. Don't list a file just to silence the drift hook.

## What the check can't see

- Whether the words are true: a page description, an access rule, a data note. Read the page/route and the API; the script only knows names and values.
- A missing route in `Pages and data`, a changed table, a new secret, a new deploy step. Add those when the code changes; the build agent and `crew:review` can flag the obvious ones.
- A project's intentional exception (dark only, no `Sign-in` because there is no sign-in, a fixed port). The script only requires `Sign-in` when sign-in code exists; another exception belongs in `CLAUDE.md`, not in the checker.

## Rules for you

- Don't invent a command, port, colour or secret to satisfy the check. Read the code or ask the owner.
- Don't edit a shared template copy to make a check pass; the copy isn't the source. Change crew or the project's settings.
- Don't rewrite the whole `CLAUDE.md` for style: fix the false or missing lines, keep the project's voice and the details the agents rely on.
- Run the check again after the fix. Report what changed, what still needs a human decision, and the command's exit state.
