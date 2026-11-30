// SessionStart hook (.claude/settings.json): checks that the crew plugin
// (github.com/anujalamahewa/crew), which provides the crew:build and
// crew:bootstrap agents and skill, is installed for this project. If it
// isn't, it tells the user and Claude how to install it. Never blocks.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const PLUGIN = "crew@crew-marketplace";

const norm = (p) => resolve(p).replace(/[\\/]+$/, "");

const same = (a, b) => {
  return process.platform === "win32"
    ? norm(a).toLowerCase() === norm(b).toLowerCase()
    : norm(a) === norm(b);
};

function hookInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

function crewInstalled(projectDir) {
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  try {
    const file = join(configDir, "plugins", "installed_plugins.json");
    const entries =
      JSON.parse(readFileSync(file, "utf8")).plugins?.[PLUGIN] ?? [];
    return entries.some(
      (e) =>
        (!e.installPath || existsSync(e.installPath)) &&
        (e.scope === "user" ||
          (e.projectPath && same(e.projectPath, projectDir))),
    );
  } catch {
    return false;
  }
}

const projectDir =
  process.env.CLAUDE_PROJECT_DIR || hookInput().cwd || process.cwd();

if (!crewInstalled(projectDir)) {
  const install = `/plugin install ${PLUGIN}`;
  process.stdout.write(
    JSON.stringify({
      systemMessage: `The crew plugin isn't installed for this project, so crew:build and crew:bootstrap are missing. Run: ${install} (then /reload-plugins).`,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: `The crew plugin (${PLUGIN}) is not installed for this project, so the crew:build and crew:bootstrap agents and the crew:bootstrap skill CLAUDE.md relies on are unavailable. Before running checks, shipping or UI work, tell the user to run \`${install}\` and then \`/reload-plugins\`. Don't recreate those agents locally.`,
      },
    }),
  );
}
