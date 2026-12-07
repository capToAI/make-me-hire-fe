"use client";

import { AlertCircle, X } from "lucide-react";

interface NoticeBannerProps {
  variant: "warning" | "error";
  title: string;
  message: string;
  onClickDismiss: () => void;
}

const VARIANT_CLASSES = {
  warning: "border-mh-warn-line bg-mh-warn-tint text-mh-warn-ink",
  error: "border-mh-danger-line bg-mh-danger-tint text-mh-danger-ink",
} as const;

/** Dismissible banner used for sign-in notices and extraction errors. */
export function NoticeBanner({
  variant,
  title,
  message,
  onClickDismiss,
}: NoticeBannerProps) {
  return (
    <div className="mx-auto mb-6 w-full max-w-3xl">
      <div
        role="alert"
        className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${VARIANT_CLASSES[variant]}`}
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="flex-1">
          <p className="font-bold">{title}</p>
          <p className="mt-0.5">{message}</p>
        </div>
        <button
          type="button"
          onClick={onClickDismiss}
          aria-label="Dismiss error"
          className="-m-1.5 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/60"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
