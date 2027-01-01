// Tests for use-json.ts: an answer that was asked for before a change must not
// put the old data back, against a small stand-in for React and the API.
//
//   node --test "tests/*.test.mjs"

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

/** What the stand-ins below share with the tests. */
const world = (globalThis.useJsonTest = { slots: [], at: 0, asked: [] });

const REACT = `
const w = globalThis.useJsonTest;
const slot = (first) => (w.slots[w.at++] ??= first());
export const useState = (first) => {
  const s = slot(() => {
    const box = { value: first };
    box.set = (next) => {
      box.value = typeof next === "function" ? next(box.value) : next;
    };
    return box;
  });
  return [s.value, s.set];
};
export const useRef = (first) => slot(() => ({ current: first }));
export const useCallback = (fn) => slot(() => ({ fn })).fn;
export const useEffect = (effect) => slot(() => ({ end: effect() }));
`;
const CLIENT = `
export const errorText = (err) => err.message;
export const getJson = () =>
  new Promise((answer, fail) =>
    globalThis.useJsonTest.asked.push({ answer, fail }),
  );
`;
const code = (source) => `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({
  resolve: (name, context, next) =>
    name === "react"
      ? { url: code(REACT), shortCircuit: true }
      : name === "./client"
        ? { url: code(CLIENT), shortCircuit: true }
        : next(name, context),
});

const shown = {};
globalThis.document = {
  visibilityState: "visible",
  addEventListener: (name, fn) => (shown[name] = fn),
  removeEventListener: () => {},
};
globalThis.window = { setInterval: () => 0, clearInterval: () => {} };

const { useJson } = await import("../templates/src/lib/use-json.ts");

/** The component, mounted afresh: it has asked for its data once. */
function mount() {
  world.slots = [];
  world.asked = [];
  const render = () => {
    world.at = 0;
    return useJson("/api/things", { refreshMs: 1000 });
  };
  render();
  return {
    load: () => render()[0],
    change: (fn) => render()[1](fn),
    comeBack: () => shown.visibilitychange(),
  };
}

/** Lets what was answered reach the page. */
const settle = () => new Promise((done) => setTimeout(done));

test("a refresh answered after a change is asked for again", async () => {
  const page = mount();
  world.asked[0].answer(["old"]);
  await settle();
  page.comeBack();
  page.change(() => ["changed"]);
  world.asked[1].answer(["old"]);
  await settle();
  assert.deepEqual(page.load().data, ["changed"]);
  assert.equal(world.asked.length, 3);
  world.asked[2].answer(["changed", "and new"]);
  await settle();
  assert.deepEqual(page.load().data, ["changed", "and new"]);
});

test("a refresh with no change is shown, and asked for once", async () => {
  const page = mount();
  world.asked[0].answer(["one"]);
  await settle();
  page.comeBack();
  world.asked[1].answer(["two"]);
  await settle();
  assert.deepEqual(page.load().data, ["two"]);
  assert.equal(world.asked.length, 2);
});

test("a change before the first answer doesn't leave the page loading", async () => {
  const page = mount();
  page.change(() => ["nothing to change yet"]);
  world.asked[0].answer(["one"]);
  await settle();
  world.asked[1].answer(["one"]);
  await settle();
  assert.deepEqual(page.load(), { state: "ready", data: ["one"] });
});

test("when asking again fails, the changed data stays", async () => {
  const page = mount();
  world.asked[0].answer(["old"]);
  await settle();
  page.comeBack();
  page.change(() => ["changed"]);
  world.asked[1].answer(["old"]);
  await settle();
  world.asked[2].fail(new Error("offline"));
  await settle();
  assert.deepEqual(page.load().data, ["changed"]);
});
