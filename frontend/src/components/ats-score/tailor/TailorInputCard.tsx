"use client";

import { Sparkles } from "lucide-react";
import type { ResumeListItem } from "@/lib/types";
import {
  mhCardClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";
import { JobDescriptionInput } from "../JobDescriptionInput";
import { ResumeSelector } from "../ResumeSelector";
import { StepHeading } from "../StepHeading";

interface TailorInputCardProps {
  resumeList: ResumeListItem[];
  selectedResumeId: string | null;
  isLoadingResumes: boolean;
  jobDescription: string;
  isTailoring: boolean;
  canTailor: boolean;
  onSelectResume: (resume: ResumeListItem) => void;
  onChangeJobDescription: (value: string) => void;
  onClickTailor: () => void;
}

export function TailorInputCard({
  resumeList,
  selectedResumeId,
  isLoadingResumes,
  jobDescription,
  isTailoring,
  canTailor,
  onSelectResume,
  onChangeJobDescription,
  onClickTailor,
}: TailorInputCardProps) {
  return (
    <div className={`${mhCardClass} space-y-6 p-5 sm:p-6`}>
      <section className="space-y-3" aria-labelledby="tailor-step-resume">
        <StepHeading
          step={1}
          title="Choose a resume to tailor"
          id="tailor-step-resume"
        />
        <ResumeSelector
          resumes={resumeList}
          selectedResumeId={selectedResumeId}
          onSelectResume={onSelectResume}
          isLoading={isLoadingResumes}
        />
      </section>

      <section className="space-y-3" aria-labelledby="tailor-step-job">
        <StepHeading
          step={2}
          title="Paste the job description"
          id="tailor-step-job"
        />
        <JobDescriptionInput
          value={jobDescription}
          onChange={onChangeJobDescription}
          disabled={isTailoring}
        />
        <p className="px-1 text-sm text-mh-muted">
          We score your resume against this job first. Tailoring is the next
          step, so nothing is rewritten yet.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="tailor-step-run">
        <StepHeading step={3} title="Tailor your resume" id="tailor-step-run" />
        <button
          type="button"
          onClick={onClickTailor}
          disabled={isTailoring || !canTailor}
          className={`${mhPrimaryButtonClass} w-full`}
        >
          <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          <span>Tailor for this Job</span>
        </button>
      </section>
    </div>
  );
}
