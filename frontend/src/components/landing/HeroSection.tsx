"use client";

import { signIn } from "next-auth/react";
import { FilePlus2, UploadCloud } from "lucide-react";

import { GoogleAuthCard } from "@/components/auth/GoogleAuthCard";

const START_OPTIONS = [
  {
    id: "import",
    Icon: UploadCloud,
    title: "Import your PDF",
    text: "AI reads your experience, skills and contact info and fills in the editor for you.",
  },
  {
    id: "blank",
    Icon: FilePlus2,
    title: "Start from a blank page",
    text: "Standard ATS sections with a live editor and a real-time preview.",
  },
] as const;

/** Signed-out hero: headline, two ways to start, and the Google sign-in card. */
export function HeroSection() {
  const onClickStart = () => signIn("google", { callbackUrl: "/" });

  return (
    <section className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center gap-x-16 gap-y-12 px-4 py-12 sm:px-6 lg:py-16">
      <div className="min-w-0 flex-[1.25_1_460px]">
        <p className="inline-flex items-center gap-2 text-sm font-bold text-mh-accent">
          <span className="h-2 w-2 rounded-full bg-mh-accent" aria-hidden="true" />
          AI resume builder
        </p>
        <h1 className="mt-3.5 font-display text-[clamp(2.5rem,5.8vw,4.5rem)] font-bold leading-[1.04] tracking-[-0.03em]">
          Build your ATS resume in minutes.
        </h1>
        <p className="mt-5 max-w-[540px] text-lg leading-relaxed text-mh-muted sm:text-[19px]">
          Make a resume that Applicant Tracking Systems can read. Start from a
          clean page, or bring your current PDF and let AI fill in the details.
        </p>

        <div className="mt-9 flex max-w-[660px] flex-wrap gap-4">
          {START_OPTIONS.map(({ id, Icon, title, text }) => (
            <button
              key={id}
              type="button"
              onClick={onClickStart}
              className="flex w-full flex-[1_1_280px] cursor-pointer items-start gap-4 rounded-[20px] border border-mh-line-soft bg-white p-5 text-left shadow-mh-card transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-mh-lift"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-xl font-semibold leading-tight">
                  {title}
                </span>
                <span className="mt-1 block text-[15px] text-mh-muted">
                  {text}
                </span>
              </span>
            </button>
          ))}
        </div>

        <p className="mt-5 text-[15px] text-mh-muted">
          Free to use · ATS scannable · Instant PDF export
        </p>
      </div>

      <div className="min-w-0 max-w-[460px] flex-[1_1_380px]">
        <GoogleAuthCard />
      </div>
    </section>
  );
}
