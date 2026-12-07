"use client";

import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { mhCardClass } from "@/components/ui/themeClasses";

interface JobDescriptionCardProps {
  jobDescription: string;
  position?: string;
  isExpanded: boolean;
  onToggle: () => void;
}

export function JobDescriptionCard({
  jobDescription,
  position,
  isExpanded,
  onToggle,
}: JobDescriptionCardProps) {
  const panelId = useId();

  return (
    <section className={`${mhCardClass} overflow-hidden`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        aria-controls={panelId}
        className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-mh-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint focus-visible:ring-inset"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-mh-muted transition-transform duration-200 ${
              isExpanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
          <span className="font-display text-lg font-semibold whitespace-nowrap text-mh-ink">
            Job description
          </span>
          {position && (
            <span className="truncate text-[15px] text-mh-muted">
              · {position}
            </span>
          )}
        </span>
        <span className="shrink-0 text-sm font-bold text-mh-accent-ink">
          {isExpanded ? "Hide" : "View"}
        </span>
      </button>

      {isExpanded && (
        <div id={panelId} className="space-y-2 border-t border-mh-line px-5 py-4">
          <textarea
            readOnly
            value={jobDescription}
            rows={8}
            aria-label="Job description (read only)"
            className="w-full resize-y rounded-2xl border border-mh-line bg-mh-soft p-3.5 text-[15px] leading-relaxed text-mh-ink"
          />
          <p className="text-right font-mono text-sm text-mh-muted">
            {jobDescription.length.toLocaleString()} characters
          </p>
        </div>
      )}
    </section>
  );
}
