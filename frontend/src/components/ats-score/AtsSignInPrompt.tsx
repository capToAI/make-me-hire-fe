"use client";

import { ArrowRight, FileCheck2 } from "lucide-react";
import { signIn } from "next-auth/react";
import {
  mhCardClass,
  mhPrimaryButtonClass,
} from "@/components/ui/themeClasses";

interface AtsSignInPromptProps {
  title?: string;
  description?: string;
  callbackUrl?: string;
}

export function AtsSignInPrompt({
  title = "Check your ATS score",
  description = "Sign in with your Google account to pick a resume, paste a job description, and see how it scores and which keywords it is missing.",
  callbackUrl = "/ats-score",
}: AtsSignInPromptProps) {
  const onClickSignIn = () => signIn("google", { callbackUrl });

  return (
    <div
      className={`${mhCardClass} mx-auto max-w-xl p-8 text-center sm:p-12`}
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
        <FileCheck2 className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="font-display text-3xl font-bold tracking-[-0.02em] text-mh-ink">
        {title}
      </h1>
      <p className="mt-2 leading-relaxed text-mh-muted">{description}</p>
      <div className="mt-6">
        <button
          type="button"
          onClick={onClickSignIn}
          className={mhPrimaryButtonClass}
        >
          <span>Sign In with Google</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
