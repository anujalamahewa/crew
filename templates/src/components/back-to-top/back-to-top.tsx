"use client";

// The "back to top" button: a rounded square in the site's main button colour,
// in thumb reach at the bottom right once a long page has scrolled down. The
// layout puts it between the page and the footer (<body>'s own child), where
// it stays on screen and never covers the footer's words (the CSS beside it).
// CSS moves it, so a site needs no motion library, and without scripts it
// never shows.
// Shared baseline from crew's templates: don't edit per project.

import { useSyncExternalStore, type MouseEvent } from "react";
import styles from "./back-to-top.module.css";

/** How far down the page it appears, in px: more than a phone's screen. */
const FAR = 900;

function onScroll(changed: () => void) {
  window.addEventListener("scroll", changed, { passive: true });
  return () => window.removeEventListener("scroll", changed);
}

function toTop(event: MouseEvent) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
  // Pressed from the keyboard (no click count): the button is about to hide,
  // so the focus goes to the top too, to the page's first link.
  if (event.detail === 0) {
    document
      .querySelector<HTMLElement>("a[href]")
      ?.focus({ preventScroll: true });
  }
}

export function BackToTop() {
  const show = useSyncExternalStore(
    onScroll,
    () => window.scrollY > FAR,
    () => false,
  );
  return (
    <div className={`d-print-none ${styles.row}`}>
      <button
        type="button"
        className={`btn btn-primary rounded-3 shadow-lg ${styles.button} ${show ? styles.shown : ""}`}
        aria-label="Back to top"
        title="Back to top"
        onClick={toTop}
      >
        <svg
          viewBox="0 0 24 24"
          width="28"
          height="28"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 20V4.5M5 11.5l7-7 7 7" />
        </svg>
      </button>
    </div>
  );
}
