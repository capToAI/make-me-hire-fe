"use client";

import { AlertCircle, Plus, RefreshCw, Sparkles } from "lucide-react";

import {
  mhCardClass,
  mhPrimaryButtonClass,
  mhSecondaryButtonClass,
} from "@/components/ui/themeClasses";

interface DashboardErrorProps {
  message: string;
  onClickRetry: () => void;
}

export function DashboardError({ message, onClickRetry }: DashboardErrorProps) {
  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-mh-danger-line bg-mh-danger-tint p-4 text-sm text-mh-danger-ink"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onClickRetry}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 font-bold underline hover:bg-white/60"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        <span>Retry</span>
      </button>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <ul
      className="grid animate-pulse grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-6"
      aria-label="Loading resumes"
    >
      {[1, 2, 3].map((n) => (
        <li key={n} className={`${mhCardClass} overflow-hidden`}>
          <div className="h-[170px] border-b border-mh-line bg-mh-soft" />
          <div className="space-y-3 p-5">
            <div className="h-3.5 w-1/3 rounded bg-mh-soft" />
            <div className="h-5 w-3/4 rounded bg-mh-line" />
            <div className="h-3.5 w-1/2 rounded bg-mh-soft" />
            <div className="h-11 w-full rounded-full bg-mh-soft" />
          </div>
        </li>
      ))}
    </ul>
  );
}

interface DashboardEmptyProps {
  onClickCreate: () => void;
  onClickImport: () => void;
}

export function DashboardEmpty({
  onClickCreate,
  onClickImport,
}: DashboardEmptyProps) {
  return (
    <div
      className={`${mhCardClass} border-2 border-dashed border-mh-field p-8 text-center sm:p-12`}
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
        <Sparkles className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="font-display text-2xl font-semibold text-mh-ink">
        No resumes yet
      </h2>
      <p className="mx-auto mt-2 mb-6 max-w-md leading-relaxed text-mh-muted">
        You haven’t created any resumes yet. Start building an ATS-compliant
        resume from scratch or import your existing PDF.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onClickCreate}
          className={mhPrimaryButtonClass}
        >
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          <span>Create your first resume</span>
        </button>
        <button
          type="button"
          onClick={onClickImport}
          className={mhSecondaryButtonClass}
        >
          <span>Import from PDF</span>
        </button>
      </div>
    </div>
  );
}

interface DashboardNoMatchProps {
  searchQuery: string;
  onClickClear: () => void;
}

export function DashboardNoMatch({
  searchQuery,
  onClickClear,
}: DashboardNoMatchProps) {
  return (
    <div className={`${mhCardClass} p-8 text-center`}>
      <p className="font-semibold text-mh-ink wrap-anywhere">
        No resumes matched &ldquo;{searchQuery}&rdquo;
      </p>
      <button
        type="button"
        onClick={onClickClear}
        className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-bold text-mh-accent underline hover:bg-mh-soft"
      >
        Clear search filter
      </button>
    </div>
  );
}
