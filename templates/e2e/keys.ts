// What a bug hunt's server gets instead of the project's real keys. A hunt
// presses Save and Send (crew:bug-hunter), and wrangler gives the local server
// every key in .dev.vars, so an email or a Telegram message would reach real
// people. With each key blank, the site finds it isn't set up and sends nothing.
// Shared baseline from crew's templates: don't edit per project.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

/** Where wrangler reads a project's local keys: .dev.vars, or without it .env. */
const FILES = [".dev.vars", ".env", ".env.local"];

/** A blank binding ("NAME=") for each of the project's local keys. */
export function blankKeys(root: string): string[] {
  const names = FILES.map((file) => join(root, file))
    .filter((file) => existsSync(file))
    .flatMap((file) => Object.keys(parseEnv(readFileSync(file, "utf8"))));
  return [...new Set(names)].map((name) => `${name}=`);
}
