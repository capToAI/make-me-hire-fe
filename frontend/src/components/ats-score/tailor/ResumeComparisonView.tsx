"use client";

import { useState } from "react";
import Link from "next/link";
import { Edit3, FileText, Sparkles } from "lucide-react";
import type { ResumeState } from "@/lib/types";
import { PreviewPanel } from "@/components/PreviewPanel";
import {
  mhCardClass,
  mhSmallButtonClass,
} from "@/components/ui/themeClasses";

interface ResumeComparisonViewProps {
  originalResume: ResumeState;
  tailoredResume: ResumeState;
  resumeName: string;
  resumeId?: string;
  tailoredResumeId?: string;
  className?: string;
}

type TabType = "tailored" | "base";

const tabButtonClass = (isActive: boolean) =>
  `inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[15px] font-bold transition-colors focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint ${
    isActive ? "bg-mh-ink text-white" : "text-mh-muted hover:bg-white hover:text-mh-ink"
  }`;

export function ResumeComparisonView({
  originalResume,
  tailoredResume,
  resumeName,
  resumeId,
  tailoredResumeId,
  className = "h-full",
}: ResumeComparisonViewProps) {
  // Tailored tab is first and active by default
  const [activeTab, setActiveTab] = useState<TabType>("tailored");
  const safeResumeName = resumeName.trim().replace(/\s+/g, "_") || "Resume";

  const activeTargetId =
    activeTab === "tailored" ? tailoredResumeId || resumeId : resumeId;
  const currentResume = activeTab === "tailored" ? tailoredResume : originalResume;
  const currentLabel = activeTab === "tailored" ? "Tailored Resume" : "Base Resume";
  const currentBadge = activeTab === "tailored" ? "ATS Optimized" : "Original Baseline";
  const currentBadgeColor =
    activeTab === "tailored"
      ? "bg-mh-good-tint text-mh-good-ink"
      : "bg-mh-soft text-mh-muted";
  const currentFileName =
    activeTab === "tailored"
      ? `${safeResumeName}_Tailored`
      : `${safeResumeName}_Base`;

  return (
    <div className={`${mhCardClass} flex flex-col p-3 sm:p-4 ${className}`}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-3">
        <div
          role="group"
          aria-label="Choose resume version"
          className="inline-flex items-center gap-1 rounded-full bg-mh-soft p-1"
        >
          <button
            type="button"
            aria-pressed={activeTab === "tailored"}
            onClick={() => setActiveTab("tailored")}
            className={tabButtonClass(activeTab === "tailored")}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Tailored</span>
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "base"}
            onClick={() => setActiveTab("base")}
            className={tabButtonClass(activeTab === "base")}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Base Resume</span>
          </button>
        </div>

        {activeTargetId && (
          <Link
            href={`/builder?id=${encodeURIComponent(activeTargetId)}`}
            className={mhSmallButtonClass}
          >
            <Edit3 className="h-3.5 w-3.5 text-mh-accent" aria-hidden="true" />
            <span>Edit {activeTab === "tailored" ? "Tailored" : "Base"} in Builder</span>
          </Link>
        )}
      </div>

      <div className="min-h-0 flex-1">
        <div className="flex h-full min-h-[480px] flex-col overflow-hidden rounded-2xl border border-mh-line">
          <PreviewPanel
            key={activeTab}
            state={currentResume}
            label={currentLabel}
            badgeText={currentBadge}
            badgeColor={currentBadgeColor}
            customFileName={currentFileName}
            className="h-full"
          />
        </div>
      </div>
    </div>
  );
}
