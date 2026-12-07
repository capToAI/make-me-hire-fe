"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";

import type { ResumeListItem } from "@/lib/types";
import { ModalShell } from "@/components/ui/ModalShell";
import {
  mhDangerButtonClass,
  mhErrorBoxClass,
  mhIconButtonClass,
  mhSecondaryButtonClass,
} from "@/components/ui/themeClasses";

interface DeleteConfirmationModalProps {
  resume: ResumeListItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (resumeId: string) => Promise<void>;
}

export function DeleteConfirmationModal({
  resume,
  isOpen,
  onClose,
  onConfirm,
}: DeleteConfirmationModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!resume) return null;

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await onConfirm(resume.id);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete resume";
      setError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      isBusy={isDeleting}
      labelledBy="delete-resume-title"
      maxWidthClass="max-w-md"
    >
      <div className="relative p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={isDeleting}
          aria-label="Close"
          className={`${mhIconButtonClass} absolute top-3 right-3`}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Warning icon & title */}
        <div className="mb-5 flex items-center gap-4 pr-10">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mh-danger-tint text-mh-danger">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="delete-resume-title"
              className="font-display text-xl font-semibold text-mh-ink"
            >
              Delete resume?
            </h2>
            <p className="text-sm text-mh-muted">This action cannot be undone.</p>
          </div>
        </div>

        {/* Info box */}
        <div className="mb-5 rounded-2xl bg-mh-soft p-4">
          <p className="truncate font-bold text-mh-ink">{resume.name}</p>
          <p className="mt-0.5 truncate text-sm text-mh-muted">
            Target role: {resume.position}
          </p>
        </div>

        {error && (
          <div role="alert" className={`${mhErrorBoxClass} mb-4`}>
            {error}
          </div>
        )}

        {/* Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className={mhSecondaryButtonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className={mhDangerButtonClass}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Deleting…</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete resume</span>
              </>
            )}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
