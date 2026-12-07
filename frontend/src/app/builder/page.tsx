"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { mhCardClass, mhPrimaryButtonClass } from "@/components/ui/themeClasses";
import { useResume } from "@/hooks/useResume";
import { BuilderHeader } from "@/components/BuilderHeader";
import { FormPanel } from "@/components/FormPanel";
import { PreviewPanel } from "@/components/PreviewPanel";

function BuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resumeId = searchParams.get("id");

  const { status } = useSession();
  const {
    state,
    dispatch,
    hydrated,
    resumeName,
    setResumeName,
    position,
    setPosition,
    saveStatus,
    lastSavedAt,
    loadError,
    saveNow,
  } = useResume(resumeId);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/?error=SignInRequired");
    }
  }, [status, router]);

  if (loadError) {
    return (
      <div className="mh-theme flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <div className={`${mhCardClass} flex w-full max-w-md flex-col items-center p-8`}>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mh-danger-tint text-mh-danger">
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-mh-ink">
            Unable to Open Resume
          </h2>
          <p className="mt-2 max-w-md text-[15px] text-mh-muted">{loadError}</p>
          <div className="mt-6">
            <Link href="/" className={mhPrimaryButtonClass}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!hydrated || status === "loading" || status === "unauthenticated") {
    return (
      <div className="mh-theme flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-3" role="status">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-mh-accent border-t-transparent" />
          <span className="text-[15px] font-semibold text-mh-muted">
            {status === "unauthenticated"
              ? "Sign in required. Redirecting…"
              : "Loading your resume workspace…"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-mh-bg">
      <BuilderHeader
        resumeName={resumeName}
        position={position}
        saveStatus={saveStatus}
        saveNow={saveNow}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:gap-4 sm:p-4 lg:flex-row lg:overflow-hidden">
        <FormPanel
          state={state}
          dispatch={dispatch}
        />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-mh-line-soft shadow-mh-card max-lg:min-h-[640px] max-lg:shrink-0 print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
          <PreviewPanel state={state} className="h-full" />
        </div>
      </div>
    </div>
  );
}

export default function BuilderPage() {
  return (
    <Suspense
      fallback={
        <div className="mh-theme flex min-h-screen items-center justify-center">
          <div className="flex items-center gap-3" role="status">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-mh-accent border-t-transparent" />
            <span className="text-[15px] font-semibold text-mh-muted">Loading editor…</span>
          </div>
        </div>
      }
    >
      <BuilderContent />
    </Suspense>
  );
}
