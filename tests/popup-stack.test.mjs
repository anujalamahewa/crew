// Tests for popup-stack.ts (Back closes a popup, the page behind is inert),
// against a small stand-in for the browser's history and <body>.
//
//   node --test "tests/*.test.mjs"

import assert from "node:assert/strict";
import { test } from "node:test";

/** The browser's history, as far as popup-stack.ts uses it. */
class History {
  entries = [{ page: "before", state: { __NA: true } }];
  at = 0;
  // A real browser keeps this per entry.
  scrollRestoration = "auto";
  get state() {
    return this.entries[this.at].state;
  }
  get page() {
    return this.entries[this.at].page;
  }
  replaceState(state) {
    this.entries[this.at] = { page: this.page, state };
  }
  pushState(state, _unused, page = this.page) {
    this.entries.splice(this.at + 1, Infinity, { page, state });
    this.at += 1;
  }
  back() {
    if (this.at === 0) return;
    this.at -= 1;
    onPopstate();
  }
  /** The router opening another page: its own state, no mark. */
  visit(page) {
    this.pushState({ __NA: true }, "", page);
  }
}

let onPopstate = () => {};
const history = new History();
const element = (live = false) => ({
  attributes: new Set(),
  contains(other) {
    return other === this;
  },
  matches: () => live,
  hasAttribute(name) {
    return this.attributes.has(name);
  },
  setAttribute(name) {
    this.attributes.add(name);
  },
  removeAttribute(name) {
    this.attributes.delete(name);
  },
});
const isInert = (el) => el.attributes.has("inert");
const page = element();
const toasts = element(true);
const body = { children: [page, toasts] };

globalThis.window = {
  history,
  addEventListener: (_type, listener) => (onPopstate = listener),
};
globalThis.document = { body };
const frames = new Map();
let lastFrame = 0;
globalThis.requestAnimationFrame = (run) => {
  lastFrame += 1;
  frames.set(lastFrame, run);
  return lastFrame;
};
globalThis.cancelAnimationFrame = (id) => frames.delete(id);
const nextFrame = () => {
  for (const [id, run] of [...frames]) {
    frames.delete(id);
    run();
  }
};

const { openPopup } =
  await import("../templates/src/components/popup-panel/popup-stack.ts");

/** Opens a popup in <body>, as <PopupPanel> does. */
function popup({ busy = false } = {}) {
  const panel = element();
  body.children.push(panel);
  const it = { panel, open: true, busy };
  const release = openPopup(panel, () => it.busy || it.close());
  it.close = () => {
    it.open = false;
    release();
    body.children.splice(body.children.indexOf(panel), 1);
  };
  nextFrame();
  return it;
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 80));

/** A fresh page to open popups on, with "before" behind it. */
function start(name) {
  history.entries.length = 1;
  history.at = 0;
  history.visit(name);
}

test("Back closes the popup and stays on the page", async () => {
  start("bills");
  const add = popup();
  history.back();
  await settled();
  assert.equal(add.open, false);
  assert.equal(history.page, "bills");
  // The router's own state is untouched, and the next Back leaves.
  assert.deepEqual(history.state, { __NA: true });
  history.back();
  assert.equal(history.page, "before");
});

test("after the X, one Back leaves the page, however many popups there were", () => {
  start("bills");
  for (let i = 0; i < 5; i++) popup().close();
  assert.equal(history.entries.length, 3);
  history.back();
  assert.equal(history.page, "before");
});

test("a save that opens another page isn't undone", async () => {
  start("start");
  const join = popup();
  join.close();
  history.visit("room");
  await settled();
  assert.equal(history.page, "room");
  // One Back to the page it came from, one more to leave that.
  history.back();
  assert.equal(history.page, "start");
  history.back();
  assert.equal(history.page, "before");
});

test("Back closes a confirmation first, then the form under it", async () => {
  start("bills");
  const form = popup();
  const confirm = popup();
  assert.equal(isInert(form.panel), true);
  history.back();
  await settled();
  assert.deepEqual([confirm.open, form.open], [false, true]);
  assert.equal(isInert(form.panel), false);
  history.back();
  await settled();
  assert.equal(form.open, false);
  assert.equal(history.page, "bills");
});

test("a popup that's busy saving stays, and so does the page", async () => {
  start("bills");
  const saving = popup({ busy: true });
  history.back();
  await settled();
  history.back();
  await settled();
  assert.equal(saving.open, true);
  assert.equal(history.page, "bills");
  saving.close();
});

test("the page behind is inert while a popup is open, toasts aren't", () => {
  start("bills");
  const first = popup();
  assert.equal(isInert(page), true);
  assert.equal(isInert(toasts), false);
  assert.equal(isInert(first.panel), false);
  // Edit from a profile: one closes as the next opens.
  first.close();
  assert.equal(isInert(page), false);
  const second = popup();
  assert.equal(isInert(page), true);
  second.close();
  assert.equal(isInert(page), false);
});
