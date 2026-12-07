"use client";

import { useId } from "react";
import { ChevronDown, ListChecks } from "lucide-react";
import type { TailorChangesGroup } from "@/lib/types";
import { mhCardClass } from "@/components/ui/themeClasses";
import { TailorChangesList } from "./TailorChangesList";

interface TailorChangesSummaryProps {
  changes: TailorChangesGroup;
  totalCount: number;
  isExpanded: boolean;
  onToggle: () => void;
}

export function TailorChangesSummary({
  changes,
  totalCount,
  isExpanded,
  onToggle,
}: TailorChangesSummaryProps) {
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
          <ListChecks className="h-5 w-5 shrink-0 text-mh-accent" aria-hidden="true" />
          <span className="font-display text-lg font-semibold text-mh-ink">
            AI optimizations summary
          </span>
          <span className="rounded-full bg-mh-soft px-2.5 py-0.5 text-sm font-bold text-mh-ink">
            {totalCount}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-mh-accent-ink">
          {isExpanded ? "Hide" : "View"}
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              isExpanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isExpanded && (
        <div
          id={panelId}
          className="max-h-96 overflow-y-auto border-t border-mh-line px-5 py-4"
        >
          <TailorChangesList changes={changes} />
        </div>
      )}
    </section>
  );
}
