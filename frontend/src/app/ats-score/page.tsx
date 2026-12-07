"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { RefreshCw } from "lucide-react";
import {
  checkAtsScore,
  deleteAtsEvaluation,
  fetchAtsHistory,
  fetchUserResumes,
  tailorResume,
} from "@/lib/api";
import type {
  AtsEvaluationRecord,
  AtsScoreData,
  ResumeListItem,
  TailoredResumeResponse,
} from "@/lib/types";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { NoticeBanner } from "@/components/landing/NoticeBanner";
import { AtsEmptyState } from "@/components/ats-score/AtsEmptyState";
import { AtsInputCard } from "@/components/ats-score/AtsInputCard";
import { AtsLoadingState } from "@/components/ats-score/AtsLoadingState";
import { AtsSignInPrompt } from "@/components/ats-score/AtsSignInPrompt";
import { isBaseResume } from "@/components/ats-score/resumeMeta";
import { AtsScoreResult } from "@/components/ats-score/AtsScoreResult";
import { EvaluationHistory } from "@/components/ats-score/EvaluationHistory";
import { TailorProgressState } from "@/components/ats-score/tailor/TailorProgressState";
import { ResumeTailorView } from "@/components/ats-score/tailor/ResumeTailorView";

function AtsScoreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();

  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [selectedResume, setSelectedResume] = useState<ResumeListItem | null>(
    null,
  );
  const [jobDescription, setJobDescription] = useState("");
  const [isLoadingResumes, setIsLoadingResumes] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [atsResult, setAtsResult] = useState<AtsScoreData | null>(null);
  const [isTailoring, setIsTailoring] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [tailoredResult, setTailoredResult] =
    useState<TailoredResumeResponse | null>(null);

  // Track last evaluated inputs to toggle "Checked" state
  const [lastAnalyzedResumeId, setLastAnalyzedResumeId] = useState<
    string | null
  >(null);
  const [lastAnalyzedJobDesc, setLastAnalyzedJobDesc] = useState<string | null>(
    null,
  );

  // ATS Evaluation History state
  const [history, setHistory] = useState<AtsEvaluationRecord[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const isAuthenticated = status === "authenticated";
  const isLoadingAuth = status === "loading";

  // 1. Fetch user's saved resumes
  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;
    setIsLoadingResumes(true);

    fetchUserResumes()
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data) {
          // Only base resumes can be checked. Tailored copies are hidden.
          const baseResumeList = res.data.filter(isBaseResume);
          setResumes(baseResumeList);
          const preselectedId = searchParams.get("resumeId");
          const found = preselectedId
            ? baseResumeList.find((r) => r.id === preselectedId)
            : undefined;
          if (found) {
            setSelectedResume(found);
          } else if (baseResumeList.length > 0 && !selectedResume) {
            setSelectedResume(baseResumeList[0]);
          }
        } else if (res.error) {
          setErrorMessage(res.error);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingResumes(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, searchParams]);

  // Load ATS History for the current selected resume
  const loadHistory = useCallback(
    async (resumeId?: string) => {
      if (!isAuthenticated) return;
      setIsLoadingHistory(true);
      try {
        const res = await fetchAtsHistory(resumeId);
        if (res.success && res.data) {
          setHistory(res.data);
        }
      } catch (e) {
        console.error("Failed to load ATS history:", e);
      } finally {
        setIsLoadingHistory(false);
      }
    },
    [isAuthenticated],
  );

  useEffect(() => {
    if (selectedResume?.id) {
      loadHistory(selectedResume.id);
    } else {
      setHistory([]);
    }
  }, [selectedResume?.id, loadHistory]);

  const onSelectHistoryEvaluation = (item: AtsEvaluationRecord) => {
    setAtsResult({
      id: item.id,
      score: item.score,
      rank: item.rank,
      summary: item.summary,
      matchedKeywords: item.matchedKeywords || [],
      missingKeywords: item.missingKeywords || [],
      matchedSkills: item.matchedSkills || [],
      missingSkills: item.missingSkills || [],
      strengths: item.strengths || [],
      improvements: item.improvements || [],
      recommendations: item.recommendations || [],
      resumeId: item.resumeId,
      resumeName: selectedResume?.name || item.resume?.name || "Selected Resume",
      position: item.jobTitle || selectedResume?.position || "Target Role",
      analyzedAt: item.createdAt,
    });
    setJobDescription(item.jobDescription);
    setLastAnalyzedResumeId(item.resumeId);
    setLastAnalyzedJobDesc(item.jobDescription);
  };

  const onDeleteHistoryEvaluation = async (id: string) => {
    const res = await deleteAtsEvaluation(id);
    if (res.success) {
      setHistory((prev) => prev.filter((item) => item.id !== id));
      if (atsResult?.id === id) {
        setAtsResult(null);
      }
    }
  };

  // 2. Handle ATS Score Check action
  const onClickCheckScore = async () => {
    setErrorMessage(null);
    setTailoredResult(null);

    if (!selectedResume) {
      setErrorMessage("Please select one of your saved resumes to evaluate.");
      return;
    }

    if (!jobDescription.trim() || jobDescription.trim().length < 20) {
      setErrorMessage(
        "Please enter a complete job description (minimum 20 characters) for an accurate ATS evaluation.",
      );
      return;
    }

    setIsAnalyzing(true);

    try {
      const res = await checkAtsScore(selectedResume.id, jobDescription.trim());

      if (res.success && res.data) {
        setAtsResult(res.data);
        setLastAnalyzedResumeId(selectedResume.id);
        setLastAnalyzedJobDesc(jobDescription.trim());
        // Automatically refresh history to display the newly saved check
        loadHistory(selectedResume.id);
      } else {
        setErrorMessage(
          res.error || "Unable to complete ATS analysis. Please retry.",
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to connect to ATS service";
      setErrorMessage(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 3. Handle Tailor Resume Action - route to dedicated /tailor screen
  const onStartTailoring = () => {
    if (!selectedResume) {
      setErrorMessage("Please select a resume to tailor.");
      return;
    }

    if (!jobDescription.trim() || jobDescription.trim().length < 20) {
      setErrorMessage("A valid job description is required for tailoring.");
      return;
    }

    if (atsResult?.id) {
      router.push(
        `/tailor?evaluationId=${encodeURIComponent(atsResult.id)}&autoTailor=true`,
      );
    } else {
      router.push(
        `/tailor?resumeId=${encodeURIComponent(selectedResume.id)}&autoTailor=true`,
      );
    }
  };

  // 4. Handle Skill Recalculation
  const onRecalculateWithSkills = async (
    confirmedSkills: string[],
    rejectedSkills: string[],
  ) => {
    if (!selectedResume || !jobDescription.trim()) return;

    setIsRecalculating(true);
    setErrorMessage(null);

    try {
      const res = await tailorResume(
        selectedResume.id,
        jobDescription.trim(),
        confirmedSkills,
        rejectedSkills,
        tailoredResult?.tailoredResumeId,
      );

      if (res.success && res.data) {
        setTailoredResult(res.data);
      } else {
        setErrorMessage(
          res.error || "Unable to update tailored resume with approved skills.",
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to recalculate tailored score";
      setErrorMessage(msg);
    } finally {
      setIsRecalculating(false);
    }
  };

  // 5. Discard Tailoring & Return to ATS Result
  const onDiscardTailoring = () => {
    setTailoredResult(null);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Determine if current inputs match the checked analysis
  const isAnalyzedAndUnchanged =
    Boolean(atsResult) &&
    lastAnalyzedResumeId === selectedResume?.id &&
    lastAnalyzedJobDesc === jobDescription.trim();

  const canCheck =
    Boolean(selectedResume) && jobDescription.trim().length >= 20;

  const user = isAuthenticated ? (session?.user ?? null) : null;

  const renderResultPanel = () => {
    if (isAnalyzing) return <AtsLoadingState />;
    if (atsResult) {
      return (
        <AtsScoreResult
          result={atsResult}
          onTailorResume={onStartTailoring}
          isTailoring={isTailoring}
        />
      );
    }
    return <AtsEmptyState />;
  };

  const renderMain = () => {
    if (!isLoadingAuth && !isAuthenticated) {
      return <AtsSignInPrompt />;
    }
    if (isTailoring) {
      /* Resume Tailoring In Progress */
      return (
        <div className="mx-auto max-w-2xl py-8">
          <TailorProgressState />
        </div>
      );
    }
    if (tailoredResult) {
      /* Tailored Resume Comparison Studio */
      return (
        <ResumeTailorView
          tailoredResult={tailoredResult}
          jobDescription={jobDescription}
          onDiscard={onDiscardTailoring}
          onRecalculateWithSkills={onRecalculateWithSkills}
          isRecalculating={isRecalculating}
        />
      );
    }
    return (
      <div className="space-y-6">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.2rem,4.6vw,3.2rem)] leading-[1.08] font-bold tracking-[-0.03em] text-mh-ink">
            ATS score checker
          </h1>
          <p className="mt-2 text-mh-muted">
            Pick a resume, paste a job description, and see how it scores. Your
            resume is never changed.
          </p>
        </div>

        {errorMessage && (
          <NoticeBanner
            variant="error"
            title="Notice"
            message={errorMessage}
            onClickDismiss={() => setErrorMessage(null)}
          />
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="space-y-6">
            <AtsInputCard
              resumeList={resumes}
              selectedResumeId={selectedResume?.id || null}
              isLoadingResumes={isLoadingResumes}
              jobDescription={jobDescription}
              isAnalyzing={isAnalyzing}
              isAnalyzedAndUnchanged={isAnalyzedAndUnchanged}
              canCheck={canCheck}
              onSelectResume={(resume) => {
                setSelectedResume(resume);
                setErrorMessage(null);
              }}
              onChangeJobDescription={(val) => {
                setJobDescription(val);
                setErrorMessage(null);
              }}
              onClickCheckScore={onClickCheckScore}
            />

            <EvaluationHistory
              history={history}
              isLoading={isLoadingHistory}
              selectedEvaluationId={atsResult?.id}
              onSelectEvaluation={onSelectHistoryEvaluation}
              onDeleteEvaluation={onDeleteHistoryEvaluation}
            />
          </div>

          <div aria-live="polite">{renderResultPanel()}</div>
        </div>
      </div>
    );
  };

  return (
    <div className="mh-theme flex min-h-screen flex-col selection:bg-mh-accent selection:text-white">
      <div className="no-print">
        <LandingHeader
          isLoading={isLoadingAuth}
          user={user}
          signInCallbackUrl="/ats-score"
        />
      </div>

      <main
        className={`mx-auto w-full flex-1 px-4 transition-all duration-300 sm:px-6 ${
          tailoredResult
            ? "max-w-[1720px] py-4"
            : "max-w-[1200px] pt-10 pb-12"
        }`}
      >
        {renderMain()}
      </main>

      <div className="no-print">
        <LandingFooter />
      </div>
    </div>
  );
}

export default function AtsScorePage() {
  return (
    <Suspense
      fallback={
        <div className="mh-theme flex min-h-screen items-center justify-center">
          <RefreshCw
            className="h-6 w-6 animate-spin text-mh-accent"
            aria-label="Loading"
          />
        </div>
      }
    >
      <AtsScoreContent />
    </Suspense>
  );
}
