// check-repo: clickable-div allowed -- backdrop click; keyboard uses Escape
"use client";

// A Bootstrap modal driven by React state and animated with Motion (no
// Bootstrap JS). Centred on every screen, phones included: never a bottom
// sheet. Opened by a tap or click, it grows out of that spot (a card, a row,
// a button); otherwise it rises (<PopupPanel>). The X, Escape, Back and a tap
// outside all close it, and it stays above an iPhone's keyboard.
// Needs the project's <Portal> (src/components/portal/), and shake() and
// PROBLEM_EVENT from src/components/motion/motion.tsx.
// Shared baseline from crew's templates: don't edit per project.

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useEffect, useEffectEvent, useId, useRef } from "react";
import { PROBLEM_EVENT, shake } from "../motion/motion";
import { PopupPanel } from "../popup-panel/popup-panel";
import { Portal } from "../portal/portal";
import styles from "./sheet.module.css";

type SheetProps = {
  open: boolean;
  title: React.ReactNode;
  children: React.ReactNode;
  /**
   * The actions (Save, Delete...), side by side, the main one last. Leave it
   * out when there's nothing to do but read: the close button in the header
   * closes it, so no sheet has its own Cancel or Close.
   */
  footer?: React.ReactNode;
  onClose: () => void;
  /** "lg": wider on big screens, for a table. */
  size?: "lg";
};

