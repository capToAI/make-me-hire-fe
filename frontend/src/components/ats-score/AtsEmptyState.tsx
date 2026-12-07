import { GaugeCircle } from "lucide-react";
import { mhCardClass } from "@/components/ui/themeClasses";

export function AtsEmptyState() {
  return (
    <div
      className={`${mhCardClass} flex min-h-[460px] flex-col items-center justify-center border-2 border-dashed border-mh-field p-8 text-center`}
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
        <GaugeCircle className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="font-display text-2xl font-semibold text-mh-ink">
        Your score will appear here
      </h2>
      <p className="mt-2 max-w-sm leading-relaxed text-mh-muted">
        Pick a resume, paste a job description, and press Check ATS Score to see
        your match and the keywords you are missing.
      </p>
    </div>
  );
}
