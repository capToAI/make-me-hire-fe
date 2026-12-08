"use client";

import { useEffect, useMemo } from "react";
import {
  Sparkles,
  Check,
  X,
  FileText,
  ArrowRight,
  TrendingUp,
  RotateCcw,
} from "lucide-react";

export interface SummaryRefineModalProps {
  isOpen: boolean;
  oldSummary: string;
  newSummary: string;
  /** Note from the server, e.g. the original text was kept. */
  notice?: string;
  onUseNewSummary: () => void;
  onKeepOriginal: () => void;
}

/**
 * Modal dialog for reviewing and comparing the original summary with the AI-refined summary.
 */
export function SummaryRefineModal({
  isOpen,
  oldSummary,
  newSummary,
  notice,
  onUseNewSummary,
  onKeepOriginal,
}: SummaryRefineModalProps) {
  // 1. Memos / derived metrics
  const oldWordCount = useMemo(() => {
    return oldSummary.trim() ? oldSummary.trim().split(/\s+/).length : 0;
  }, [oldSummary]);

  const newWordCount = useMemo(() => {
    return newSummary.trim() ? newSummary.trim().split(/\s+/).length : 0;
  }, [newSummary]);

  const wordDifference = newWordCount - oldWordCount;

  // 2. Effects - Handle keyboard Escape to dismiss/skip
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onKeepOriginal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onKeepOriginal]);

  if (!isOpen) {
    return null;
  }

  // 3. Render
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-mh-ink/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-refine-modal-title"
    >
      <div
        className="relative flex flex-col w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white shadow-2xl border border-mh-line overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-mh-line bg-gradient-to-r from-mh-accent-tint/70 via-mh-accent-tint/50 to-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-mh-accent to-mh-accent text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3
                  id="summary-refine-modal-title"
                  className="text-base sm:text-lg font-bold text-mh-ink"
                >
                  Review AI-Refined Summary
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-mh-accent-tint px-2 py-0.5 text-[11px] font-extrabold text-mh-accent-ink">
                  AI Polish
                </span>
              </div>
              <p className="text-xs text-mh-muted mt-0.5">
                Compare your original draft with the AI improved version before accepting.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onKeepOriginal}
            className="rounded-lg p-1.5 text-mh-muted hover:bg-mh-soft hover:text-mh-ink transition-colors cursor-pointer"
            title="Close without changes (Escape)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {notice && (
          <p
            role="status"
            className="border-b border-mh-line bg-mh-warn-tint px-5 py-2.5 text-xs font-medium text-mh-warn-ink"
          >
            {notice}
          </p>
        )}

        {/* Modal Body: Comparison Panels */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Panel 1: Original Summary */}
            <div className="flex flex-col rounded-xl border border-mh-line bg-mh-soft/70 p-4">
              <div className="flex items-center justify-between border-b border-mh-line/80 pb-2.5 mb-3">
                <div className="flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-mh-muted" />
                  <span className="text-xs font-bold uppercase tracking-wider text-mh-muted">
                    Current Summary
                  </span>
                </div>
                <span className="rounded bg-mh-line/80 px-2 py-0.5 text-[11px] font-semibold text-mh-muted">
                  {oldWordCount} words
                </span>
              </div>

              <div className="flex-1 text-xs sm:text-sm leading-relaxed text-mh-muted whitespace-pre-wrap select-text font-normal">
                {oldSummary}
              </div>

              <div className="mt-4 pt-2.5 border-t border-mh-line/60 text-[11px] text-mh-muted font-medium flex items-center justify-between">
                <span>Status: Unchanged</span>
                <span>Read-only</span>
              </div>
            </div>

            {/* Panel 2: AI Refined Summary */}
            <div className="flex flex-col rounded-xl border-2 border-mh-accent/25 bg-gradient-to-b from-mh-accent-tint/30 to-mh-accent-tint/20 p-4 relative shadow-2xs">
              <div className="flex items-center justify-between border-b border-mh-accent/70 pb-2.5 mb-3">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-mh-accent" />
                  <span className="text-xs font-bold uppercase tracking-wider text-mh-accent-ink">
                    AI Refined Summary
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-mh-accent-tint px-2 py-0.5 text-[11px] font-bold text-mh-accent-ink flex items-center gap-1">
                    {wordDifference !== 0 && (
                      <TrendingUp className="h-3 w-3 text-mh-accent" />
                    )}
                    {newWordCount} words
                    {wordDifference !== 0 && (
                      <span className="text-[10px] text-mh-accent font-medium">
                        ({wordDifference > 0 ? `+${wordDifference}` : wordDifference})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex-1 text-xs sm:text-sm leading-relaxed text-mh-ink whitespace-pre-wrap select-text font-normal">
                {newSummary}
              </div>

              <div className="mt-4 pt-2.5 border-t border-mh-accent/25 text-[11px] text-mh-accent/80 font-medium flex items-center justify-between">
                <span>Proposed replacement</span>
                <span className="font-bold text-mh-accent-ink">Ready to apply</span>
              </div>
            </div>
          </div>

          {/* Value callout note */}
          <div className="rounded-xl border border-mh-accent/25 bg-mh-accent-tint/50 p-3 text-[11px] text-mh-muted flex items-start gap-2.5">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent mt-0.5">
              <ArrowRight className="h-3 w-3" />
            </div>
            <p className="leading-normal">
              Selecting <strong className="text-mh-accent-ink font-bold">Use New Summary</strong> will replace the summary in your editor. You can continue editing or formatting the text with bold syntax at any time.
            </p>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 border-t border-mh-line bg-mh-soft/80 px-5 py-3.5">
          <button
            type="button"
            onClick={onKeepOriginal}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-mh-line bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-mh-ink shadow-2xs hover:bg-mh-soft hover:border-mh-field transition-all cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-mh-muted" />
            <span>Keep Original / Skip</span>
          </button>

          <button
            type="button"
            onClick={onUseNewSummary}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-mh-accent to-mh-accent px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:from-mh-accent-hover hover:to-mh-accent-hover active:scale-[0.99] transition-all cursor-pointer"
          >
            <Check className="h-4 w-4" />
            <span>Use New Summary</span>
          </button>
        </div>
      </div>
    </div>
  );
}
