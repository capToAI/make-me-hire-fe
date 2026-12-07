"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { mhCardClass } from "@/components/ui/themeClasses";

const LOADING_STEP_LIST = [
  "Reading your resume sections and skills...",
  "Finding the key requirements in the job description...",
  "Comparing keywords and tech stack...",
  "Calculating your score and writing tips...",
];

export function AtsLoadingState() {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStepIndex((prev) => (prev + 1) % LOADING_STEP_LIST.length);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  return (
    <div
      className={`${mhCardClass} flex min-h-[460px] flex-col items-center justify-center p-6 text-center sm:p-10`}
      role="status"
      aria-live="polite"
    >
      <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-mh-accent-tint" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-mh-accent text-white">
          <Sparkles className="h-8 w-8" aria-hidden="true" />
        </span>
      </div>

      <h2 className="font-display text-2xl font-semibold text-mh-ink">
        Checking your resume...
      </h2>
      <p className="mx-auto mt-2 max-w-md text-mh-muted">
        We compare your resume with the job description. This takes a few
        seconds.
      </p>

      <div className="mx-auto mt-6 w-full max-w-md rounded-2xl bg-mh-soft p-4">
        <div className="flex items-center gap-3 text-left">
          <Loader2
            className="h-5 w-5 shrink-0 animate-spin text-mh-accent"
            aria-hidden="true"
          />
          <p className="text-[15px] font-semibold text-mh-ink">
            {LOADING_STEP_LIST[currentStepIndex]}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-1.5" aria-hidden="true">
          {LOADING_STEP_LIST.map((step, idx) => (
            <div
              key={step}
              className={`h-1.5 rounded-full transition-colors duration-300 ${
                idx <= currentStepIndex ? "bg-mh-accent" : "bg-mh-line"
              }`}
            />
          ))}
        </div>
      </div>

      <p className="mt-6 flex items-center justify-center gap-2 text-sm text-mh-muted">
        <CheckCircle2 className="h-4 w-4 text-mh-good" aria-hidden="true" />
        <span>Your saved resume is not changed</span>
      </p>
    </div>
  );
}
