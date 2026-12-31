// The shapes of the settings in e2e/project.ts.
// Shared baseline from crew's templates: don't edit per project.

/** A local server the tests run against, instead of e2e/server.ts's. */
export type Server = {
  /** Starts it; e2e/global-setup.mts calls stop() if this throws. */
  start: () => Promise<void>;
  stop: () => void;
};

/** A popup (dialog) to open in e2e/popups.spec.mts. */
export type Popup = {
  /** The screenshot's name: popup-<name>.png. */
  name: string;
  /**
   * What the local data must have for the first button to show (a bill
   * due); without it the popup is skipped. Left out: the button is always
   * there, and the test fails without it.
   */
  needs?: string;
  route: string;
  /** The buttons to press, in order, to open it (names or patterns). */
  press: (string | RegExp)[];
  /**
   * On phone widths (under Bootstrap's md), when the way there differs:
   * e.g. rows that open a profile with Edit in it, instead of cards with
   * Edit. null: not on phones (the same popup is covered another way).
   */
  phone?: { route?: string; press: (string | RegExp)[] } | null;
  /**
   * The same for wider screens (md and up): another way there, or null when
   * the popup is only on phones (one the wide layout doesn't use).
   */
  wide?: { route?: string; press: (string | RegExp)[] } | null;
  /** A tab (role="tab") to click on the route before pressing the buttons. */
  tab?: string;
  /** Opened signed out (a sign-in popup), even when SIGN_IN_AS is set. */
  signedOut?: boolean;
};

/**
 * What e2e/frame.ts measures on every page: the content's side margins and the
 * space above it, the header, the footer; "text", the size of the title and of
 * the body text; and "spacing", the gap under the title and, compared with the
 * site's other pages (e2e/spacing.ts), how high up the title is and the gap
 * between cards.
 */
export type FrameRule =
  "sides" | "top" | "header" | "footer" | "text" | "spacing";

/** A page that breaks some of those rules on purpose, and why. */
export type FrameException = {
  /** That page only: "/map" isn't "/map/place". */
  route: string;
  rules: FrameRule[];
  why: string;
};
