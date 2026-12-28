"use client";

// The buttons at the bottom of a <Sheet> form: the main action, plus Delete
// when `onDelete` is set. No Cancel: the sheet's close button (X) does that,
// except in a confirmation (`onCancel`, e.g. ConfirmDialog), where saying no
// is a button of its own. `secondary` adds a second way to save (btn-soft)
// beside the main action, e.g. Save and connect. Delete asks "Are you sure?" in place
// before it runs. Enter in the sheet presses the main action, unless it's
// destructive (`danger`). On phones they share a row, the main action last.
// Needs the project's <Spinner> (src/components/spinner/).
// Shared baseline from crew's templates: don't edit per project.

import { useState } from "react";
import { Spinner } from "../spinner/spinner";

export function SheetFooter({
  submitLabel,
  busy,
  onSubmit,
  onCancel,
  danger = false,
  onDelete,
  deleteQuestion = "Delete this?",
  secondary,
}: {
  submitLabel: string;
  busy: boolean;
  onSubmit: () => void;
  /** A Cancel button: for confirmations only (ConfirmDialog). */
  onCancel?: () => void;
  /** The main action destroys something: soft red, and Cancel gets focus. */
  danger?: boolean;
  onDelete?: (() => void) | undefined;
  deleteQuestion?: string;
  /** Another way to save, beside the main one: e.g. Save and connect. */
  secondary?: { label: string; onClick: () => void } | undefined;
}) {
  const [confirming, setConfirming] = useState(false);
  if (confirming && onDelete) {
    return (
      <>
        <span className="text-body fw-semibold me-sm-auto align-self-center">
          {deleteQuestion}
        </span>
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => setConfirming(false)}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          data-autofocus
          type="button"
          className="btn btn-danger-soft"
          onClick={onDelete}
          disabled={busy}
        >
          {busy && <Spinner />}
          Yes, delete
        </button>
      </>
    );
  }
  return (
    <>
      {onDelete && (
        <button
          type="button"
          className="btn btn-danger-soft me-sm-auto"
          onClick={() => setConfirming(true)}
          disabled={busy}
        >
          Delete
        </button>
      )}
      {onCancel && (
        <button
          data-autofocus={danger || undefined}
          type="button"
          className="btn btn-outline-secondary"
          onClick={onCancel}
        >
          Cancel
        </button>
      )}
      {secondary && (
        <button
          type="button"
          className="btn btn-soft"
          onClick={secondary.onClick}
          disabled={busy}
        >
          {secondary.label}
        </button>
      )}
      <button
        type="button"
        data-sheet-submit={danger ? undefined : true}
        className={`btn ${danger ? "btn-danger-soft" : "btn-primary"}`}
        onClick={onSubmit}
        disabled={busy}
      >
        {busy && <Spinner />}
        {submitLabel}
      </button>
    </>
  );
}
