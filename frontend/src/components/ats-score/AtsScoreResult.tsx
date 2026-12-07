"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import type { AtsScoreData } from "@/lib/types";
import {
  mhCardClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";
import { AtsFeedbackList } from "./AtsFeedbackList";
import { KeywordBadgeList } from "./KeywordBadgeList";
import { ScoreOverview } from "./ScoreOverview";

interface AtsScoreResultProps {
  result: AtsScoreData;
  onTailorResume: () => void;
  isTailoring?: boolean;
}

export function AtsScoreResult({
  result,
  onTailorResume,
  isTailoring = false,
}: AtsScoreResultProps) {
  return (
    <div className="@container space-y-5">
      <ScoreOverview
        score={result.score}
        rank={result.rank}
        summary={result.summary}
        resumeName={result.resumeName || "Selected Resume"}
        position={result.position}
        analyzedAt={result.analyzedAt}
      />

      <KeywordBadgeList
        matchedKeywords={result.matchedKeywords || []}
        missingKeywords={result.missingKeywords || []}
        matchedSkills={result.matchedSkills || []}
        missingSkills={result.missingSkills || []}
      />

      <AtsFeedbackList
        strengths={result.strengths || []}
        improvements={result.improvements || []}
        recommendations={result.recommendations || []}
      />

      <section
        className={`${mhCardClass} flex flex-col justify-between gap-4 border-mh-accent-tint bg-mh-accent-tint p-5 sm:flex-row sm:items-center sm:p-6`}
        aria-label="Tailor your resume"
      >
        <div>
          <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-mh-accent-ink">
            <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Want a higher score?</span>
          </h3>
          <p className="mt-1 max-w-md text-[15px] text-mh-ink">
            Let AI rewrite your resume for this job, truthfully, and watch the
            score go up.
          </p>
        </div>

        <button
          type="button"
          onClick={onTailorResume}
          disabled={isTailoring}
          className={`${mhPrimaryButtonClass} shrink-0`}
        >
          <span>Tailor for this Job</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
