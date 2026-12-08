"use client";

import { Suspense, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  ArrowLeft,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { mhCardClass, mhPrimaryButtonClass } from "@/components/ui/themeClasses";
import { useResume } from "@/hooks/useResume";
import { BuilderHeader } from "@/components/BuilderHeader";
import { FormPanel } from "@/components/FormPanel";
import { PreviewPanel } from "@/components/PreviewPanel";
import { PanelResizer } from "@/components/PanelResizer";
import {
  MIN_LEFT_WIDTH,
  MIN_RIGHT_WIDTH,
  clampLeftWidth,
  usePanelLayout,
} from "@/hooks/usePanelLayout";

// Space taken by the resize handle (w-3) and the two lg:gap-1 gaps around it.
const RESIZER_SPACE = 12 + 4 * 2;

/** Thin strip shown (on large screens) in place of a hidden panel. */
function CollapsedRail({
  side,
  label,
  onOpen,
}: {
  side: "left" | "right";
  label: string;
  onOpen: () => void;
}) {
  const Icon = side === "left" ? PanelLeftOpen : PanelRightOpen;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={`Show ${label.toLowerCase()}`}
      aria-label={`Show ${label.toLowerCase()}`}
      className="no-print hidden w-11 shrink-0 cursor-pointer flex-col items-center gap-3 rounded-[20px] border border-mh-line-soft bg-mh-surface py-4 text-mh-muted shadow-mh-card transition-colors duration-200 hover:bg-mh-soft hover:text-mh-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint lg:flex"
    >
      <Icon className="h-[18px] w-[18px] text-mh-accent" aria-hidden="true" />
      <span
        className="text-xs font-bold uppercase tracking-wider"
        style={{ writingMode: "vertical-rl" }}
      >
        {label}
      </span>
    </button>
  );
}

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

  const panels = usePanelLayout();
  const [rowEl, setRowEl] = useState<HTMLDivElement | null>(null);
  const [rowWidth, setRowWidth] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Track the panel row width so the editor width stays inside the allowed range
  // (also when the window is resized).
  useEffect(() => {
    if (!rowEl) return;
    const ro = new ResizeObserver(([entry]) => {
      setRowWidth(entry.contentRect.width);
    });
    ro.observe(rowEl);
    return () => ro.disconnect();
  }, [rowEl]);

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

  const bothOpen = panels.leftOpen && panels.rightOpen;
  const maxLeftWidth = rowWidth
    ? Math.max(MIN_LEFT_WIDTH, rowWidth - RESIZER_SPACE - MIN_RIGHT_WIDTH)
    : panels.leftWidth;
  const leftWidth = rowWidth
    ? clampLeftWidth(panels.leftWidth, rowWidth - RESIZER_SPACE)
    : panels.leftWidth;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-mh-bg">
      <BuilderHeader
        resumeName={resumeName}
        position={position}
        saveStatus={saveStatus}
        saveNow={saveNow}
        panels={panels}
      />
      <div
        ref={setRowEl}
        className={`flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:gap-4 sm:p-4 lg:flex-row lg:overflow-hidden ${
          bothOpen ? "lg:gap-1" : ""
        }`}
      >
        <FormPanel
          state={state}
          dispatch={dispatch}
          onCollapse={panels.toggleLeft}
          className={
            bothOpen
              ? `lg:w-[var(--left-w)] lg:shrink-0 ${dragging ? "" : "lg:transition-[width] lg:duration-300"}`
              : "lg:flex-1"
          }
          // Kept mounted while hidden so the active section is not lost.
          style={
            {
              "--left-w": `${leftWidth}px`,
              ...(panels.leftOpen ? {} : { display: "none" }),
            } as CSSProperties
          }
        />

        {!panels.leftOpen && (
          <CollapsedRail side="left" label="Editor" onOpen={panels.toggleLeft} />
        )}

        {bothOpen && (
          <PanelResizer
            className="no-print max-lg:hidden"
            value={leftWidth}
            min={MIN_LEFT_WIDTH}
            max={maxLeftWidth}
            onChange={panels.setLeftWidth}
            onReset={panels.resetWidth}
            onDraggingChange={setDragging}
          />
        )}

        {/*
          When hidden, the preview is made invisible and taken out of the layout,
          but NOT display:none — it must keep measuring block heights so the
          pages are right when it is shown again or printed.
        */}
        <div
          inert={!panels.rightOpen}
          aria-hidden={!panels.rightOpen || undefined}
          className={`flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-mh-line-soft shadow-mh-card max-lg:min-h-[640px] max-lg:shrink-0 print:overflow-visible print:rounded-none print:border-0 print:shadow-none ${
            panels.rightOpen
              ? ""
              : "invisible fixed left-0 top-0 -z-10 h-screen w-[900px] print:visible print:static print:z-auto print:h-auto print:w-auto"
          } ${dragging ? "pointer-events-none" : ""}`}
        >
          <PreviewPanel
            state={state}
            className="h-full"
            toolbarEnd={
              <button
                type="button"
                onClick={panels.toggleRight}
                title="Hide preview"
                aria-label="Hide preview"
                className="-mr-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-mh-muted transition-colors hover:bg-mh-soft hover:text-mh-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint"
              >
                <PanelRightClose className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            }
          />
        </div>

        {!panels.rightOpen && (
          <CollapsedRail side="right" label="Preview" onOpen={panels.toggleRight} />
        )}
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
