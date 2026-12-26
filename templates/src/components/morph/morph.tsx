// A shared element: the same thing on two pages (a player's name in the list
// and at the top of their page), glided from one to the other by the
// browser's View Transitions as a <Link> changes the page. Put it round both,
// with the same `name`, unique on each page. The new page must show it at
// once (built in, or from data already loaded): behind a skeleton there's
// nothing to glide to, and the page just changes.
// Text goes in a `d-inline-block`, so its box is the words, not the row.
// The speed and the reduced-motion rule are in _crew-rules.scss (.morph).
// Shared baseline from crew's templates: don't edit per project.

import { ViewTransition, type ReactNode } from "react";

export function Morph({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  return (
    <ViewTransition name={name} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}
