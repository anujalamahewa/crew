# crew

A pit crew for my projects: shared [Claude Code](https://code.claude.com) agents and skills, kept in one place so every project gets the same fixes.

| Name                | Kind  | What it does                                                                                                       |
| ------------------- | ----- | ------------------------------------------------------------------------------------------------------------------ |
| `crew:build`        | agent | Runs every check CI runs (audit, format, types, lint, tests, build, smoke), fixes what fails, commits and pushes.  |
| `crew:screenshots`  | agent | Compares the last Playwright run's changed screenshots and reports layout changes, ignoring data changes.         |
| `crew:bootstrap`    | agent | Reviews UI changes against the bootstrap rules; fixes them when asked.                                            |
| `crew:bootstrap`    | skill | Bootstrap 5.3 (Sass), Motion, light/dark, layout, accessibility and design rules for building UI.                 |

Built for Next.js (static export) + React + Bootstrap 5.3 from Sass + Motion, used mostly on phones.

## Install

In Claude Code:

```
/plugin marketplace add anujalamahewa/crew
/plugin install crew@crew-marketplace
```

To turn it on for everyone who opens a project, commit this to the project's `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "crew-marketplace": {
      "source": { "source": "github", "repo": "anujalamahewa/crew" }
    }
  },
  "enabledPlugins": {
    "crew@crew-marketplace": true
  }
}
```

## Update

```
/plugin marketplace update crew-marketplace
/reload-plugins
```

`plugin.json` has no `version`, so every commit to `main` is a new version.

## What a project provides

The agents and skill are generic. Each project keeps its own details:

- **`CLAUDE.md`**: stack, conventions, and the commands. The `build` agent looks for a **Checks** section (else the commands section, then `package.json` scripts, then the CI workflow): the gate command that runs everything (e.g. `npm run check`) and the single steps. Deployment and migration rules go here too. `CLAUDE.md` always wins over the plugin.
- **`.claude/theme.md`**: theme values (type scale, colours, buttons, radii, shadows), shared components, allowed exceptions and the known UI backlog. Start from [`skills/bootstrap/theme-template.md`](skills/bootstrap/theme-template.md).
- **Playwright screenshots** (for `screenshots`): each run writes `e2e-screenshots-latest/<device>/`, a changed page replaces its committed `e2e/screenshots/<device>/` copy, the old one goes to `e2e-screenshots-previous/<device>/` and the change in red to `e2e-screenshots-diff/<device>/`.
- **Project-only agents** (API, database, ...) stay in the project's `.claude/agents/`.

A project agent with the same name as a crew agent is a separate agent (`build` vs `crew:build`), so remove the project's copy when switching to the plugin.

## Develop

```
claude plugin validate .
claude --plugin-dir .      # try local changes without pushing
```
