"use client";

export function AuthLoadingSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-md animate-pulse"
      role="status"
      aria-label="Loading"
    >
      <div className="rounded-[18px] border border-mh-line-soft bg-mh-surface p-6 shadow-mh-card sm:p-8">
        <div className="mb-4 flex items-center justify-between">
          <div className="h-6 w-28 rounded-full bg-mh-line" />
          <div className="h-4 w-20 rounded-full bg-mh-soft" />
        </div>

        <div className="mb-6 space-y-2">
          <div className="h-7 w-3/4 rounded-lg bg-mh-line" />
          <div className="h-4 w-full rounded bg-mh-soft" />
        </div>

        <div className="mb-6 h-12 w-full rounded-full bg-mh-line" />

        <div className="mb-4 space-y-3 rounded-2xl bg-mh-soft p-4">
          <div className="h-3.5 w-3/4 rounded bg-mh-line" />
          <div className="h-3.5 w-2/3 rounded bg-mh-line" />
          <div className="h-3.5 w-4/5 rounded bg-mh-line" />
        </div>

        <div className="mx-auto h-3.5 w-1/2 rounded bg-mh-soft" />
      </div>
    </div>
  );
}
