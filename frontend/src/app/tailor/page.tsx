"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { RefreshCw } from "lucide-react";
import {
  fetchAtsEvaluation,
  fetchResumeById,
  fetchUserResumes,
  tailorResume,
} from "@/lib/api";
import type {
  ResumeListItem,
  ResumeState,
  TailoredResumeResponse,
} from "@/lib/types";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { NoticeBanner } from "@/components/landing/NoticeBanner";
import { AtsSignInPrompt } from "@/components/ats-score/AtsSignInPrompt";
import { isBaseResume } from "@/components/ats-score/resumeMeta";
import { BaseResumePreviewCard } from "@/components/ats-score/tailor/BaseResumePreviewCard";
import { TailorInputCard } from "@/components/ats-score/tailor/TailorInputCard";
import { TailorProgressState } from "@/components/ats-score/tailor/TailorProgressState";
import { ResumeTailorView } from "@/components/ats-score/tailor/ResumeTailorView";

function TailorPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();

  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [selectedResume, setSelectedResume] = useState<ResumeListItem | null>(
    null,
  );
  const [baseResumeData, setBaseResumeData] = useState<ResumeState | null>(
    null,
  );
  const [currentEvaluationId, setCurrentEvaluationId] = useState<string | null>(
    null,
  );
  const [jobDescription, setJobDescription] = useState("");
  const [isLoadingResumes, setIsLoadingResumes] = useState(false);
  const [isLoadingBaseResume, setIsLoadingBaseResume] = useState(false);
  const [isTailoring, setIsTailoring] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tailoredResult, setTailoredResult] =
    useState<TailoredResumeResponse | null>(null);

  const autoTailoredRef = useRef(false);

  const isAuthenticated = status === "authenticated";
  const isLoadingAuth = status === "loading";

  // 1. Fetch user resumes & handle auto-tailor handover via evaluationId or resumeId
  useEffect(() => {
    if (!isAuthenticated) return;

    let isMounted = true;
    setIsLoadingResumes(true);

    fetchUserResumes()
      .then(async (res) => {
        if (!isMounted) return;
        if (res.success && res.data) {
          // Only base resumes can be tailored. Tailored copies are hidden.
          const allResumeList = res.data;
          const baseResumeList = allResumeList.filter(isBaseResume);
          setResumes(baseResumeList);

          const paramEvaluationId = searchParams.get("evaluationId");
          const paramResumeId = searchParams.get("resumeId");
          const shouldAutoTailor = searchParams.get("autoTailor") === "true";

          let targetResumeId = paramResumeId;
          let targetJobDesc = "";
          let activeEvaluationId: string | null = null;

          // If evaluationId is present, fetch job description & associated resume directly from DB
          if (paramEvaluationId) {
            try {
              const evalRes = await fetchAtsEvaluation(paramEvaluationId);
              if (evalRes.success && evalRes.data) {
                targetJobDesc = evalRes.data.jobDescription || "";
                targetResumeId = evalRes.data.resumeId || targetResumeId;
                activeEvaluationId = evalRes.data.id;
                setCurrentEvaluationId(activeEvaluationId);
                setJobDescription(targetJobDesc);
              }
            } catch (err) {
              console.error("Failed to load ATS evaluation details:", err);
            }
          }

          // Resolve the target in the FULL list first. Old evaluations can point
          // at a tailored copy, so map it back to its base resume.
          let activeResume: ResumeListItem | null = null;
          if (targetResumeId) {
            const target = allResumeList.find((r) => r.id === targetResumeId);
            if (target && isBaseResume(target)) {
              activeResume = target;
            } else if (target?.parentResumeId) {
              activeResume =
                baseResumeList.find((r) => r.id === target.parentResumeId) ||
                null;
            }
          }
          const isTargetResolved = Boolean(activeResume);
          if (!activeResume && baseResumeList.length > 0) {
            activeResume = baseResumeList[0];
          }

          setSelectedResume(activeResume);

          // Trigger Auto-Tailor if requested from Check ATS page with valid job
          // description. Never auto-start on a resume the user did not pick.
          if (
            shouldAutoTailor &&
            isTargetResolved &&
            activeResume &&
            targetJobDesc &&
            targetJobDesc.trim().length >= 20 &&
            !autoTailoredRef.current
          ) {
            autoTailoredRef.current = true;
            startTailoring(
              activeResume.id,
              targetJobDesc.trim(),
              activeEvaluationId || undefined,
            );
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

  // 2. Fetch Base Resume Data for preview when selected resume changes
  useEffect(() => {
    if (!selectedResume || tailoredResult) return;

    let isMounted = true;
    setIsLoadingBaseResume(true);

    fetchResumeById(selectedResume.id)
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data?.data) {
          setBaseResumeData(res.data.data);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoadingBaseResume(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedResume, tailoredResult]);

  // 3. Start Tailoring process
  const startTailoring = async (
    resumeId: string,
    jobDesc: string,
    evaluationId?: string,
  ) => {
    setIsTailoring(true);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      const activeEvalId =
        evaluationId || currentEvaluationId || undefined;
      const res = await tailorResume(
        resumeId,
        jobDesc,
        [],
        [],
        undefined,
        activeEvalId,
      );

      if (res.success && res.data) {
        setTailoredResult(res.data);
        if (res.data.atsEvaluationId) {
          setCurrentEvaluationId(res.data.atsEvaluationId);
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setErrorMessage(
          res.error || "Unable to complete resume tailoring. Please retry.",
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to connect to tailoring service";
      setErrorMessage(msg);
    } finally {
      setIsTailoring(false);
    }
  };

  const handleManualTailor = () => {
    if (!selectedResume) {
      setErrorMessage("Please select one of your saved resumes to tailor.");
      return;
    }
    if (!jobDescription.trim() || jobDescription.trim().length < 20) {
      setErrorMessage(
        "Please enter a complete job description (minimum 20 characters) for accurate resume tailoring.",
      );
      return;
    }
    startTailoring(
      selectedResume.id,
      jobDescription.trim(),
      currentEvaluationId || undefined,
    );
  };

  // 4. Handle Skill Recalculation
  const handleRecalculateWithSkills = async (
    confirmedSkills: string[],
    rejectedSkills: string[],
  ) => {
    if (!selectedResume || !jobDescription.trim()) return;

    setIsRecalculating(true);
    setErrorMessage(null);

    try {
      const activeEvalId =
        tailoredResult?.atsEvaluationId ||
        currentEvaluationId ||
        undefined;
      const res = await tailorResume(
        selectedResume.id,
        jobDescription.trim(),
        confirmedSkills,
        rejectedSkills,
        tailoredResult?.tailoredResumeId,
        activeEvalId,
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

  // 5. Reset Tailoring View to Input
  const handleDiscardTailoring = () => {
    setTailoredResult(null);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const canTailor =
    Boolean(selectedResume) && jobDescription.trim().length >= 20;

  const user = isAuthenticated ? (session?.user ?? null) : null;

  const renderMain = () => {
    if (!isLoadingAuth && !isAuthenticated) {
      return (
        <AtsSignInPrompt
          title="Tailor your resume for a job"
          description="Sign in with your Google account to select your saved resumes and tailor your qualifications precisely around any target job description."
          callbackUrl="/tailor"
        />
      );
    }
    if (isTailoring) {
      /* Tailoring in progress */
      return (
        <div className="mx-auto max-w-2xl py-8">
          <TailorProgressState />
        </div>
      );
    }
    if (tailoredResult) {
      /* Interactive Tailored Studio */
      return (
        <ResumeTailorView
          tailoredResult={tailoredResult}
          jobDescription={jobDescription}
          onDiscard={handleDiscardTailoring}
          onRecalculateWithSkills={handleRecalculateWithSkills}
          isRecalculating={isRecalculating}
        />
      );
    }
    /* Pre-Tailoring View: Input & Base Resume Preview */
    return (
      <div className="space-y-6">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.2rem,4.6vw,3.2rem)] leading-[1.08] font-bold tracking-[-0.03em] text-mh-ink">
            Tailor your resume
          </h1>
          <p className="mt-2 text-mh-muted">
            Paste a job description to see your ATS match score and the keywords
            you are missing, then tailor your resume around them.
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
          <TailorInputCard
            resumeList={resumes}
            selectedResumeId={selectedResume?.id || null}
            isLoadingResumes={isLoadingResumes}
            jobDescription={jobDescription}
            isTailoring={isTailoring}
            canTailor={canTailor}
            onSelectResume={(resume) => {
              setSelectedResume(resume);
              setErrorMessage(null);
            }}
            onChangeJobDescription={(val) => {
              setJobDescription(val);
              setErrorMessage(null);
            }}
            onClickTailor={handleManualTailor}
          />

          <BaseResumePreviewCard
            selectedResume={selectedResume}
            baseResumeData={baseResumeData}
            isLoading={isLoadingBaseResume}
          />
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
          signInCallbackUrl="/tailor"
        />
      </div>

      <main
        className={`mx-auto w-full flex-1 px-4 transition-all duration-300 sm:px-6 ${
          tailoredResult
            ? "max-w-[1720px] py-4 sm:py-6"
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

export default function TailorPage() {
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
      <TailorPageContent />
    </Suspense>
  );
}
