"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { ArrowRight, CheckCircle2, Lock, RefreshCw } from "lucide-react";

import { GoogleLogo } from "@/components/ui/GoogleLogo";
import { mhCardClass } from "@/components/ui/themeClasses";

const VALUE_POINTS = [
  "AI resume extraction & auto-filling",
  "ATS-friendly layouts & live preview",
  "Instant high-res Letter & A4 PDF export",
];

export function GoogleAuthCard() {
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    try {
      setIsLoading(true);
      await signIn("google", { callbackUrl: "/" });
    } catch {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <div className={`${mhCardClass} p-6 sm:p-8`}>
        {/* Top badges */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex min-h-7 items-center rounded-full bg-mh-accent-tint px-3 text-[13px] font-bold text-mh-accent-ink">
            Instant access
          </span>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-mh-muted">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Encrypted &amp; safe</span>
          </span>
        </div>

        {/* Heading */}
        <h2 className="font-display text-2xl font-bold tracking-tight text-mh-ink sm:text-[28px]">
          Sign in to start building
        </h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-mh-muted">
          One click to create new resumes or import existing PDFs with AI.
        </p>

        {/* Google button */}
        <button
          type="button"
          id="continue-with-google-btn"
          disabled={isLoading}
          onClick={handleGoogleSignIn}
          className="group mt-6 flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-full border border-mh-field bg-white px-5 text-base font-bold text-mh-ink transition-colors hover:bg-mh-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? (
            <>
              <RefreshCw
                className="h-4 w-4 animate-spin text-mh-accent"
                aria-hidden="true"
              />
              <span>Connecting to Google…</span>
            </>
          ) : (
            <>
              <GoogleLogo />
              <span>Continue with Google</span>
              <ArrowRight
                className="h-4 w-4 text-mh-muted transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        {/* Value points */}
        <ul className="mt-6 space-y-2.5 rounded-2xl bg-mh-soft p-4">
          {VALUE_POINTS.map((point) => (
            <li
              key={point}
              className="flex items-center gap-2.5 text-sm font-medium text-mh-ink"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-mh-accent"
                aria-hidden="true"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-center text-[13px] text-mh-muted">
          Free to use • No credit card required • Secure OAuth 2.0
        </p>
      </div>
    </div>
  );
}
