"use client";

import { useEffect, useRef } from "react";
import type { MouseEvent, ReactNode, SyntheticEvent } from "react";

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  /** While true (for example during a request) Escape and backdrop clicks do not close the modal. */
  isBusy?: boolean;
  /** id of the element inside `children` that holds the modal title. */
  labelledBy: string;
  /** Tailwind max-width class, for example "max-w-lg". */
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Modal built on the native <dialog> element.
 * The browser gives us a focus trap, Escape to close, and returns focus
 * to the button that opened it.
 */
export function ModalShell({
  isOpen,
  onClose,
  isBusy = false,
  labelledBy,
  maxWidthClass = "max-w-lg",
  children,
}: ModalShellProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Make sure the dialog is closed if this component unmounts while open
  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const onCancelDialog = (e: SyntheticEvent<HTMLDialogElement>) => {
    // Escape key. We close through state so React stays in sync.
    e.preventDefault();
    if (!isBusy) onClose();
  };

  const onClickDialog = (e: MouseEvent<HTMLDialogElement>) => {
    // A click on the dim backdrop targets the dialog element itself
    if (e.target === e.currentTarget && !isBusy) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      onCancel={onCancelDialog}
      onClick={onClickDialog}
      className={`mh-dialog m-auto max-h-[90vh] w-[calc(100%-2rem)] ${maxWidthClass} overflow-y-auto rounded-3xl border border-mh-line-soft bg-mh-surface p-0 text-mh-ink shadow-2xl backdrop:bg-mh-ink/55`}
    >
      {isOpen ? children : null}
    </dialog>
  );
}
