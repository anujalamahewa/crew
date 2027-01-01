// Tests for e2e/keys.ts: a bug hunt's server must get none of a project's real
// keys, however they're written in .dev.vars. A name it misses would leave the
// real key in place, and a hunt presses Send.
//
//   node --test "tests/*.test.mjs"

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { blankKeys } from "../templates/e2e/keys.ts";

/** A temp project with these files. */
function project(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "crew-keys-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files))
    writeFileSync(join(dir, name), content);
  return dir;
}

test("every key is blank, however its line is written", (t) => {
  const dir = project(t, {
    ".dev.vars": [
      "# a comment",
      "PLAIN=one",
      'QUOTED="two words"',
      "SPACED = three",
      "export EXPORTED=four",
      "WITH_EQUALS=a=b=c",
      "EMPTY=",
      "",
      "LAST=no newline after it",
    ].join("\r\n"),
  });
  assert.deepEqual(blankKeys(dir).toSorted(), [
    "EMPTY=",
    "EXPORTED=",
    "LAST=",
    "PLAIN=",
    "QUOTED=",
    "SPACED=",
    "WITH_EQUALS=",
  ]);
});

test("the .env files count too, each name once", (t) => {
  const dir = project(t, {
    ".env": "SHARED=1\nONLY_ENV=2\n",
    ".env.local": "SHARED=3\n",
  });
  assert.deepEqual(blankKeys(dir).toSorted(), ["ONLY_ENV=", "SHARED="]);
});

test("a project with no local keys has nothing to blank", (t) => {
  assert.deepEqual(blankKeys(project(t, {})), []);
});
