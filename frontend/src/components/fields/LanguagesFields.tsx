"use client";

import type { LanguagesData, LanguageEntry } from "@/lib/types";
import type { ResumeAction } from "@/lib/resumeReducer";
import { inputClass, labelClass } from "@/lib/ui";
import { useDragReorder } from "@/hooks/useDragReorder";
import { GripVertical, Globe, Award, Trash2, Plus } from "lucide-react";

const PROFICIENCY_OPTIONS = [
  "Native",
  "Fluent",
  "B2",
  "C1",
  "C2",
  "B1",
  "A2",
  "Conversational",
  "Professional Working",
];

export function LanguagesFields({
  sectionId,
  data,
  dispatch,
}: {
  sectionId: string;
  data: LanguagesData;
  dispatch: (action: ResumeAction) => void;
}) {
  const { getHandleProps, getCardProps, overIndex } = useDragReorder(
    (fromIndex, toIndex) =>
      dispatch({ type: "REORDER_ENTRIES", sectionId, fromIndex, toIndex })
  );

  function updateEntry(entryId: string, patch: Partial<LanguageEntry>) {
    const entries = data.entries.map((entry) =>
      entry.id === entryId ? { ...entry, ...patch } : entry
    );
    dispatch({ type: "UPDATE_SECTION_DATA", sectionId, data: { entries } });
  }

  return (
    <div className="space-y-4">
      {data.entries.map((entry, index) => (
        <div
          key={entry.id}
          {...getCardProps(index)}
          className={`rounded-2xl border transition-all ${
            overIndex === index
              ? "border-mh-accent bg-mh-accent-tint/40 ring-2 ring-mh-accent/20 shadow-sm"
              : "border-mh-line bg-mh-soft/50 hover:border-mh-field"
          }`}
        >
          <div className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4 border-b border-mh-line">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                {...getHandleProps(index)}
                className="cursor-grab touch-none rounded-md p-1 text-mh-field hover:bg-mh-line/60 hover:text-mh-muted active:cursor-grabbing transition-colors shrink-0"
                title="Drag to reorder language"
              >
                <GripVertical className="h-4 w-4" />
              </button>
              <span className="truncate text-sm font-bold text-mh-ink">
                {[entry.language, entry.proficiency].filter(Boolean).join(" • ") || "Language Entry"}
              </span>
            </div>

            {data.entries.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: "REMOVE_ENTRY", sectionId, entryId: entry.id })
                }
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-mh-danger hover:bg-mh-danger-tint hover:text-mh-danger transition-colors cursor-pointer shrink-0"
                title="Remove language"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <div className="p-4 sm:p-4.5 bg-white rounded-b-2xl">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>
                  <Globe className="h-3.5 w-3.5 text-mh-muted" />
                  Language
                </label>
                <input
                  className={inputClass}
                  value={entry.language}
                  onChange={(e) => updateEntry(entry.id, { language: e.target.value })}
                  placeholder="English, French, Spanish..."
                />
              </div>

              <div>
                <label className={labelClass}>
                  <Award className="h-3.5 w-3.5 text-mh-muted" />
                  Proficiency
                </label>
                <select
                  className={`${inputClass} cursor-pointer ${
                    !entry.proficiency ? "text-mh-muted" : "text-mh-ink"
                  }`}
                  value={entry.proficiency || ""}
                  onChange={(e) =>
                    updateEntry(entry.id, { proficiency: e.target.value })
                  }
                >
                  <option value="" className="text-mh-muted">
                    Select proficiency
                  </option>
                  {!PROFICIENCY_OPTIONS.includes(entry.proficiency) &&
                    entry.proficiency && (
                      <option value={entry.proficiency} className="text-mh-ink">
                        {entry.proficiency}
                      </option>
                    )}
                  {PROFICIENCY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} className="text-mh-ink">
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => dispatch({ type: "ADD_ENTRY", sectionId })}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-mh-line bg-mh-soft/50 py-2.5 px-4 text-xs font-bold text-mh-muted transition-all hover:border-mh-accent hover:bg-mh-accent-tint/30 hover:text-mh-accent active:scale-[0.99] cursor-pointer"
      >
        <Plus className="h-4 w-4 text-mh-accent" />
        <span>Add language</span>
      </button>
    </div>
  );
}
