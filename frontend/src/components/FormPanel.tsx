"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  PanelLeftClose,
  Plus,
} from "lucide-react";

import { SectionCard } from "@/components/SectionCard";
import { useDragReorder } from "@/hooks/useDragReorder";
import { sectionHasContent } from "@/lib/emptyChecks";
import type { ResumeAction } from "@/lib/resumeReducer";
import type { ResumeState } from "@/lib/types";

interface FormPanelProps {
  state: ResumeState;
  dispatch: (action: ResumeAction) => void;
  /** Extra classes for the outer section (the page controls the width). */
  className?: string;
  style?: CSSProperties;
  /** When given, shows a button that hides the editor panel. */
  onCollapse?: () => void;
}

export function FormPanel({
  state,
  dispatch,
  className = "",
  style,
  onCollapse,
}: FormPanelProps) {
  // 1. Refs
  const prevOrderLengthRef = useRef(state.sectionOrder.length);

  // 2. State
  const [activeSectionId, setActiveSectionId] = useState<string | null>(
    state.sectionOrder[0] || null,
  );

  // 3. Custom Hooks
  const { getHandleProps, getCardProps, overIndex } = useDragReorder(
    (fromIndex, toIndex) =>
      dispatch({ type: "REORDER_SECTIONS", fromIndex, toIndex }),
  );

  // 4. Derived Values
  const totalSections = state.sectionOrder.length;
  const activeIndex = activeSectionId
    ? Math.max(0, state.sectionOrder.indexOf(activeSectionId))
    : 0;
  const activeSection = activeSectionId
    ? state.sections[activeSectionId]
    : null;
  const nextSection =
    activeIndex < totalSections - 1
      ? state.sections[state.sectionOrder[activeIndex + 1]]
      : null;

  // 5. Effects
  useEffect(() => {
    // If a new section was added, automatically select it
    if (state.sectionOrder.length > prevOrderLengthRef.current) {
      const newSectionId = state.sectionOrder[state.sectionOrder.length - 1];
      if (newSectionId) {
        setActiveSectionId(newSectionId);
      }
    }
    prevOrderLengthRef.current = state.sectionOrder.length;

    // Fallback if current active section was removed
    if (activeSectionId && !state.sections[activeSectionId]) {
      setActiveSectionId(state.sectionOrder[0] || null);
    } else if (!activeSectionId && state.sectionOrder.length > 0) {
      setActiveSectionId(state.sectionOrder[0]);
    }
  }, [state.sectionOrder, state.sections, activeSectionId]);

  // 6. Event Handlers
  const onClickMoveUp = (index: number) => {
    if (index > 0) {
      dispatch({
        type: "REORDER_SECTIONS",
        fromIndex: index,
        toIndex: index - 1,
      });
    }
  };

  const onClickMoveDown = (index: number) => {
    if (index < state.sectionOrder.length - 1) {
      dispatch({
        type: "REORDER_SECTIONS",
        fromIndex: index,
        toIndex: index + 1,
      });
    }
  };

  const onClickBack = () => {
    if (activeIndex > 0) {
      setActiveSectionId(state.sectionOrder[activeIndex - 1]);
    }
  };

  const onClickNext = () => {
    if (activeIndex < state.sectionOrder.length - 1) {
      setActiveSectionId(state.sectionOrder[activeIndex + 1]);
    } else {
      window.print();
    }
  };

  const onClickAddCustomSection = () => {
    dispatch({ type: "ADD_CUSTOM_SECTION" });
  };

  // 7. Render
  return (
    <section
      aria-label="Resume editor"
      className={`mh-builder no-print flex min-w-0 w-full flex-col max-lg:shrink-0 overflow-hidden rounded-[20px] border border-mh-line-soft bg-mh-surface shadow-mh-card lg:h-full ${className}`}
      style={style}
    >
      {/* Section Tabs Grid */}
      <nav
        aria-label="Resume sections"
        className="shrink-0 border-b border-mh-line-soft bg-mh-soft/60 px-4 pb-4 pt-3.5"
      >
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-mh-muted">
            Resume sections{" "}
            <span className="font-medium normal-case tracking-normal">
              · drag tabs to reorder
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <span className="whitespace-nowrap text-[13px] font-bold text-mh-ink">
              {activeIndex + 1} of {totalSections}
            </span>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                className="-my-2 -mr-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-mh-muted transition-colors hover:bg-mh-soft hover:text-mh-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint"
                title="Hide editor"
                aria-label="Hide editor"
              >
                <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3">
          {state.sectionOrder.map((sectionId, index) => {
            const section = state.sections[sectionId];
            if (!section) return null;

            const isActive = sectionId === activeSectionId;
            const isDragOver = overIndex === index;
            const isDone =
              !isActive && section.visible && sectionHasContent(section);

            return (
              <div
                key={section.id}
                {...getCardProps(index)}
                onClick={() => setActiveSectionId(section.id)}
                className={`group relative flex min-h-[46px] min-w-0 items-center gap-1 rounded-full border pl-2.5 pr-0.5 text-left transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer select-none ${
                  isDragOver
                    ? "z-10 border-mh-accent bg-mh-accent-tint ring-2 ring-mh-accent/40"
                    : isActive
                      ? "border-mh-accent/40 bg-mh-accent-tint text-mh-ink shadow-[0_1px_3px_rgba(191,55,24,0.18)]"
                      : "border-mh-line bg-white text-mh-ink hover:bg-mh-soft"
                } ${section.visible ? "" : "text-mh-muted"}`}
              >
                {/* Drag handle inside tab */}
                <button
                  type="button"
                  {...getHandleProps(index)}
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0 cursor-grab rounded p-0.5 text-mh-field transition-colors hover:text-mh-ink active:cursor-grabbing"
                  title="Drag tab to reorder section"
                  aria-label={`Drag ${section.title} to reorder`}
                >
                  <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {/* Select section */}
                <button
                  type="button"
                  aria-current={isActive ? "step" : undefined}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-0.5 text-left text-sm font-semibold cursor-pointer"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                      isActive
                        ? "bg-mh-accent text-white"
                        : isDone
                          ? "bg-mh-ink text-white"
                          : "bg-mh-line-soft text-mh-ink"
                    }`}
                  >
                    {isDone ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5"
                          strokeWidth={3}
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          {index + 1}, completed
                        </span>
                      </>
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate ${
                      section.visible
                        ? ""
                        : "line-through decoration-mh-field"
                    }`}
                  >
                    {section.title}
                  </span>
                </button>

                {/* Show / hide in preview */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    dispatch({
                      type: "TOGGLE_SECTION_VISIBILITY",
                      sectionId: section.id,
                    });
                  }}
                  aria-pressed={section.visible}
                  aria-label={`${section.visible ? "Hide" : "Show"} ${section.title} on resume`}
                  title={
                    section.visible
                      ? "Hide section in preview"
                      : "Section is hidden. Click to show"
                  }
                  className="flex size-10 shrink-0 items-center justify-center rounded-full text-mh-muted transition-colors hover:bg-mh-line-soft hover:text-mh-ink cursor-pointer"
                >
                  {section.visible ? (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}

          {/* Add Custom Section Tab Button */}
          <button
            type="button"
            onClick={onClickAddCustomSection}
            className="flex min-h-[46px] min-w-0 items-center justify-center gap-2 rounded-full border-[1.5px] border-dashed border-mh-field bg-white px-4 text-sm font-bold text-mh-accent-ink transition-colors duration-200 hover:bg-mh-soft active:scale-[0.98] cursor-pointer"
            title="Add a new custom section tab"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Custom</span>
          </button>
        </div>
      </nav>

      {/* Active Section Form Area */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {activeSection ? (
          <SectionCard
            key={activeSection.id}
            section={activeSection}
            dispatch={dispatch}
            isFirst={activeIndex === 0}
            isLast={activeIndex === totalSections - 1}
            onMoveUp={() => onClickMoveUp(activeIndex)}
            onMoveDown={() => onClickMoveDown(activeIndex)}
            stepNumber={activeIndex + 1}
            totalSteps={totalSections}
          />
        ) : (
          <div className="flex h-40 items-center justify-center rounded-[18px] border border-dashed border-mh-field text-sm text-mh-muted">
            No active section selected
          </div>
        )}
      </div>

      {/* Bottom Stepper Bar */}
      <div className="shrink-0 border-t border-mh-line-soft bg-white px-5 pb-4 pt-3 sm:px-6">
        <div
          role="progressbar"
          aria-label="Section progress"
          aria-valuemin={1}
          aria-valuemax={totalSections}
          aria-valuenow={activeIndex + 1}
          className="mb-3 flex gap-1"
        >
          {state.sectionOrder.map((sectionId, index) => (
            <div
              key={sectionId}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                index < activeIndex
                  ? "bg-mh-ink"
                  : index === activeIndex
                    ? "bg-mh-accent"
                    : "bg-mh-line-soft"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClickBack}
            disabled={activeIndex === 0}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-mh-field bg-white px-5 text-[15px] font-bold text-mh-ink transition-colors duration-200 hover:bg-mh-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          <span className="hidden min-w-0 truncate text-[13px] text-mh-muted min-[420px]:block">
            {nextSection ? `Next: ${nextSection.title}` : "Last section"}
          </span>

          <button
            type="button"
            onClick={onClickNext}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-mh-accent px-5 text-[15px] font-bold text-white shadow-[0_2px_6px_rgba(191,55,24,0.25)] transition-colors duration-200 hover:bg-mh-accent-hover active:scale-[0.97] cursor-pointer"
          >
            <span>{nextSection ? "Next" : "Print / Export"}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
