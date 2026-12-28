"use client";

// The moving part of a popup: the `.modal-dialog` inside a `.modal`, in an
// <AnimatePresence>. Opened by a tap or click, it grows out of that spot (a
// card, a row, a button), along a slight curve; opened any other way, it
// rises. Closing, it drops away, and taps go straight to the page behind
// (data-leaving, _crew-rules.scss). With `onClose`, Back closes it and the
// page behind is inert while it's open (popup-stack.ts). Focus, Escape and
// the backdrop are the popup's own (<Sheet>, or the project's dialog).
// Shared baseline from crew's templates: don't edit per project.

import {
  animate,
  m,
  useIsPresent,
  useReducedMotion,
  type HTMLMotionProps,
} from "motion/react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { bouncy, leave } from "../motion/presets";
import { openPopup } from "./popup-stack";

/**
 * Where the last tap or click landed, and when. A finger that moved (a
 * scroll, a drag) isn't a tap, and a tap opens at most one popup.
 */
let lastTap = { x: 0, y: 0, at: -Infinity };
let pressedAt = { x: 0, y: 0 };
if (typeof window !== "undefined") {
  const options = { capture: true, passive: true };
  window.addEventListener(
    "pointerdown",
    (e) => {
      pressedAt = { x: e.clientX, y: e.clientY };
    },
    options,
  );
  window.addEventListener(
    "pointerup",
    (e) => {
      const moved = Math.hypot(
        e.clientX - pressedAt.x,
        e.clientY - pressedAt.y,
      );
      lastTap =
        moved < 10
          ? { x: e.clientX, y: e.clientY, at: performance.now() }
          : { ...lastTap, at: -Infinity };
    },
    options,
  );
}

/** The tap that opened a popup: within the last 700ms (a keypress: none). */
function openingTap() {
  return performance.now() - lastTap.at < 700
    ? { x: lastTap.x, y: lastTap.y }
    : null;
}

/** Used up: the next popup needs a tap of its own. */
function spendTap() {
  lastTap = { ...lastTap, at: -Infinity };
}

type PopupPanelProps = Omit<
  HTMLMotionProps<"div">,
  "ref" | "initial" | "animate" | "exit" | "transition"
> & {
  ref?: RefObject<HTMLDivElement | null> | undefined;
  /** Closes the popup. Pass it, so Back closes the popup and not the page. */
  onClose?: (() => void) | undefined;
};

export function PopupPanel({ ref, onClose, ...props }: PopupPanelProps) {
  const own = useRef<HTMLDivElement>(null);
  const panelRef = ref ?? own;
  const present = useIsPresent();
  const reduce = useReducedMotion();
  // Read once, when it opens.
  const [from] = useState(() => (reduce ? null : openingTap()));

  // Until it starts to close, not until it's gone: a popup on its way out
  // doesn't hold the page.
  const close = useEffectEvent(() => onClose?.());
  const holds = present && onClose !== undefined;
  useEffect(() => {
    const panel = panelRef.current;
    if (!holds || !panel) return;
    return openPopup(panel, () => close());
  }, [holds, panelRef]);

  // Start small, centred on the tap, and spring into place. Sideways settles
  // before up and down, which bends the path into an arc.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!from || !panel) return;
    spendTap();
    const box = panel.getBoundingClientRect();
    const dx = from.x - (box.left + box.width / 2);
    const dy = from.y - (box.top + box.height / 2);
    const controls = animate(
      panel,
      { opacity: [0, 1], scale: [0.2, 1], x: [dx, 0], y: [dy, 0] },
      {
        ...bouncy,
        x: { type: "spring", stiffness: 460, damping: 36 },
        opacity: { duration: 0.2 },
      },
    );
    return () => controls.stop();
  }, [from, panelRef]);

  return (
    <m.div
      {...props}
      ref={panelRef}
      data-leaving={present ? undefined : ""}
      initial={
        from
          ? { opacity: 0, scale: 0.2 }
          : reduce
            ? false
            : { opacity: 0, y: 40, scale: 0.96 }
      }
      {...(from ? {} : { animate: { opacity: 1, y: 0, scale: 1 } })}
      exit={
        reduce
          ? { opacity: 0, transition: { duration: 0.15 } }
          : { opacity: 0, y: 32, scale: 0.97, transition: leave }
      }
      transition={bouncy}
    />
  );
}