export function Sheet(props: SheetProps) {
  return (
    <Portal>
      <AnimatePresence>{props.open && <Panel {...props} />}</AnimatePresence>
    </Portal>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A box where Enter presses the sheet's main action: a one-line one, but not
 * one with suggestions, where Enter picks one, nor a search inside the sheet,
 * where Enter searches.
 */
function submitsOnEnter(el: EventTarget | null): el is HTMLInputElement {
  return (
    el instanceof HTMLInputElement &&
    el.list === null &&
    !el.closest('form[role="search"]')
  );
}

/**
 * Enter that should press a sheet's main action: in a one-line box, or with
 * Ctrl/⌘ anywhere, so a notes box keeps Enter for new lines. Never while an
 * IME is composing.
 */
function isSubmitKey(e: KeyboardEvent): boolean {
  if (e.isComposing || e.shiftKey || e.altKey) return false;
  return e.ctrlKey || e.metaKey || submitsOnEnter(e.target);
}

/**
 * iPhones: the on-screen keyboard covers the bottom of the page without
 * resizing it, and Safari may pan the page to show a box, so a sheet laid
 * out against the page would end up behind the keyboard or pushed off the
 * top. Pins the sheet's frame (the element) to what's actually on screen,
 * so the sheet is centred above the keyboard: --sheet-top (how far the
 * visible area is panned down) and --sheet-visible (its height), for
 * sheet.module.css. Measured
 * from the visual viewport alone: iOS 26's window.innerHeight doesn't match
 * where fixed elements sit, which moved the sheet up twice.
 */
function useKeyboardInset(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    const update = () => {
      el.style.setProperty("--sheet-top", `${vv.offsetTop}px`);
      el.style.setProperty("--sheet-visible", `${vv.height}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [ref]);
}

/** A box that brings up the on-screen keyboard (not a picker or a switch). */
function opensKeyboard(el: EventTarget | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) {
    return el instanceof HTMLElement && el.isContentEditable;
  }
  return [
    "text",
    "search",
    "email",
    "tel",
    "url",
    "number",
    "password",
  ].includes(el.type);
}

/**
 * iPhones: tapping a box makes Safari pan the whole screen up to show it
 * above the keyboard, on top of the sheet moving up itself
 * (useKeyboardInset), so everything jumps. A tap on a box focuses it here
 * instead, while it's moved far up for one frame, so Safari sees nothing to
 * reveal and doesn't pan (as React Aria does); once the keyboard is up, the
 * box is scrolled into view inside the sheet.
 */
function useNoKeyboardPan(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    let start = { x: 0, y: 0 };
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) start = { x: t.clientX, y: t.clientY };
    };
    const onTouchEnd = (e: TouchEvent) => {
      const box = e.target;
      const t = e.changedTouches[0];
      if (!opensKeyboard(box) || box === document.activeElement || !t) return;
      // A finger that moved was scrolling, not tapping the box.
      if (Math.hypot(t.clientX - start.x, t.clientY - start.y) > 10) return;
      e.preventDefault();
      box.style.transform = "translateY(-2000px)";
      box.focus({ preventScroll: true });
      requestAnimationFrame(() => {
        box.style.transform = "";
        const show = () => box.scrollIntoView({ block: "nearest" });
        const vv = window.visualViewport;
        if (!vv || vv.height < window.innerHeight) {
          requestAnimationFrame(show);
        } else {
          vv.addEventListener("resize", show, { once: true });
        }
      });
    };
    dialog.addEventListener("touchstart", onTouchStart, { passive: true });
    dialog.addEventListener("touchend", onTouchEnd);
    return () => {
      dialog.removeEventListener("touchstart", onTouchStart);
      dialog.removeEventListener("touchend", onTouchEnd);
    };
  }, [ref]);
}

/**
 * A long form scrolls under the sheet's buttons: while there's more below,
 * sets data-more on the body, which fades its bottom edge out
 * (sheet.module.css) instead of cutting a field off at the buttons. A short
 * sheet, or one scrolled to the end, has no fade.
 */
function useScrollFade(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const body = ref.current;
    if (!body) return;
    const update = () => {
      const more = body.scrollTop + body.clientHeight < body.scrollHeight - 1;
      body.toggleAttribute("data-more", more);
    };
    // The body's own size (the keyboard, the screen) and its content's (a
    // warning, a field that appears) both change what's left below.
    const resize = new ResizeObserver(update);
    const watch = () => {
      resize.disconnect();
      resize.observe(body);
      for (const child of body.children) resize.observe(child);
      update();
    };
    const added = new MutationObserver(watch);
    watch();
    added.observe(body, { childList: true });
    body.addEventListener("scroll", update, { passive: true });
    return () => {
      resize.disconnect();
      added.disconnect();
      body.removeEventListener("scroll", update);
    };
  }, [ref]);
}

/** The open sheets' dialogs, the newest (on top) last. */
const openDialogs: HTMLElement[] = [];

/** How many sheets are holding the page's scroll lock. */
let lockedSheets = 0;

function Panel({ title, children, footer, onClose, size }: SheetProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);
  useKeyboardInset(ref);
  useNoKeyboardPan(ref);
  const bodyRef = useRef<HTMLDivElement>(null);
  useScrollFade(bodyRef);
  // Whether the press began outside the dialog: one that began inside
  // (selecting a box's text) and ended outside mustn't close it.
  const pressedOutside = useRef(false);
  const reduce = useReducedMotion();
  // Once per opening: focus the [data-autofocus] control (else the dialog),
  // lock page scroll, keep Tab inside, close on Escape, and press the main
  // action ([data-sheet-submit]) on Enter in a box, or Ctrl/⌘+Enter anywhere;
  // restore focus after.
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    // The phone keyboard's Enter key says what it does here: "done", unless
    // the box names its own (enterKeyHint). Set as the box gets focus, before
    // the keyboard comes up.
    const onFocus = (e: FocusEvent) => {
      if (
        submitsOnEnter(e.target) &&
        !e.target.enterKeyHint &&
        dialog?.querySelector("[data-sheet-submit]")
      ) {
        e.target.enterKeyHint = "done";
      }
    };
    dialog?.addEventListener("focusin", onFocus);
    (dialog?.querySelector<HTMLElement>("[data-autofocus]") ?? dialog)?.focus();
    // One lock for every open sheet: a sheet opening while the last one is
    // still animating out (Edit from a profile) must not leave the page
    // locked once both are gone, as saving and restoring each one's own
    // overflow did.
    lockedSheets += 1;
    document.body.style.overflow = "hidden";
    if (dialog) openDialogs.push(dialog);

    const onKey = (e: KeyboardEvent) => {
      // Only the sheet on top (a confirmation over a form) takes the keys,
      // so Escape closes just that one and Tab stays inside it.
      if (openDialogs.at(-1) !== dialog) return;
      if (e.key === "Escape") close();
      if (e.key === "Enter" && dialog && isSubmitKey(e)) {
        const submit = dialog.querySelector<HTMLButtonElement>(
          "[data-sheet-submit]:not(:disabled)",
        );
        if (submit && dialog.contains(e.target as Node)) {
          e.preventDefault();
          submit.click();
        }
        return;
      }
      if (e.key !== "Tab" || !dialog) return;
      const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    // A problem (e.g. a save's check failing) shakes the sheet on top.
    const onProblem = () => {
      if (openDialogs.at(-1) === dialog) {
        shake(dialog?.querySelector(".modal-content") ?? null);
      }
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener(PROBLEM_EVENT, onProblem);
    return () => {
      dialog?.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(PROBLEM_EVENT, onProblem);
      const i = dialog ? openDialogs.indexOf(dialog) : -1;
      if (i >= 0) openDialogs.splice(i, 1);
      lockedSheets -= 1;
      if (lockedSheets === 0) document.body.style.overflow = "";
      previous?.focus();
    };
  }, []);

  return (
    <>
      <m.div
        className="modal-backdrop"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 0.5 }}
        exit={{ opacity: 0 }}
      />
      {/* Tapping outside the dialog closes it; the keyboard has Escape. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <div
        ref={ref}
        className={`modal d-block ${styles.modal}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onPointerDown={(e) => {
          pressedOutside.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget && pressedOutside.current) {
            onClose();
          }
        }}
      >
        <PopupPanel
          onClose={onClose}
          className={`modal-dialog modal-dialog-centered ${size === "lg" ? "modal-lg" : ""} ${styles.dialog}`}
        >
          <div className="modal-content">
            <div className="modal-header border-0 pb-0 gap-2">
              <h2 className="modal-title flex-grow-1" id={titleId}>
                {title}
              </h2>
              <button
                type="button"
                className={`btn-close flex-shrink-0 ${styles.close}`}
                aria-label="Close"
                onClick={onClose}
              />
            </div>
            <div ref={bodyRef} className="modal-body text-body-secondary">
              {children}
            </div>
            {footer && (
              <div className="modal-footer border-0 pt-0">{footer}</div>
            )}
          </div>
        </PopupPanel>
      </div>
    </>
  );
}
