"use client";

import { CheckCircle2, Lightbulb, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { mhCardClass } from "@/components/ui/themeClasses";

interface AtsFeedbackListProps {
  strengths: string[];
  improvements: string[];
  recommendations: string[];
}

interface FeedbackCardProps {
  title: string;
  subtitle: string;
  itemList: string[];
  Icon: LucideIcon;
  iconClass: string;
  dotClass: string;
}

function FeedbackCard({
  title,
  subtitle,
  itemList,
  Icon,
  iconClass,
  dotClass,
}: FeedbackCardProps) {
  return (
    <section className={`${mhCardClass} p-5`} aria-label={title}>
      <div className="mb-3 flex items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconClass}`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-display text-lg leading-tight font-semibold text-mh-ink">
            {title}
          </h3>
          <p className="text-sm text-mh-muted">{subtitle}</p>
        </div>
      </div>

      <ul className="space-y-2.5">
        {itemList.map((item, idx) => (
          <li
            key={`${idx}-${item}`}
            className="flex items-start gap-2.5 text-[15px] leading-relaxed text-mh-ink"
          >
            <span
              className={`mt-2 h-2 w-2 shrink-0 rounded-full ${dotClass}`}
              aria-hidden="true"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AtsFeedbackList({
  strengths,
  improvements,
  recommendations,
}: AtsFeedbackListProps) {
  return (
    <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-3">
      {strengths.length > 0 && (
        <FeedbackCard
          title="Key strengths"
          subtitle="What already works for you"
          itemList={strengths}
          Icon={CheckCircle2}
          iconClass="bg-mh-good-tint text-mh-good-ink"
          dotClass="bg-mh-good"
        />
      )}
      {improvements.length > 0 && (
        <FeedbackCard
          title="Improvement gaps"
          subtitle="Possible ATS filter risks"
          itemList={improvements}
          Icon={TrendingUp}
          iconClass="bg-mh-warn-tint text-mh-warn-ink"
          dotClass="bg-mh-warn"
        />
      )}
      {recommendations.length > 0 && (
        <FeedbackCard
          title="Recommendations"
          subtitle="Steps to raise your score"
          itemList={recommendations}
          Icon={Lightbulb}
          iconClass="bg-mh-accent-tint text-mh-accent-ink"
          dotClass="bg-mh-accent"
        />
      )}
    </div>
  );
}
