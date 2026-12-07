"use client";

import { useState } from "react";
import { Briefcase, ChevronRight, Clock, History, Trash2 } from "lucide-react";
import type { AtsEvaluationRecord } from "@/lib/types";
import { mhCardClass } from "@/components/ui/themeClasses";
import { formatShortDate, getScoreTone } from "./scoreTone";

interface EvaluationHistoryProps {
  history: AtsEvaluationRecord[];
  isLoading: boolean;
  selectedEvaluationId?: string;
  onSelectEvaluation: (evaluation: AtsEvaluationRecord) => void;
  onDeleteEvaluation: (id: string) => Promise<void>;
}

export function EvaluationHistory({
  history,
  isLoading,
  selectedEvaluationId,
  onSelectEvaluation,
  onDeleteEvaluation,
}: EvaluationHistoryProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const onClickDelete = async (id: string) => {
    if (
      !confirm("Are you sure you want to remove this ATS evaluation from history?")
    ) {
      return;
    }
    setDeletingId(id);
    try {
      await onDeleteEvaluation(id);
    } finally {
      setDeletingId(null);
    }
  };

  const renderBody = () => {
    if (isLoading) {
      return (
        <div
          className="space-y-2.5"
          role="status"
          aria-label="Loading evaluation history"
        >
          {[1, 2].map((n) => (
            <div key={n} className="h-[88px] animate-pulse rounded-2xl bg-mh-soft" />
          ))}
        </div>
      );
    }

    if (history.length === 0) {
      return (
        <div className="py-6 text-center text-[15px] text-mh-muted">
          <Briefcase
            className="mx-auto mb-2 h-6 w-6 text-mh-field"
            aria-hidden="true"
          />
          No saved ATS evaluations yet for this resume. Check a job description
          above to save your first result!
        </div>
      );
    }

    return (
      <ul className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
        {history.map((item) => {
          const isSelected = selectedEvaluationId === item.id;
          const tone = getScoreTone(item.score);
          return (
            <li
              key={item.id}
              className={`flex items-stretch rounded-2xl border transition-colors ${
                isSelected
                  ? "border-mh-ink bg-mh-soft"
                  : "border-mh-line bg-white hover:bg-mh-soft"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectEvaluation(item)}
                aria-pressed={isSelected}
                className="group flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-l-2xl p-3.5 text-left focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-sm font-bold ${tone.badgeClass}`}
                    >
                      {item.score}%
                    </span>
                    <span className="truncate text-[15px] font-semibold text-mh-ink">
                      {item.jobTitle || "Target Role"}
                    </span>
                  </div>

                  <p className="mt-1 line-clamp-1 text-sm text-mh-muted">
                    {item.summary || item.jobDescription}
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-mh-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatShortDate(item.createdAt)}
                    </span>
                    <span className="font-semibold text-mh-good-ink">
                      {item.matchedKeywords?.length || 0} matched
                    </span>
                    <span className="font-semibold text-mh-danger-ink">
                      {item.missingKeywords?.length || 0} missing
                    </span>
                  </div>
                </div>

                <ChevronRight
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    isSelected
                      ? "translate-x-0.5 text-mh-ink"
                      : "text-mh-field group-hover:text-mh-ink"
                  }`}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                title="Delete record"
                aria-label={`Delete evaluation for ${item.jobTitle || "target role"}`}
                disabled={deletingId === item.id}
                onClick={() => onClickDelete(item.id)}
                className="m-1.5 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center self-center rounded-full text-mh-muted transition-colors hover:bg-mh-danger-tint hover:text-mh-danger focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <section className={`${mhCardClass} p-5 sm:p-6`} aria-label="Past ATS checks">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
            <History className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <h2 className="font-display text-lg font-semibold text-mh-ink">
            Past ATS checks ({history.length})
          </h2>
        </div>
        <span className="text-sm text-mh-muted">Saved</span>
      </div>
      {renderBody()}
    </section>
  );
}
