"use client";

import Link from "next/link";
import { Pencil, Sparkles, Trash2 } from "lucide-react";

import type { ResumeListItem } from "@/lib/types";
import {
  mhCardClass,
  mhIconButtonClass,
  mhPrimaryButtonClass,
  mhSecondaryButtonClass,
} from "@/components/ui/themeClasses";

import { ResumeThumbnail } from "./ResumeThumbnail";

interface ResumeCardProps {
  resume: ResumeListItem;
  onDeleteClick: (resume: ResumeListItem) => void;
}

const formatTimeAgo = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMinutes < 1) return "Just now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 30) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Recently";
  }
};

export function ResumeCard({ resume, onDeleteClick }: ResumeCardProps) {
  const resumeName = resume.name || "Untitled Resume";
  const createdLabel = new Date(resume.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <li
      className={`${mhCardClass} flex min-w-0 flex-col overflow-hidden transition-shadow duration-200 hover:shadow-mh-lift`}
    >
      <ResumeThumbnail />

      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <div>
          <p className="text-sm text-mh-muted">
            Updated {formatTimeAgo(resume.updatedAt)}
          </p>

          <h3 className="mt-2 font-display text-xl font-semibold leading-tight wrap-anywhere text-mh-ink">
            {resumeName}
          </h3>
          <p className="mt-1 text-[15px] wrap-anywhere text-mh-muted">
            Target role:{" "}
            <span className="font-semibold text-mh-ink">
              {resume.position || "Not specified"}
            </span>
          </p>
          <p className="mt-0.5 text-sm text-mh-muted">Created {createdLabel}</p>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/builder?id=${encodeURIComponent(resume.id)}`}
            className={`${mhPrimaryButtonClass} flex-1`}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit</span>
          </Link>

          <Link
            href={`/ats-score?resumeId=${encodeURIComponent(resume.id)}`}
            className={mhSecondaryButtonClass}
            title="Check ATS score for this resume"
          >
            <Sparkles className="h-4 w-4 text-mh-accent" aria-hidden="true" />
            <span>Check ATS</span>
          </Link>

          <button
            type="button"
            onClick={() => onDeleteClick(resume)}
            className={`${mhIconButtonClass} hover:bg-mh-danger-tint hover:text-mh-danger`}
            title="Delete this resume"
            aria-label={`Delete ${resumeName}`}
          >
            <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}
