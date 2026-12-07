import type { ResumeListItem } from "@/lib/types";

/** Short "5m ago" style label. Falls back to a date for old items. */
export const formatTimeAgo = (dateStr: string): string => {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "Recently";

  const diffMs = Date.now() - date.getTime();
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
};

export const isTailoredResume = (resume: ResumeListItem): boolean =>
  resume.resumeType === "tailored";

/** Records without a type count as base (same rule as the dashboard). */
export const isBaseResume = (resume: ResumeListItem): boolean =>
  (resume.resumeType || "base") === "base";
