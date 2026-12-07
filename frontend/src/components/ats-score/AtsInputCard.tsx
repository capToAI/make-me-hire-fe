"use client";

import { Gauge, RefreshCw } from "lucide-react";
import type { ResumeListItem } from "@/lib/types";
import {
  mhCardClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";
import { JobDescriptionInput } from "./JobDescriptionInput";
import { ResumeSelector } from "./ResumeSelector";

interface AtsInputCardProps {
  resumeList: ResumeListItem[];
  selectedResumeId: string | null;
  isLoadingResumes: boolean;
  jobDescription: string;
  isAnalyzing: boolean;
  isAnalyzedAndUnchanged: boolean;
  canCheck: boolean;
  onSelectResume: (resume: ResumeListItem) => void;
  onChangeJobDescription: (value: string) => void;
  onClickCheckScore: () => void;
}

interface StepHeadingProps {
  step: number;
  title: string;
  id: string;
}

function StepHeading({ step, title, id }: StepHeadingProps) {
  return (
    <h2
      id={id}
      className="flex items-center gap-2.5 font-display text-lg font-semibold text-mh-ink"
    >
      <span
        className="flex h-7 w-7 items-center justify-center rounded-full bg-mh-ink text-sm font-bold text-white"
        aria-hidden="true"
      >
        {step}
      </span>
      <span>{title}</span>
    </h2>
  );
}

export function AtsInputCard({
  resumeList,
  selectedResumeId,
  isLoadingResumes,
  jobDescription,
  isAnalyzing,
  isAnalyzedAndUnchanged,
  canCheck,
  onSelectResume,
  onChangeJobDescription,
  onClickCheckScore,
}: AtsInputCardProps) {
  const renderAction = () => {
    if (isAnalyzing) {
      return (
        <button
          type="button"
          disabled
          className={`${mhPrimaryButtonClass} w-full`}
        >
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Analyzing Resume...</span>
        </button>
      );
    }
    if (isAnalyzedAndUnchanged) {
      return (
        <div
          role="status"
          className="w-full rounded-full border-2 border-dashed border-mh-field bg-mh-soft px-4 py-3 text-center text-[15px] font-semibold text-mh-muted select-none"
        >
          Checked. Edit the job description to check again
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={onClickCheckScore}
        disabled={!canCheck}
        className={`${mhPrimaryButtonClass} w-full`}
      >
        <Gauge className="h-[18px] w-[18px]" aria-hidden="true" />
        <span>Check ATS Score</span>
      </button>
    );
  };

  return (
    <div className={`${mhCardClass} space-y-6 p-5 sm:p-6`}>
      <section className="space-y-3" aria-labelledby="ats-step-resume">
        <StepHeading step={1} title="Choose a resume" id="ats-step-resume" />
        <ResumeSelector
          resumes={resumeList}
          selectedResumeId={selectedResumeId}
          onSelectResume={onSelectResume}
          isLoading={isLoadingResumes}
        />
      </section>

      <section className="space-y-3" aria-labelledby="ats-step-job">
        <StepHeading
          step={2}
          title="Paste the job description"
          id="ats-step-job"
        />
        <JobDescriptionInput
          value={jobDescription}
          onChange={onChangeJobDescription}
          disabled={isAnalyzing}
        />
      </section>

      <section className="space-y-3" aria-labelledby="ats-step-check">
        <StepHeading step={3} title="Check your score" id="ats-step-check" />
        {renderAction()}
      </section>
    </div>
  );
}
