"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, ChevronDown, FileText } from "lucide-react";
import type { ResumeListItem } from "@/lib/types";
import { formatTimeAgo, isTailoredResume } from "./resumeMeta";

interface ResumeDropdownProps {
  resumeList: ResumeListItem[];
  selectedResumeId: string | null;
  onSelectResume: (resume: ResumeListItem) => void;
}

function TypeBadge({ resume }: { resume: ResumeListItem }) {
  const isTailored = isTailoredResume(resume);
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[13px] font-bold ${
        isTailored
          ? "bg-mh-accent-tint text-mh-accent-ink"
          : "bg-mh-soft text-mh-muted"
      }`}
    >
      {isTailored ? "Tailored" : "Base"}
    </span>
  );
}

function ResumeMeta({ resume }: { resume: ResumeListItem }) {
  return (
    <p className="mt-0.5 text-sm text-mh-muted">
      <span className="wrap-anywhere">
        {resume.position || "No target role"}
      </span>
      <span aria-hidden="true"> · </span>
      <span>Updated {formatTimeAgo(resume.updatedAt)}</span>
    </p>
  );
}

export function ResumeDropdown({
  resumeList,
  selectedResumeId,
  onSelectResume,
}: ResumeDropdownProps) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedIndex = resumeList.findIndex((r) => r.id === selectedResumeId);
  const selectedResume = selectedIndex >= 0 ? resumeList[selectedIndex] : null;
  const optionId = (index: number) => `${listId}-option-${index}`;

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;
    const onMouseDownOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDownOutside);
    return () => document.removeEventListener("mousedown", onMouseDownOutside);
  }, [isOpen]);

  // Move focus to the list when it opens, so arrow keys work
  useEffect(() => {
    if (isOpen) listRef.current?.focus();
  }, [isOpen]);

  // Keep the active option visible while using the keyboard
  useEffect(() => {
    if (!isOpen) return;
    document
      .getElementById(optionId(activeIndex))
      ?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, isOpen]);

  const onClickToggle = () => {
    if (!isOpen) setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setIsOpen((prev) => !prev);
  };

  const closeAndFocusTrigger = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const onPickResume = (resume: ResumeListItem) => {
    onSelectResume(resume);
    closeAndFocusTrigger();
  };

  const onKeyDownTrigger = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
        setIsOpen(true);
      }
    }
  };

  const onKeyDownList = (event: KeyboardEvent<HTMLUListElement>) => {
    const lastIndex = resumeList.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, lastIndex));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(lastIndex);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        onPickResume(resumeList[activeIndex]);
        break;
      case "Escape":
        event.preventDefault();
        closeAndFocusTrigger();
        break;
      case "Tab":
        setIsOpen(false);
        break;
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={onClickToggle}
        onKeyDown={onKeyDownTrigger}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        className={`flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-[18px] border bg-white px-4 py-2 text-left transition-[border-color,box-shadow] duration-200 hover:bg-mh-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint ${
          isOpen ? "border-mh-accent ring-3 ring-mh-accent-tint" : "border-mh-field"
        }`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
          <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>

        <span className="min-w-0 flex-1">
          {selectedResume ? (
            <>
              <span className="flex items-center gap-2">
                <span className="truncate text-[15px] font-semibold text-mh-ink">
                  {selectedResume.name || "Untitled Resume"}
                </span>
                <TypeBadge resume={selectedResume} />
              </span>
              <ResumeMeta resume={selectedResume} />
            </>
          ) : (
            <span className="text-[15px] text-mh-muted">Select a resume</span>
          )}
        </span>

        <ChevronDown
          className={`h-5 w-5 shrink-0 text-mh-muted transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Your resumes"
          aria-activedescendant={optionId(activeIndex)}
          onKeyDown={onKeyDownList}
          className="absolute z-30 mt-2 max-h-80 w-full space-y-1 overflow-y-auto rounded-[18px] border border-mh-line-soft bg-white p-2 shadow-mh-lift focus:outline-none"
        >
          {resumeList.map((resume, index) => {
            const isSelected = resume.id === selectedResumeId;
            const isActive = index === activeIndex;
            return (
              <li
                key={resume.id}
                id={optionId(index)}
                role="option"
                aria-selected={isSelected}
                onClick={() => onPickResume(resume)}
                onMouseMove={() => setActiveIndex(index)}
                className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl px-3 py-2.5 ${
                  isActive ? "bg-mh-soft" : ""
                } ${isSelected ? "ring-2 ring-mh-ink ring-inset" : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[15px] font-semibold wrap-anywhere text-mh-ink">
                      {resume.name || "Untitled Resume"}
                    </span>
                    <TypeBadge resume={resume} />
                  </div>
                  <ResumeMeta resume={resume} />
                </div>
                {isSelected && (
                  <Check
                    className="mt-0.5 h-5 w-5 shrink-0 text-mh-ink"
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
