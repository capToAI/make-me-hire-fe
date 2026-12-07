/**
 * Decorative page preview shown at the top of a resume card.
 * The list API does not return resume content, so this is a generic drawing.
 */
export function ResumeThumbnail() {
  return (
    <div
      aria-hidden="true"
      className="h-[170px] overflow-hidden border-b border-mh-line bg-mh-soft px-7 pt-[22px]"
    >
      <div className="h-full rounded-t-md bg-white px-4 pt-4 shadow-[0_4px_14px_rgba(18,38,58,0.12)]">
        <div className="h-[11px] w-[46%] rounded bg-mh-ink" />
        <div className="mt-[7px] h-[7px] w-[30%] rounded bg-mh-line" />
        <div className="mt-4 h-1.5 w-full rounded bg-mh-line" />
        <div className="mt-[7px] h-1.5 w-[92%] rounded bg-mh-line" />
        <div className="mt-[7px] h-1.5 w-[96%] rounded bg-mh-line" />
        <div className="mt-4 h-[7px] w-1/4 rounded bg-mh-ink/70" />
        <div className="mt-[9px] h-1.5 w-[88%] rounded bg-mh-line" />
        <div className="mt-[7px] h-1.5 w-[70%] rounded bg-mh-line" />
      </div>
    </div>
  );
}
