"use client";

import { useState } from "react";
import { Check, CheckCircle2, Copy, Sparkles, Tag, XCircle } from "lucide-react";
import { mhCardClass, mhSmallButtonClass } from "@/components/ui/themeClasses";

interface KeywordBadgeListProps {
  matchedKeywords: string[];
  missingKeywords: string[];
  matchedSkills: string[];
  missingSkills: string[];
}

type KeywordTone = "matched" | "missing";

interface KeywordCardProps {
  tone: KeywordTone;
  title: string;
  subtitle: string;
  itemList: string[];
  skillList: string[];
  emptyText: string;
  isCopied: boolean;
  onClickCopy: () => void;
}

const TONE_CLASSES = {
  matched: {
    icon: "bg-mh-good-tint text-mh-good-ink",
    count: "bg-mh-good-tint text-mh-good-ink",
    chip: "border-mh-good-line bg-mh-good-tint text-mh-good-ink",
    skillChip: "border-mh-good bg-white text-mh-good-ink",
    tag: "bg-mh-good-tint text-mh-good-ink",
    tagLabel: "Skill",
  },
  missing: {
    icon: "bg-mh-danger-tint text-mh-danger-ink",
    count: "bg-mh-danger-tint text-mh-danger-ink",
    chip: "border-mh-danger-line bg-mh-danger-tint text-mh-danger-ink",
    skillChip: "border-mh-danger bg-white text-mh-danger-ink",
    tag: "bg-mh-danger-tint text-mh-danger-ink",
    tagLabel: "Req",
  },
} as const;

function KeywordCard({
  tone,
  title,
  subtitle,
  itemList,
  skillList,
  emptyText,
  isCopied,
  onClickCopy,
}: KeywordCardProps) {
  const classes = TONE_CLASSES[tone];
  const Icon = tone === "matched" ? CheckCircle2 : XCircle;
  const ChipIcon = tone === "matched" ? Check : Tag;

  return (
    <section className={`${mhCardClass} p-5`} aria-label={title}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${classes.icon}`}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-lg leading-tight font-semibold text-mh-ink">
              {title}
            </h3>
            <p className="text-sm text-mh-muted">{subtitle}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${classes.count}`}
          >
            {itemList.length}
          </span>
          {itemList.length > 0 && (
            <button
              type="button"
              onClick={onClickCopy}
              className={mhSmallButtonClass}
              title={`Copy all ${tone} keywords`}
            >
              {isCopied ? (
                <Check className="h-3.5 w-3.5 text-mh-good" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy"}</span>
            </button>
          )}
        </div>
      </div>

      {itemList.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {itemList.map((kw) => {
            const isSkill = skillList.includes(kw);
            return (
              <li
                key={kw}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                  isSkill ? classes.skillChip : classes.chip
                }`}
              >
                <ChipIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="wrap-anywhere">{kw}</span>
                {isSkill && (
                  <span
                    className={`rounded-full px-1.5 text-[13px] font-bold uppercase ${classes.tag}`}
                  >
                    {classes.tagLabel}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-3 text-center text-[15px] text-mh-muted">
          {tone === "missing" && (
            <Sparkles
              className="mr-1 inline h-4 w-4 text-mh-good"
              aria-hidden="true"
            />
          )}
          {emptyText}
        </p>
      )}
    </section>
  );
}

export function KeywordBadgeList({
  matchedKeywords,
  missingKeywords,
  matchedSkills,
  missingSkills,
}: KeywordBadgeListProps) {
  const [copiedSection, setCopiedSection] = useState<KeywordTone | null>(null);

  const copyToClipboard = async (itemList: string[], tone: KeywordTone) => {
    try {
      await navigator.clipboard.writeText(itemList.join(", "));
      setCopiedSection(tone);
      setTimeout(() => setCopiedSection(null), 2000);
    } catch {
      // clipboard access might be restricted
    }
  };

  const combinedMatched = Array.from(
    new Set([...matchedSkills, ...matchedKeywords]),
  );
  const matchedSetLower = new Set(
    combinedMatched.map((m) => m.toLowerCase().trim()),
  );
  // Strictly exclude anything already matched from the missing list
  const combinedMissing = Array.from(
    new Set([...missingSkills, ...missingKeywords]),
  ).filter((item) => !matchedSetLower.has(item.toLowerCase().trim()));

  return (
    <div className="grid grid-cols-1 gap-5 @2xl:grid-cols-2">
      <KeywordCard
        tone="matched"
        title="Matched keywords"
        subtitle="Found in your resume and the job"
        itemList={combinedMatched}
        skillList={matchedSkills}
        emptyText="No matching keywords identified in this resume."
        isCopied={copiedSection === "matched"}
        onClickCopy={() => copyToClipboard(combinedMatched, "matched")}
      />
      <KeywordCard
        tone="missing"
        title="Missing keywords"
        subtitle="In the job, but not in your resume"
        itemList={combinedMissing}
        skillList={missingSkills}
        emptyText="Excellent match! No critical keywords missing."
        isCopied={copiedSection === "missing"}
        onClickCopy={() => copyToClipboard(combinedMissing, "missing")}
      />
    </div>
  );
}
