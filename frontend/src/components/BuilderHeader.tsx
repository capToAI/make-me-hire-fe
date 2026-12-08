"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { UserMenu } from "@/components/auth/UserMenu";
import {
  mhIconButtonClass,
  mhSecondaryButtonClass,
} from "@/components/ui/themeClasses";

interface BuilderHeaderProps {
  resumeName?: string;
  position?: string;
  saveStatus?: "idle" | "saving" | "saved" | "error";
  saveNow?: () => void;
  /** When given, shows buttons to hide/show the editor and preview panels. */
  panels?: {
    leftOpen: boolean;
    rightOpen: boolean;
    toggleLeft: () => void;
    toggleRight: () => void;
  };
}

const saveStatusMessage: Record<
  NonNullable<BuilderHeaderProps["saveStatus"]>,
  string
> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved to cloud",
  error: "Not saved. Retry",
};

const secondaryHeaderButton = mhSecondaryButtonClass;

export function BuilderHeader({
  resumeName,
  position,
  saveStatus = "idle",
  saveNow,
  panels,
}: BuilderHeaderProps) {
  const { data: session } = useSession();

  return (
    <header className="mh-builder no-print relative z-40 mx-3 mt-3 shrink-0 select-none sm:mx-4 sm:mt-4">
      <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 rounded-[28px] bg-white py-2 pl-4 pr-3 shadow-mh-card sm:rounded-full sm:pl-5">
        {/* Left Group: Logo, Back Link, Resume Title, Role Badge, Save Status */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5"
            title="Return to Dashboard"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mh-accent text-white">
              <FileText className="h-[22px] w-[22px]" aria-hidden="true" />
            </span>
            <span className="hidden font-display text-[21px] font-bold tracking-tight text-mh-ink min-[420px]:inline">
              MakeMeHire
            </span>
          </Link>

          <Link
            href="/"
            className="hidden min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-mh-muted transition-colors duration-200 hover:bg-mh-soft hover:text-mh-ink sm:inline-flex"
            title="Return to Dashboard"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Dashboard</span>
          </Link>

          <div className="hidden h-6 w-px shrink-0 bg-mh-line sm:block" />

          <div className="flex min-w-0 items-center gap-2.5">
            <h1
              className="max-w-[140px] truncate font-display text-base font-semibold tracking-tight text-mh-ink sm:max-w-[200px] md:max-w-[260px] lg:max-w-[320px] lg:text-[17px]"
              title={resumeName || "Untitled Resume"}
            >
              {resumeName || "Untitled Resume"}
            </h1>

            {position && position !== "General" && (
              <span
                className="hidden max-w-[160px] truncate rounded-full bg-mh-accent-tint px-2.5 py-1 text-xs font-bold text-mh-accent-ink md:inline-flex lg:max-w-[240px]"
                title={position}
              >
                {position}
              </span>
            )}

            {/* Save Status Badge */}
            {saveStatus === "saving" && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mh-line-soft bg-mh-soft px-3 py-1.5 text-[13px] font-semibold text-mh-muted">
                <RefreshCw
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Saving…</span>
              </span>
            )}
            {saveStatus === "saved" && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-mh-line-soft bg-mh-soft px-3 py-1.5 text-[13px] font-semibold text-mh-ink">
                <Check
                  className="h-3.5 w-3.5 text-emerald-700"
                  strokeWidth={2.75}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Saved to cloud</span>
              </span>
            )}
            {saveStatus === "error" && (
              <button
                type="button"
                onClick={saveNow}
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-mh-danger-line bg-mh-danger-tint px-3 py-1.5 text-[13px] font-semibold text-mh-danger-ink transition-colors duration-200 hover:brightness-95"
                title="Click to retry saving"
              >
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry Save</span>
              </button>
            )}
            <span role="status" aria-live="polite" className="sr-only">
              {saveStatusMessage[saveStatus]}
            </span>
          </div>
        </div>

        {/* Right Group: ATS Check, Tailor & User Profile */}
        <div className="flex shrink-0 items-center gap-2">
          {panels && (
            <div
              role="group"
              aria-label="Panels"
              className="flex items-center rounded-full border border-mh-line-soft"
            >
              <button
                type="button"
                onClick={panels.toggleLeft}
                aria-pressed={panels.leftOpen}
                className={mhIconButtonClass}
                title={panels.leftOpen ? "Hide editor" : "Show editor"}
                aria-label="Editor panel"
              >
                {panels.leftOpen ? (
                  <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="h-[18px] w-[18px] text-mh-accent" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={panels.toggleRight}
                aria-pressed={panels.rightOpen}
                className={mhIconButtonClass}
                title={panels.rightOpen ? "Hide preview" : "Show preview"}
                aria-label="Preview panel"
              >
                {panels.rightOpen ? (
                  <PanelRightClose className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <PanelRightOpen className="h-[18px] w-[18px] text-mh-accent" aria-hidden="true" />
                )}
              </button>
            </div>
          )}
          <Link
            href="/ats-score"
            className={secondaryHeaderButton}
            title="Check ATS score"
          >
            <Target
              className="h-4 w-4 text-mh-accent"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">ATS Check</span>
            <span className="sr-only sm:hidden">ATS Check</span>
          </Link>
          <Link
            href="/tailor"
            className={secondaryHeaderButton}
            title="Tailor resume for job"
          >
            <Sparkles
              className="h-4 w-4 text-mh-accent"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Tailor to job</span>
            <span className="sr-only sm:hidden">Tailor to job</span>
          </Link>
          {session?.user && <UserMenu user={session.user} />}
        </div>
      </div>
    </header>
  );
}
