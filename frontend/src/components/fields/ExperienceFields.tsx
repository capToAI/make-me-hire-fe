"use client";

import { useState } from "react";
import type { ExperienceData, ExperienceEntry } from "@/lib/types";
import type { ResumeAction } from "@/lib/resumeReducer";
import { inputClass, labelClass, smallButtonClass } from "@/lib/ui";
import { useDragReorder } from "@/hooks/useDragReorder";
import { BulletListEditor } from "@/components/BulletListEditor";
import {
  GripVertical,
  ChevronDown,
  ChevronRight,
  Trash2,
  Building2,
  Briefcase,
  Calendar,
  Plus,
} from "lucide-react";

export function ExperienceFields({
  sectionId,
  data,
  dispatch,
}: {
  sectionId: string;
  data: ExperienceData;
  dispatch: (action: ResumeAction) => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const { getHandleProps, getCardProps, overIndex } = useDragReorder(
    (fromIndex, toIndex) =>
      dispatch({ type: "REORDER_ENTRIES", sectionId, fromIndex, toIndex })
  );

  function updateEntry(entryId: string, patch: Partial<ExperienceEntry>) {
    const entries = data.entries.map((entry) =>
      entry.id === entryId ? { ...entry, ...patch } : entry
    );
    dispatch({ type: "UPDATE_SECTION_DATA", sectionId, data: { entries } });
  }

  return (
    <div className="space-y-4">
      {data.entries.map((entry, index) => {
        const isCollapsed = collapsed[entry.id];
        const label =
          [entry.role, entry.company].filter(Boolean).join(" @ ") ||
          "New position";

        return (
          <div
            key={entry.id}
            {...getCardProps(index)}
            className={`rounded-2xl border transition-all ${
              overIndex === index
                ? "border-mh-accent bg-mh-accent-tint/40 ring-2 ring-mh-accent/20 shadow-sm"
                : "border-mh-line bg-mh-soft/50 hover:border-mh-field"
            }`}
          >
            <div className="flex items-center justify-between gap-3 px-3.5 py-3 sm:px-4">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  {...getHandleProps(index)}
                  className="cursor-grab touch-none rounded-md p-1 text-mh-field hover:bg-mh-line/60 hover:text-mh-muted active:cursor-grabbing transition-colors shrink-0"
                  title="Drag to reorder position"
                >
                  <GripVertical className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((c) => ({ ...c, [entry.id]: !c[entry.id] }))
                  }
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-bold text-mh-ink hover:text-mh-accent transition-colors"
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4 text-mh-muted shrink-0 transition-transform" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-mh-muted shrink-0 transition-transform" />
                  )}
                  <span className="truncate">{label}</span>
                </button>
              </div>

              {data.entries.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: "REMOVE_ENTRY",
                      sectionId,
                      entryId: entry.id,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-mh-danger hover:bg-mh-danger-tint hover:text-mh-danger transition-colors cursor-pointer shrink-0"
                  title="Remove position"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {!isCollapsed && (
              <div className="space-y-4 border-t border-mh-line bg-white p-4 sm:p-4.5 rounded-b-2xl">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      <Building2 className="h-3.5 w-3.5 text-mh-muted" />
                      Company
                    </label>
                    <input
                      className={inputClass}
                      value={entry.company}
                      onChange={(e) =>
                        updateEntry(entry.id, { company: e.target.value })
                      }
                      placeholder="Acme Corp"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      <Briefcase className="h-3.5 w-3.5 text-mh-muted" />
                      Role / Title
                    </label>
                    <input
                      className={inputClass}
                      value={entry.role}
                      onChange={(e) =>
                        updateEntry(entry.id, { role: e.target.value })
                      }
                      placeholder="Senior Engineer"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      <Calendar className="h-3.5 w-3.5 text-mh-muted" />
                      Start date
                    </label>
                    <input
                      className={inputClass}
                      value={entry.start}
                      onChange={(e) =>
                        updateEntry(entry.id, { start: e.target.value })
                      }
                      placeholder="Jan 2022"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      <Calendar className="h-3.5 w-3.5 text-mh-muted" />
                      End date
                    </label>
                    <input
                      className={inputClass}
                      value={entry.end}
                      disabled={entry.current}
                      onChange={(e) =>
                        updateEntry(entry.id, { end: e.target.value })
                      }
                      placeholder="Present / Dec 2023"
                    />
                    <label className="mt-2.5 flex items-center gap-2 text-xs font-medium text-mh-muted hover:text-mh-ink cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={entry.current}
                        onChange={(e) =>
                          updateEntry(entry.id, { current: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-mh-field text-mh-accent focus:ring-mh-accent/20 cursor-pointer"
                      />
                      <span>Currently working here</span>
                    </label>
                  </div>
                </div>

                <BulletListEditor
                  sectionId={sectionId}
                  entryId={entry.id}
                  bullets={entry.bullets}
                  dispatch={dispatch}
                />
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => dispatch({ type: "ADD_ENTRY", sectionId })}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-mh-line bg-mh-soft/50 py-2.5 px-4 text-xs font-bold text-mh-muted transition-all hover:border-mh-accent hover:bg-mh-accent-tint/30 hover:text-mh-accent active:scale-[0.99] cursor-pointer"
      >
        <Plus className="h-4 w-4 text-mh-accent" />
        <span>Add position</span>
      </button>
    </div>
  );
}

