"use client";

import { Check, CheckCircle, RefreshCw, Sparkles, X } from "lucide-react";
import type { TailoredResumeResponse } from "@/lib/types";
import {
  mhCardClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";
import { getScoreTone } from "../scoreTone";

interface TailorScoreCardProps {
  tailoredResult: TailoredResumeResponse;
  matchedKeywordList: string[];
  missingSkillList: string[];
  stagedSkillList: string[];
  isSkillsLocked: boolean;
  isRecalculating: boolean;
  onToggleSkill: (skillName: string) => void;
  onClickRegenerate: () => void;
}

const SMALL_CHIP =
  "inline-flex items-center rounded-full border px-3 py-1 text-sm font-semibold";

export function TailorScoreCard({
  tailoredResult,
  matchedKeywordList,
  missingSkillList,
  stagedSkillList,
  isSkillsLocked,
  isRecalculating,
  onToggleSkill,
  onClickRegenerate,
}: TailorScoreCardProps) {
  const stagedCount = stagedSkillList.length;
  const tone = getScoreTone(tailoredResult.tailoredScore);
  // Real change in score. It can be negative or zero: the backend no longer hides a drop.
  const scoreDifference = tailoredResult.scoreDifference;

  const renderMissingSection = () => {
    if (isSkillsLocked) {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-base font-semibold text-mh-ink">
              <CheckCircle className="h-4 w-4 text-mh-good" aria-hidden="true" />
              <span>Skills integrated</span>
            </h3>
            <span className="rounded-full border border-mh-good-line bg-mh-good-tint px-2.5 py-0.5 text-sm font-bold text-mh-good-ink">
              Finalized
            </span>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl bg-mh-good-tint p-3.5 text-mh-good-ink">
            <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Confirmed skills built into resume</p>
              <p className="mt-0.5 text-sm leading-relaxed">
                Your confirmed skills have been integrated and the final ATS
                score is now calculated.
              </p>
            </div>
          </div>

          {missingSkillList.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-mh-muted">
                Remaining job keywords ({missingSkillList.length})
              </p>
              <ul className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {missingSkillList.map((skill, i) => (
                  <li
                    key={`${i}-${skill}`}
                    className={`${SMALL_CHIP} border-mh-line bg-mh-soft text-mh-muted`}
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 font-display text-base font-semibold text-mh-ink">
            <X className="h-4 w-4 text-mh-danger" aria-hidden="true" />
            <span>Missing keywords ({missingSkillList.length})</span>
          </h3>
          {stagedCount > 0 && (
            <span
              className="rounded-full bg-mh-accent-tint px-2.5 py-0.5 text-sm font-bold text-mh-accent-ink"
              aria-live="polite"
            >
              {stagedCount} selected
            </span>
          )}
        </div>

        {missingSkillList.length > 0 ? (
          <>
            <ul className="flex flex-wrap gap-2">
              {missingSkillList.map((skill, i) => {
                const isStaged = stagedSkillList.includes(skill);
                return (
                  <li key={`${i}-${skill}`}>
                    <button
                      type="button"
                      aria-pressed={isStaged}
                      onClick={() => onToggleSkill(skill)}
                      className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint ${
                        isStaged
                          ? "border-mh-accent bg-mh-accent-tint text-mh-accent-ink"
                          : "border-mh-field bg-white text-mh-ink hover:bg-mh-soft"
                      }`}
                    >
                      <span>{skill}</span>
                      {isStaged ? (
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Check
                          className="h-3.5 w-3.5 text-mh-muted"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <p className="text-sm text-mh-muted">
              Select any keywords you have and click below to integrate them
              into the tailored resume.
            </p>

            {stagedCount > 0 && (
              <button
                type="button"
                onClick={onClickRegenerate}
                disabled={isRecalculating}
                className={`${mhPrimaryButtonClass} w-full`}
              >
                {isRecalculating ? (
                  <>
                    <RefreshCw
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Generating Tailored Resume...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Integrate Skills &amp; Generate ({stagedCount})</span>
                  </>
                )}
              </button>
            )}
          </>
        ) : (
          <p className="font-semibold text-mh-good-ink">
            All critical job keywords have been matched!
          </p>
        )}
      </div>
    );
  };

  return (
    <section className={`${mhCardClass} space-y-5 p-5 sm:p-6`} aria-label="ATS match score">
      <div>
        <h2 className="font-display text-xl font-semibold text-mh-ink">
          ATS match score
        </h2>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-semibold text-mh-muted">Base</span>
            <span className="font-display text-2xl font-bold text-mh-muted">
              {tailoredResult.originalScore}
            </span>
          </div>

          <span className="font-bold text-mh-field" aria-hidden="true">
            →
          </span>

          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-bold text-mh-ink">Tailored</span>
            <span
              className={`font-display text-4xl leading-none font-bold ${tone.textClass}`}
            >
              {tailoredResult.tailoredScore}
            </span>
            <span className="text-base font-bold text-mh-muted">/100</span>
            <span
              className={`ml-1 rounded-full border px-2.5 py-0.5 text-sm font-bold ${
                scoreDifference > 0
                  ? "border-mh-good-line bg-mh-good-tint text-mh-good-ink"
                  : scoreDifference < 0
                    ? "border-mh-danger-line bg-mh-danger-tint text-mh-danger-ink"
                    : "border-mh-line bg-mh-soft text-mh-muted"
              }`}
            >
              {scoreDifference > 0 ? `+${scoreDifference}` : scoreDifference}
            </span>
          </div>
        </div>

        <div
          className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-mh-soft"
          role="img"
          aria-label={`Score went from ${tailoredResult.originalScore} to ${tailoredResult.tailoredScore} out of 100`}
        >
          {/* Base part = the lower of the two scores; green part = gain only (never negative). */}
          <div
            style={{
              width: `${Math.min(tailoredResult.originalScore, tailoredResult.tailoredScore)}%`,
            }}
            className="h-full bg-mh-ink transition-[width] duration-500"
          />
          <div
            style={{ width: `${Math.max(0, scoreDifference)}%` }}
            className="h-full bg-mh-good transition-[width] duration-500"
          />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="flex items-center gap-1.5 font-display text-base font-semibold text-mh-ink">
          <Check className="h-4 w-4 text-mh-good" aria-hidden="true" />
          <span>Matched keywords ({matchedKeywordList.length})</span>
        </h3>
        <ul className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {matchedKeywordList.map((kw, i) => (
            <li
              key={`${i}-${kw}`}
              className={`${SMALL_CHIP} border-mh-good-line bg-mh-good-tint text-mh-good-ink`}
            >
              {kw}
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-mh-line pt-4">{renderMissingSection()}</div>
    </section>
  );
}
