export type ScoreTone = "good" | "warn" | "danger";

export interface ScoreToneStyle {
  tone: ScoreTone;
  /** Text color for big numbers on white */
  textClass: string;
  /** Stroke color for the ring */
  strokeClass: string;
  /** Pill or badge on a tinted background */
  badgeClass: string;
}

/** One color scale for the ring, the history badges and the result. */
export const getScoreTone = (score: number): ScoreToneStyle => {
  if (score >= 75) {
    return {
      tone: "good",
      textClass: "text-mh-good",
      strokeClass: "stroke-mh-good",
      badgeClass: "border-mh-good-line bg-mh-good-tint text-mh-good-ink",
    };
  }
  if (score >= 50) {
    return {
      tone: "warn",
      textClass: "text-mh-warn",
      strokeClass: "stroke-mh-warn",
      badgeClass: "border-mh-warn-line bg-mh-warn-tint text-mh-warn-ink",
    };
  }
  return {
    tone: "danger",
    textClass: "text-mh-danger",
    strokeClass: "stroke-mh-danger",
    badgeClass: "border-mh-danger-line bg-mh-danger-tint text-mh-danger-ink",
  };
};

export const formatShortDate = (isoString: string): string => {
  try {
    return new Date(isoString).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
};
