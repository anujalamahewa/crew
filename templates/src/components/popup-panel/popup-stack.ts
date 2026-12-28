// What every open popup shares, used by <PopupPanel onClose>:
// - Back (the button, or an iPhone's swipe from the edge) closes the popup on
//   top instead of leaving the page.
// - The page behind is inert: no taps, no focus, hidden from screen readers.
//   Live regions (toasts) stay on.
// Shared baseline from crew's templates: don't edit per project.
//
// Back needs a history entry of its own to use up, so opening a popup adds one
// for the same address ("over") and marks the page's own ("under"). Closing
// with the X, Escape or Save leaves it there: calling history.back() then
// would race a page change that starts at the same moment (a save that opens
// the new page) and undo it. The next popup uses the same entry, and a Back
// that lands on "under" with nothing open goes back once more by itself, so
// one Back always does one thing.

const KEY = "crewPopup";

type Popup = { panel: HTMLElement; close: () => void };

/** The open popups, the newest (on top) last. */
const popups: Popup[] = [];

/** What this file made inert, so nothing else's `inert` is undone. */
const inerted = new Set<Element>();

/** The history entry's state: the router's own is kept beside the mark. */
const entryState = () =>
  (window.history.state ?? {}) as Record<string, unknown>;

/** Takes the mark off the page's own entry; its scroll is the browser's again. */
function unmark() {
  const { [KEY]: _mark, ...state } = entryState();
  window.history.replaceState(state, "");
  window.history.scrollRestoration = "auto";
}

/** Adds the entry Back uses up, unless the last popup's is still there. */
function addEntry() {
  const state = entryState();
  if (state[KEY] === "over") return;
  try {
    window.history.replaceState({ ...state, [KEY]: "under" }, "");
    // Back to this entry closes a popup: the page stays where it's scrolled.
    window.history.scrollRestoration = "manual";
    window.history.pushState({ ...state, [KEY]: "over" }, "");
    window.history.scrollRestoration = "auto";
  } catch {
    // Safari allows 100 changes in 10 seconds: Back leaves the page instead.
  }
}

function onBack() {
  if (entryState()[KEY] !== "under") return;
  unmark();
  const top = popups.at(-1);
  if (!top) {
    window.history.back();
    return;
  }
  top.close();
  // One is still open (a form under its confirmation, or a popup that's busy
  // saving and stayed): the next Back is for that one.
  setTimeout(() => {
    if (popups.length > 0) addEntry();
  }, 50);
}

if (typeof window !== "undefined") {
  // Loaded straight onto a marked entry: there's no popup to go back from.
  if (entryState()[KEY] === "under") unmark();
  window.addEventListener("popstate", onBack);
}

/** Left alone behind a popup: what announces, and what isn't on the page. */
const LIVE =
  "[aria-live], script, style, link, next-route-announcer, nextjs-portal";

/** Everything in <body> but the popup on top is inert; nothing with none open. */
function updateInert() {
  const top = popups.at(-1);
  for (const el of document.body.children) {
    const behind =
      top !== undefined && !el.contains(top.panel) && !el.matches(LIVE);
    if (behind && !el.hasAttribute("inert")) {
      el.setAttribute("inert", "");
      inerted.add(el);
    } else if (!behind && inerted.delete(el)) {
      el.removeAttribute("inert");
    }
  }
}

/**
 * Call when a popup opens; call what it returns as soon as it starts to close.
 * `close` runs on Back. The popup must be portalled into <body>.
 */
export function openPopup(panel: HTMLElement, close: () => void): () => void {
  const popup = { panel, close };
  popups.push(popup);
  addEntry();
  // A frame later: the popup has noted what had focus (to give it back) and
  // moved focus inside by then, which inert would otherwise take away first.
  const frame = requestAnimationFrame(updateInert);
  return () => {
    cancelAnimationFrame(frame);
    popups.splice(popups.indexOf(popup), 1);
    updateInert();
  };
}
