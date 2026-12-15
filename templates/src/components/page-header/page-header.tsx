// The top of a page: its one <h1>, a line saying what the page is, an optional
// action on the right, and a slot under it (e.g. the project's tabs). Every
// normal page uses it so pages line up: the same h1, description and spacing,
// on the full width of .container (see the bootstrap skill, rule 6).
//
// Starter from crew's templates: copy it once into src/components/page-header/
// (page-header.tsx and page-header.module.css), then it belongs to the project.
// The check-crew hook never compares or overwrites it. If the project has a
// motion module, wrap the <header> in its reveal preset; don't add motion here.

import type { ReactNode } from "react";
import styles from "./page-header.module.css";

export function PageHeader({
  title,
  subtitle,
  aside,
  children,
  wrap = true,
  className = "mb-4",
}: {
  title: ReactNode;
  /** The one short line under the title, e.g. what the page is for. */
  subtitle?: ReactNode;
  /** Beside the title on the right (below it on narrow phones). */
  aside?: ReactNode;
  /** Under the subtitle, e.g. the project's tabs. */
  children?: ReactNode;
  /**
   * True (default): the aside drops under the title when there's no room.
   * False: it stays beside the title, top-aligned (a button), and the
   * subtitle runs full width under both.
   */
  wrap?: boolean;
  /** The header's spacing (default mb-4). */
  className?: string;
}) {
  const heading = <h1 className="mb-1">{title}</h1>;
  const sub =
    subtitle === undefined ? null : (
      <p className={`text-body-secondary ${children ? "mb-3" : "mb-0"}`}>
        {subtitle}
      </p>
    );
  return (
    <header className={className}>
      {aside && wrap ? (
        <div className="d-flex flex-wrap align-items-end justify-content-between column-gap-3 row-gap-2">
          <div>
            {heading}
            {sub}
          </div>
          {aside}
        </div>
      ) : aside ? (
        <>
          {/* Title and action share a row tall enough for a button, so a
              tab with no action has the same header height as one with. */}
          <div
            className={`d-flex align-items-start justify-content-between gap-3 ${styles.row}`}
          >
            {heading}
            {aside}
          </div>
          {sub}
        </>
      ) : (
        <>
          {/* The same row with nothing beside the title, so every page's
              subtitle sits at the same distance under it. */}
          <div className={`d-flex align-items-start ${styles.row}`}>
            {heading}
          </div>
          {sub}
        </>
      )}
      {children}
    </header>
  );
}
