"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { mhCardClass } from "@/components/ui/themeClasses";

const STAGES = [
  { label: "Analyzing current ATS evaluation results", duration: 2500 },
  { label: "Identifying keyword and competence alignment opportunities", duration: 3000 },
  { label: "Tailoring professional summary and experience bullet points", duration: 4000 },
  { label: "Extracting missing skills requiring candidate review", duration: 3000 },
  { label: "Calculating tailored ATS score and preparing comparison", duration: 3500 },
];

export function TailorProgressState() {
  const [currentStage, setCurrentStage] = useState(0);

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    const advance = (idx: number) => {
      if (idx < STAGES.length - 1) {
        timeoutId = setTimeout(() => {
          setCurrentStage(idx + 1);
          advance(idx + 1);
        }, STAGES[idx].duration);
      }
    };

    advance(0);
    return () => clearTimeout(timeoutId);
  }, []);

  return (
    <div
      className={`${mhCardClass} mx-auto max-w-xl space-y-6 p-6 text-center sm:p-10`}
      role="status"
      aria-live="polite"
    >
      <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-mh-accent-tint" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-mh-accent text-white">
          <Sparkles className="h-8 w-8" aria-hidden="true" />
        </span>
      </div>

      <div>
        <h2 className="font-display text-2xl font-semibold text-mh-ink">
          Tailoring your resume
        </h2>
        <p className="mx-auto mt-2 max-w-md text-mh-muted">
          Our AI is improving keyword match, refining bullet points, and
          checking ATS fit. Your facts stay true.
        </p>
      </div>

      <ol className="mx-auto max-w-md space-y-3 rounded-2xl bg-mh-soft p-4 text-left">
        {STAGES.map((stage, idx) => {
          const isDone = idx < currentStage;
          const isCurrent = idx === currentStage;

          return (
            <li
              key={stage.label}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex items-center gap-3 transition-opacity duration-300 ${
                isDone || isCurrent ? "opacity-100" : "opacity-60"
              }`}
            >
              {isDone ? (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-mh-good"
                  aria-hidden="true"
                />
              ) : isCurrent ? (
                <Loader2
                  className="h-5 w-5 shrink-0 animate-spin text-mh-accent"
                  aria-hidden="true"
                />
              ) : (
                <span
                  className="h-5 w-5 shrink-0 rounded-full border-2 border-mh-field"
                  aria-hidden="true"
                />
              )}
              <span
                className={`text-[15px] ${
                  isCurrent
                    ? "font-bold text-mh-ink"
                    : isDone
                      ? "font-medium text-mh-ink"
                      : "text-mh-muted"
                }`}
              >
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
