"use client";

// A link to a part of this page (the layout's "Skip to content"). It goes
// through Next's router, because a plain <a href="#…"> leaves a history entry
// the router doesn't know: after going on to another page, Back changed the
// address but not the page. The router only scrolls, and only to a new address,
// so this also scrolls on a second press and takes the keyboard's focus there,
// as a plain link does. Without scripts it is a plain link.
// Shared baseline from crew's templates: don't edit per project.

import Link from "next/link";
import type { ReactNode } from "react";

/** Scrolls to the element and moves the keyboard's focus to it. */
function jumpTo(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView();
  // Focusable only for this: a click inside it later mustn't focus it again.
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.addEventListener("blur", () => target.removeAttribute("tabindex"), {
    once: true,
  });
}

export function JumpLink({
  to,
  className,
  children,
}: {
  /** The id of the element to go to. */
  to: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={`#${to}`} className={className} onClick={() => jumpTo(to)}>
      {children}
    </Link>
  );
}
