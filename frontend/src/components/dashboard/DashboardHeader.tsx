"use client";

import type { ChangeEvent } from "react";
import { Plus, Search } from "lucide-react";

import {
  mhInputClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";

interface DashboardHeaderProps {
  resumeCount: number;
  isLoading: boolean;
  hasResumes: boolean;
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  onClickCreate: () => void;
}

export function DashboardHeader({
  resumeCount,
  isLoading,
  hasResumes,
  searchQuery,
  onChangeSearch,
  onClickCreate,
}: DashboardHeaderProps) {
  const onChangeInput = (e: ChangeEvent<HTMLInputElement>) =>
    onChangeSearch(e.target.value);

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pb-6">
      <div className="min-w-0">
        <h1 className="font-display text-[clamp(2.2rem,4.6vw,3.2rem)] font-bold leading-[1.08] tracking-[-0.03em] text-mh-ink">
          My resumes
          {!isLoading && (
            <span className="ml-3 inline-flex h-10 min-w-10 items-center justify-center rounded-full bg-white px-3 align-middle text-xl shadow-mh-card">
              {resumeCount}
            </span>
          )}
        </h1>
        <p className="mt-2 text-mh-muted">
          Manage, edit, or create targeted resumes for your job applications.
        </p>
      </div>

      <div className="flex flex-1 basis-[300px] flex-wrap items-center justify-end gap-3">
        {hasResumes && (
          <div className="relative max-w-xs min-w-[220px] flex-1">
            <label htmlFor="resume-search" className="sr-only">
              Search resumes or roles
            </label>
            <Search
              className="pointer-events-none absolute top-3.5 left-4 h-[18px] w-[18px] text-mh-muted"
              aria-hidden="true"
            />
            <input
              id="resume-search"
              type="text"
              value={searchQuery}
              onChange={onChangeInput}
              placeholder="Search resumes or roles…"
              className={`${mhInputClass} pl-11`}
            />
          </div>
        )}

        <button
          type="button"
          onClick={onClickCreate}
          className={`${mhPrimaryButtonClass} w-full sm:w-auto`}
        >
          <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
          <span>Create new resume</span>
        </button>
      </div>
    </div>
  );
}
