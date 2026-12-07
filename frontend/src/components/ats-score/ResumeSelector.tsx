"use client";

import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import type { ResumeListItem } from "@/lib/types";
import { ResumeDropdown } from "./ResumeDropdown";

interface ResumeSelectorProps {
  resumes: ResumeListItem[];
  selectedResumeId: string | null;
  onSelectResume: (resume: ResumeListItem) => void;
  isLoading?: boolean;
}

export function ResumeSelector({
  resumes,
  selectedResumeId,
  onSelectResume,
  isLoading = false,
}: ResumeSelectorProps) {
  if (isLoading) {
    return (
      <div
        className="flex flex-wrap items-center gap-2"
        role="status"
        aria-label="Loading resumes"
      >
        <div className="h-14 w-full animate-pulse rounded-[18px] bg-mh-soft" />
      </div>
    );
  }

  if (resumes.length === 0) {
    return (
      <div className="rounded-[18px] border-2 border-dashed border-mh-field bg-mh-soft p-5 text-center">
        <p className="text-[15px] text-mh-muted">
          No saved resumes found. Create or import your resume first.
        </p>
        <Link
          href="/"
          className="mt-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-mh-accent px-5 text-[15px] font-bold text-white shadow-[0_2px_6px_rgba(191,55,24,0.25)] transition-colors hover:bg-mh-accent-hover focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>Create Resume</span>
        </Link>
      </div>
    );
  }

  return (
    <ResumeDropdown
      resumeList={resumes}
      selectedResumeId={selectedResumeId}
      onSelectResume={onSelectResume}
    />
  );
}
