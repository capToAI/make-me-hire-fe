"use client";

import Link from "next/link";
import { FileText, RefreshCw } from "lucide-react";
import type { ResumeListItem, ResumeState } from "@/lib/types";
import { PreviewPanel } from "@/components/PreviewPanel";
import {
  mhCardClass,
  mhSmallButtonClass,
} from "@/components/ui/themeClasses";

interface BaseResumePreviewCardProps {
  selectedResume: ResumeListItem | null;
  baseResumeData: ResumeState | null;
  isLoading: boolean;
}

export function BaseResumePreviewCard({
  selectedResume,
  baseResumeData,
  isLoading,
}: BaseResumePreviewCardProps) {
  const renderBody = () => {
    if (isLoading) {
      return (
        <div
          role="status"
          aria-label="Loading resume preview"
          className="flex h-full items-center justify-center rounded-2xl border-2 border-dashed border-mh-line bg-mh-soft"
        >
          <RefreshCw
            className="h-6 w-6 animate-spin text-mh-accent"
            aria-hidden="true"
          />
        </div>
      );
    }
    if (baseResumeData) {
      return (
        <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-mh-line">
          <PreviewPanel
            state={baseResumeData}
            label="Base Resume"
            badgeText="Original Baseline"
            badgeColor="bg-mh-soft text-mh-muted"
            customFileName={`${selectedResume?.name || "Resume"}_Base`}
            className="h-full"
          />
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-mh-line bg-mh-soft p-8 text-center">
        <FileText className="mb-2 h-10 w-10 text-mh-field" aria-hidden="true" />
        <p className="font-semibold text-mh-ink">Select a resume to preview</p>
      </div>
    );
  };

  return (
    <section
      className={`${mhCardClass} flex h-[75vh] min-h-[560px] flex-col p-3 sm:p-4 lg:sticky lg:top-6 lg:h-[min(860px,calc(100vh-3rem))]`}
      aria-label="Base resume preview"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-mh-soft px-3.5 py-1.5 text-sm font-bold text-mh-ink">
          <FileText className="h-4 w-4 text-mh-accent" aria-hidden="true" />
          <span>Your base resume</span>
        </span>

        {selectedResume && (
          <Link
            href={`/builder?id=${encodeURIComponent(selectedResume.id)}`}
            className={mhSmallButtonClass}
          >
            <span>Edit in Builder</span>
          </Link>
        )}
      </div>

      <div className="min-h-0 flex-1">{renderBody()}</div>
    </section>
  );
}
