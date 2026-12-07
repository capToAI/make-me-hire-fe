"use client";

import { Award, Briefcase, Calendar, FileText } from "lucide-react";
import type { AtsMatchRank } from "@/lib/types";
import { mhCardClass } from "@/components/ui/themeClasses";
import { getScoreTone } from "./scoreTone";

interface ScoreOverviewProps {
  score: number;
  rank: AtsMatchRank;
  summary: string;
  resumeName: string;
  position: string;
  analyzedAt: string;
}

const RADIUS = 56;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ScoreOverview({
  score,
  rank,
  summary,
  resumeName,
  position,
  analyzedAt,
}: ScoreOverviewProps) {
  const tone = getScoreTone(score);
  const strokeDashoffset = CIRCUMFERENCE - (score / 100) * CIRCUMFERENCE;
  const analyzedDate = new Date(analyzedAt);
  const dateLabel = Number.isNaN(analyzedDate.getTime())
    ? ""
    : analyzedDate.toLocaleDateString();

  return (
    <section className={`${mhCardClass} p-5 sm:p-6`} aria-label="ATS score">
      <div className="flex flex-col items-center gap-5 @lg:flex-row @lg:items-center">
        <div
          className="relative flex h-36 w-36 shrink-0 items-center justify-center"
          role="img"
          aria-label={`ATS score ${score} out of 100`}
        >
          <svg
            className="h-full w-full -rotate-90"
            viewBox="0 0 130 130"
            aria-hidden="true"
          >
            <circle
              cx="65"
              cy="65"
              r={RADIUS}
              className="stroke-mh-soft"
              strokeWidth="11"
              fill="transparent"
            />
            <circle
              cx="65"
              cy="65"
              r={RADIUS}
              className={`${tone.strokeClass} transition-[stroke-dashoffset] duration-1000 ease-out`}
              strokeWidth="11"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
            />
          </svg>
          <div className="absolute flex flex-col items-center text-center">
            <span
              className={`font-display text-5xl leading-none font-bold tracking-tight ${tone.textClass}`}
            >
              {score}
            </span>
            <span className="mt-1 text-[13px] font-semibold text-mh-muted">
              out of 100
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1 text-center @lg:text-left">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold ${tone.badgeClass}`}
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>{rank}</span>
          </span>

          <h2 className="mt-2 font-display text-2xl font-semibold text-mh-ink">
            ATS compatibility
          </h2>

          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-mh-muted @lg:justify-start">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-mh-ink">
              <FileText className="h-4 w-4 shrink-0 text-mh-accent" aria-hidden="true" />
              <span className="truncate">{resumeName}</span>
            </span>
            {position && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{position}</span>
              </span>
            )}
            {dateLabel && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{dateLabel}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {summary && (
        <p className="mt-5 rounded-2xl bg-mh-soft p-4 text-[15px] leading-relaxed text-mh-ink">
          {summary}
        </p>
      )}
    </section>
  );
}
