"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Briefcase,
  CheckCircle2,
  FileText,
  FolderGit2,
  KeyRound,
  Wrench,
} from "lucide-react";
import type { TailorChangeItem, TailorChangesGroup } from "@/lib/types";

interface TailorChangesListProps {
  changes: TailorChangesGroup;
}

type TabType = "all" | "summary" | "experience" | "projects" | "keywords" | "skills";

interface CategoryDef {
  id: Exclude<TabType, "all">;
  label: string;
  Icon: LucideIcon;
  itemList: TailorChangeItem[];
  iconClass: string;
}

const tabClass = (isActive: boolean) =>
  `min-h-9 cursor-pointer rounded-full px-3 text-[13px] font-bold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint ${
    isActive
      ? "bg-mh-ink text-white"
      : "text-mh-muted hover:bg-white hover:text-mh-ink"
  }`;

export function TailorChangesList({ changes }: TailorChangesListProps) {
  const [activeTab, setActiveTab] = useState<TabType>("all");

  const categoryList: CategoryDef[] = [
    { id: "summary", label: "Summary", Icon: FileText, itemList: changes.summary || [], iconClass: "bg-mh-soft text-mh-ink" },
    { id: "experience", label: "Experience", Icon: Briefcase, itemList: changes.experience || [], iconClass: "bg-mh-accent-tint text-mh-accent-ink" },
    { id: "projects", label: "Projects", Icon: FolderGit2, itemList: changes.projects || [], iconClass: "bg-mh-warn-tint text-mh-warn-ink" },
    { id: "keywords", label: "Keywords", Icon: KeyRound, itemList: changes.keywords || [], iconClass: "bg-mh-soft text-mh-ink" },
    { id: "skills", label: "Skills", Icon: Wrench, itemList: changes.skills || [], iconClass: "bg-mh-good-tint text-mh-good-ink" },
  ];

  const totalCount = categoryList.reduce((sum, c) => sum + c.itemList.length, 0);
  // Projects tab is hidden when there are no project changes
  const tabList = categoryList.filter(
    (c) => c.id !== "projects" || c.itemList.length > 0,
  );
  const visibleCategoryList =
    activeTab === "all"
      ? categoryList
      : categoryList.filter((c) => c.id === activeTab);

  return (
    <div className="space-y-4">
      <div
        role="group"
        aria-label="Filter changes"
        className="flex items-center gap-1 overflow-x-auto rounded-full bg-mh-soft p-1"
      >
        <button
          type="button"
          aria-pressed={activeTab === "all"}
          onClick={() => setActiveTab("all")}
          className={tabClass(activeTab === "all")}
        >
          All ({totalCount})
        </button>
        {tabList.map((cat) => (
          <button
            key={cat.id}
            type="button"
            aria-pressed={activeTab === cat.id}
            onClick={() => setActiveTab(cat.id)}
            className={tabClass(activeTab === cat.id)}
          >
            {cat.label} ({cat.itemList.length})
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {visibleCategoryList.map(({ id, label, Icon, itemList, iconClass }) => {
          if (itemList.length === 0) return null;
          return (
            <section key={id} className="space-y-2" aria-label={label}>
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${iconClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <h4 className="font-display text-base font-semibold text-mh-ink">
                  {label} ({itemList.length})
                </h4>
              </div>

              <ul className="flex flex-col gap-2">
                {itemList.map((item, idx) => (
                  <li
                    key={`${idx}-${item.title}`}
                    className="rounded-2xl bg-mh-soft p-3.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-mh-good"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <h5 className="text-[15px] font-bold text-mh-ink">
                          {item.title}
                        </h5>
                        <p className="mt-1 text-sm leading-relaxed text-mh-muted">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    {item.impact && (
                      <p className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-mh-line pt-2 text-sm">
                        <span className="text-mh-muted">ATS impact:</span>
                        <span className="rounded-full bg-mh-accent-tint px-2.5 py-0.5 text-[13px] font-semibold text-mh-accent-ink">
                          {item.impact}
                        </span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
