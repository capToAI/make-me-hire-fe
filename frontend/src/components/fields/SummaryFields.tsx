"use client";

import { useRef } from "react";
import {
  AlertCircle,
  Bold,
  CheckCircle2,
  Code,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { useSummaryRefine } from "@/hooks/useSummaryRefine";
import { SummaryRefineModal } from "@/components/fields/SummaryRefineModal";
import type { ResumeAction } from "@/lib/resumeReducer";
import type { SummaryData } from "@/lib/types";

interface SummaryFieldsProps {
  sectionId: string;
  data: SummaryData;
  dispatch: (action: ResumeAction) => void;
}

export function SummaryFields({
  sectionId,
  data,
  dispatch,
}: SummaryFieldsProps) {
  // 1. External hooks
  const {
    isRefining,
    isReviewOpen,
    errorMessage,
    reviewData,
    refineSummary,
    applyNewSummary,
    skipRefinement,
    clearError,
  } = useSummaryRefine();

  // 2. Refs
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 3. Derived values
  const text = data.text || "";
  const wordsCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const charsCount = text.length;
  const estimatedReadSecs = Math.max(1, Math.round(wordsCount / 3.2));

  // Summary health indicator
  const getHealth = () => {
    if (wordsCount === 0) {
      return {
        label: "Empty",
        color: "text-mh-muted bg-mh-soft border-mh-line",
        tip: "Write a 3-4 sentence overview highlighting your key background and strengths.",
        icon: AlertCircle,
      };
    }
    if (wordsCount < 25) {
      return {
        label: "Short",
        color: "text-mh-warn-ink bg-mh-warn-tint border-mh-warn-line",
        tip: "Consider adding 1-2 more details or key skills for maximum impact (aim for 35–70 words).",
        icon: AlertCircle,
      };
    }
    if (wordsCount <= 80) {
      return {
        label: "Optimal",
        color: "text-emerald-700 bg-emerald-50 border-emerald-200",
        tip: "Great length! Concise, clear, and easy for recruiters to scan.",
        icon: CheckCircle2,
      };
    }
    return {
      label: "A bit long",
      color: "text-mh-danger bg-mh-danger-tint border-mh-danger-line",
      tip: "Consider trimming down verbose sentences to keep your resume compact.",
      icon: AlertCircle,
    };
  };

  const health = getHealth();
  const HealthIcon = health.icon;

  // 4. Handlers
  const updateText = (newText: string) => {
    dispatch({
      type: "UPDATE_SECTION_DATA",
      sectionId,
      data: { text: newText },
    });
  };

  const onClickRefine = () => {
    refineSummary(text);
  };

  const onApplyRefinedSummary = () => {
    applyNewSummary((newSummary) => {
      updateText(newSummary);
    });
  };

  const onClickClear = () => {
    updateText("");
  };

  // Toggle bold formatting (**text**)
  const handleToggleBold = () => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selectedText = text.substring(start, end);

    let newText = text;
    let newCursorPos = start;

    if (selectedText.length > 0) {
      if (selectedText.startsWith("**") && selectedText.endsWith("**")) {
        const unbolded = selectedText.slice(2, -2);
        newText = text.substring(0, start) + unbolded + text.substring(end);
        newCursorPos = start + unbolded.length;
      } else {
        const bolded = `**${selectedText}**`;
        newText = text.substring(0, start) + bolded + text.substring(end);
        newCursorPos = end + 4;
      }
    } else {
      const placeholder = "**key skill**";
      newText = text.substring(0, start) + placeholder + text.substring(end);
      newCursorPos = start + placeholder.length;
    }

    updateText(newText);

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(
          selectedText ? start : start + 2,
          selectedText ? newCursorPos : start + 11
        );
      }
    }, 5);
  };

  // 5. Render
  return (
    <div className="space-y-3">
      {/* Text Area Container */}
      <div className="space-y-0">
        {/* Toolbar Header above Textarea */}
        <div className="flex items-center justify-between rounded-t-xl border border-b-0 border-mh-line bg-mh-soft px-3 py-1.5 text-xs">
          {/* Left: Bold Button and Refine with AI Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleBold}
              className="inline-flex items-center gap-1 rounded-md border border-mh-line bg-white px-2 py-1 font-semibold text-mh-ink hover:border-mh-field hover:bg-mh-soft transition-all cursor-pointer shadow-2xs"
              title="Wrap selected text in **bold** syntax"
            >
              <Bold className="h-3.5 w-3.5 text-mh-ink" />
              <span>Bold</span>
            </button>

            {/* Refine with AI Button */}
            <button
              type="button"
              onClick={onClickRefine}
              disabled={isRefining}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold transition-all shadow-2xs cursor-pointer ${
                isRefining
                  ? "bg-mh-accent-tint text-mh-accent-ink border border-mh-accent/25 cursor-not-allowed opacity-90"
                  : "border border-mh-accent/40 bg-mh-accent-tint text-mh-accent-ink hover:bg-mh-accent-tint/70 hover:border-mh-accent active:scale-[0.98]"
              }`}
              title="Refine and elevate summary with AI"
            >
              {isRefining ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-mh-accent" />
                  <span>Refining with AI…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-mh-accent" />
                  <span>Refine with AI</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Clear Button */}
          {text && (
            <button
              type="button"
              onClick={onClickClear}
              className="rounded-md p-1 text-mh-muted hover:bg-mh-danger-tint hover:text-mh-danger transition-colors cursor-pointer"
              title="Clear text"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Validation / Error Banner */}
        {errorMessage && (
          <div className="flex items-center justify-between gap-2 border-x border-mh-line bg-mh-danger-tint px-3.5 py-2 text-xs text-mh-danger-ink animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-mh-danger shrink-0" />
              <span className="font-medium">{errorMessage}</span>
            </div>
            <div className="flex items-center gap-2">
              {text.trim() && (
                <button
                  type="button"
                  onClick={onClickRefine}
                  className="font-bold underline text-mh-danger hover:text-mh-danger-ink cursor-pointer"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={clearError}
                className="text-mh-danger hover:text-mh-danger p-0.5 cursor-pointer rounded"
                title="Dismiss message"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Text Area */}
        <textarea
          ref={textareaRef}
          className="w-full rounded-b-xl border border-mh-line bg-white px-3.5 py-3 text-sm leading-relaxed text-mh-ink placeholder:text-mh-muted transition-all focus:border-mh-accent focus:outline-none focus:ring-2 focus:ring-mh-accent/20 shadow-xs min-h-[120px]"
          rows={5}
          value={text}
          onChange={(e) => updateText(e.target.value)}
          placeholder="Write a compelling 3-4 sentence professional summary highlighting your background, core strengths, key achievements, and career goals…"
        />
      </div>

      {/* Metrics & Health Footer */}
      <div className="rounded-xl border border-mh-line/80 bg-mh-soft/60 p-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Health Status Badge */}
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${health.color}`}
            >
              <HealthIcon className="h-3 w-3" />
              <span>{health.label}</span>
            </span>

            <span className="text-mh-muted text-[11px]">
              {wordsCount} words · {charsCount} chars · ~{estimatedReadSecs}s read
            </span>
          </div>

          {/* Quick Syntax Hint */}
          <div className="text-[11px] font-medium text-mh-muted flex items-center gap-1">
            <Code className="h-3 w-3 text-mh-muted" />
            <span>
              Tip: Select text & click <strong className="text-mh-muted font-bold">Bold</strong> or type{" "}
              <code className="rounded bg-mh-line/70 px-1 py-0.5 text-mh-ink">**bold**</code>
            </span>
          </div>
        </div>

        {/* Health Tip Description */}
        <p className="text-[11px] text-mh-muted leading-normal pl-0.5">{health.tip}</p>
      </div>

      {/* Comparison Review Modal */}
      {reviewData && (
        <SummaryRefineModal
          isOpen={isReviewOpen}
          oldSummary={reviewData.oldSummary}
          newSummary={reviewData.newSummary}
          notice={reviewData.notice}
          onUseNewSummary={onApplyRefinedSummary}
          onKeepOriginal={skipRefinement}
        />
      )}
    </div>
  );
}
