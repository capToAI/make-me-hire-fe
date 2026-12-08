"use client";

import { useMemo, useState } from "react";
import type { TailoredResumeResponse } from "@/lib/types";
import { NoticeBanner } from "@/components/landing/NoticeBanner";
import { JobDescriptionCard } from "./JobDescriptionCard";
import { ResumeComparisonView } from "./ResumeComparisonView";
import { TailorChangesSummary } from "./TailorChangesSummary";
import { TailorScoreCard } from "./TailorScoreCard";
import { TailorStudioHeader } from "./TailorStudioHeader";

interface ResumeTailorViewProps {
  tailoredResult: TailoredResumeResponse;
  jobDescription: string;
  onDiscard: () => void;
  onRecalculateWithSkills: (
    confirmedSkills: string[],
    rejectedSkills: string[]
  ) => Promise<void>;
  isRecalculating: boolean;
}

export function ResumeTailorView({
  tailoredResult,
  jobDescription,
  onDiscard,
  onRecalculateWithSkills,
  isRecalculating,
}: ResumeTailorViewProps) {
  // Local state for staged skills to add
  const [stagedSkills, setStagedSkills] = useState<string[]>([]);
  const [hasAppliedSkills, setHasAppliedSkills] = useState(false);
  const [isJobDescExpanded, setIsJobDescExpanded] = useState(false);
  const [isChangesExpanded, setIsChangesExpanded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Warnings from the backend (e.g. score went down). Dismissed per result: a new
  // result object brings its warnings back.
  const [dismissedWarningsFor, setDismissedWarningsFor] =
    useState<TailoredResumeResponse | null>(null);
  const warningList =
    dismissedWarningsFor === tailoredResult ? [] : (tailoredResult.warnings ?? []);

  // Check if skills have already been integrated into tailoredResult (one-time lock)
  const isSkillsAlreadyTailored = useMemo(() => {
    if (hasAppliedSkills) return true;
    const addedSkills = tailoredResult.changes?.skills?.some((item) =>
      item.title?.toLowerCase().includes("user-confirmed") ||
      item.title?.toLowerCase().includes("confirmed") ||
      item.description?.toLowerCase().includes("added confirmed")
    );
    return Boolean(addedSkills);
  }, [hasAppliedSkills, tailoredResult.changes?.skills]);

  // Extract matched keywords: prioritize tailoredResult.matchedKeywords from ATS evaluation
  const matchedKeywords = useMemo(() => {
    if (Array.isArray(tailoredResult.matchedKeywords) && tailoredResult.matchedKeywords.length > 0) {
      return tailoredResult.matchedKeywords;
    }

    const tailoredSkillsSection = Object.values(
      tailoredResult.tailoredResumeData.sections || {}
    ).find((sec) => sec.type === "skills");

    const rawSkillsItems = (
      tailoredSkillsSection?.data as { items?: unknown } | undefined
    )?.items;
    const skillsItems: string[] = Array.isArray(rawSkillsItems)
      ? (rawSkillsItems as string[])
      : [];

    const changeKeywords = (tailoredResult.changes?.keywords || []).map(
      (k) => k.title
    );

    const positionWords = tailoredResult.position
      ? [tailoredResult.position]
      : [];

    return Array.from(
      new Set([...positionWords, ...skillsItems, ...changeKeywords])
    ).filter(Boolean);
  }, [tailoredResult]);

  // Missing skills: prioritize suggestedSkills, fallback to missingSkills / missingKeywords
  const missingSkills = useMemo(() => {
    if (Array.isArray(tailoredResult.suggestedSkills) && tailoredResult.suggestedSkills.length > 0) {
      return tailoredResult.suggestedSkills.map((s) => s.name);
    }
    if (Array.isArray(tailoredResult.missingSkills) && tailoredResult.missingSkills.length > 0) {
      return tailoredResult.missingSkills;
    }
    if (Array.isArray(tailoredResult.missingKeywords) && tailoredResult.missingKeywords.length > 0) {
      return tailoredResult.missingKeywords;
    }
    return [];
  }, [tailoredResult]);

  // Toggle staging of a missing skill
  const handleToggleSkill = (skillName: string) => {
    if (isSkillsAlreadyTailored) return;
    setStagedSkills((prev) =>
      prev.includes(skillName)
        ? prev.filter((s) => s !== skillName)
        : [...prev, skillName]
    );
  };

  // Trigger recalculation with staged skills (one-time generation)
  const handleRegenerate = async () => {
    if (stagedSkills.length === 0 || isSkillsAlreadyTailored) return;
    setErrorMessage(null);
    try {
      const rejected = missingSkills.filter((s) => !stagedSkills.includes(s));
      await onRecalculateWithSkills(stagedSkills, rejected);
      setStagedSkills([]);
      setHasAppliedSkills(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to recalculate tailored score";
      setErrorMessage(msg);
    }
  };

  const stagedCount = stagedSkills.length;

  const totalChangesCount =
    (tailoredResult.changes?.summary?.length || 0) +
    (tailoredResult.changes?.experience?.length || 0) +
    (tailoredResult.changes?.projects?.length || 0) +
    (tailoredResult.changes?.keywords?.length || 0) +
    (tailoredResult.changes?.skills?.length || 0);

  return (
    <div className="space-y-3">
      <TailorStudioHeader
        hasSavedCopy={Boolean(tailoredResult.tailoredResumeId)}
        isRecalculating={isRecalculating}
        onDiscard={onDiscard}
      />

      {errorMessage && (
        <NoticeBanner
          variant="error"
          title="Tailoring Notice"
          message={errorMessage}
          onClickDismiss={() => setErrorMessage(null)}
        />
      )}

      {warningList.length > 0 && (
        <NoticeBanner
          variant="warning"
          title="Please review"
          message={warningList.join(" ")}
          onClickDismiss={() => setDismissedWarningsFor(tailoredResult)}
        />
      )}

      {/* 2-Column Split: Controls (Left) & Resume Preview (Right) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-5">
          <JobDescriptionCard
            jobDescription={jobDescription}
            position={tailoredResult.position}
            isExpanded={isJobDescExpanded}
            onToggle={() => setIsJobDescExpanded((prev) => !prev)}
          />

          <TailorScoreCard
            tailoredResult={tailoredResult}
            matchedKeywordList={matchedKeywords}
            missingSkillList={missingSkills}
            stagedSkillList={stagedSkills}
            isSkillsLocked={isSkillsAlreadyTailored}
            isRecalculating={isRecalculating}
            onToggleSkill={handleToggleSkill}
            onClickRegenerate={handleRegenerate}
          />

          <TailorChangesSummary
            changes={tailoredResult.changes}
            totalCount={totalChangesCount}
            isExpanded={isChangesExpanded}
            onToggle={() => setIsChangesExpanded((prev) => !prev)}
          />
        </div>

        {/* Right Column: one preview canvas with [Tailored] / [Base Resume] tabs */}
        <div className="flex h-[75vh] min-h-[600px] flex-col lg:sticky lg:top-4 lg:h-[calc(100vh-10.5rem)]">
          <ResumeComparisonView
            originalResume={tailoredResult.originalResumeData}
            tailoredResume={tailoredResult.tailoredResumeData}
            resumeName={tailoredResult.resumeName}
            resumeId={tailoredResult.resumeId}
            tailoredResumeId={tailoredResult.tailoredResumeId}
            className="h-full"
          />
        </div>
      </div>
    </div>
  );
}
