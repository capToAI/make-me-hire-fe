"use client";

import { ArrowLeft, CheckCircle } from "lucide-react";
import { mhSmallButtonClass } from "@/components/ui/themeClasses";

interface TailorStudioHeaderProps {
  hasSavedCopy: boolean;
  isRecalculating: boolean;
  onDiscard: () => void;
}

/** Slim action row. The title is only for screen readers to save space. */
export function TailorStudioHeader({
  hasSavedCopy,
  isRecalculating,
  onDiscard,
}: TailorStudioHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <h1 className="sr-only">Your tailored resume</h1>

      {hasSavedCopy && (
        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-mh-good-line bg-mh-good-tint px-3.5 text-[13px] font-bold text-mh-good-ink">
          <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Saved as Tailored Copy</span>
        </span>
      )}

      <button
        type="button"
        onClick={onDiscard}
        disabled={isRecalculating}
        className={mhSmallButtonClass}
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Return to Score</span>
      </button>
    </div>
  );
}
