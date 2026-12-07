"use client";

import { ArrowRight, CheckCircle2, RefreshCw } from "lucide-react";

import {
  mhErrorBoxClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";

const BLANK_POINTS = [
  "Pre-filled standard ATS sections (Experience, Skills, Education)",
  "Resume name & position automatically sync as you edit Personal Info",
  "Automatic cloud saving to your account",
];

interface CreateResumeBlankPanelProps {
  isLoading: boolean;
  loadingStep: string;
  errorMessage: string | null;
  onClickStart: () => void;
}

export function CreateResumeBlankPanel({
  isLoading,
  loadingStep,
  errorMessage,
  onClickStart,
}: CreateResumeBlankPanelProps) {
  return (
    <div className="space-y-5">
      <ul className="space-y-3 rounded-2xl bg-mh-soft p-4">
        {BLANK_POINTS.map((point) => (
          <li
            key={point}
            className="flex items-start gap-2.5 text-sm font-medium text-mh-ink"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-mh-accent"
              aria-hidden="true"
            />
            <span>{point}</span>
          </li>
        ))}
      </ul>

      {errorMessage && (
        <div role="alert" className={mhErrorBoxClass}>
          {errorMessage}
        </div>
      )}

      <button
        type="button"
        onClick={onClickStart}
        disabled={isLoading}
        className={`${mhPrimaryButtonClass} w-full min-h-12`}
      >
        {isLoading ? (
          <>
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{loadingStep || "Creating resume…"}</span>
          </>
        ) : (
          <>
            <span>Start blank resume</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>
    </div>
  );
}
