import { CheckCircle2 } from "lucide-react";

const PILLS = ["ATS friendly", "Letter & A4"];

const fieldClass = "h-[30px] rounded-lg border border-[#bcc9d4]";

/** Navy block that shows the editor next to the live preview. Decorative drawing. */
export function EditorShowcase() {
  return (
    <section
      aria-labelledby="preview-heading"
      className="mx-auto w-full max-w-[1200px] px-4 pb-14 sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-x-14 gap-y-10 rounded-3xl bg-mh-ink px-5 py-7 text-white sm:rounded-[32px] sm:px-12 sm:py-14">
        <div className="min-w-0 flex-[1_1_300px]">
          <h2
            id="preview-heading"
            className="font-display text-[clamp(1.8rem,3.6vw,2.7rem)] font-semibold leading-[1.1] tracking-[-0.02em]"
          >
            See every change as you type.
          </h2>
          <p className="mt-3.5 max-w-[420px] text-[17px] leading-relaxed text-[#c9d6e2]">
            The live preview shows the same page you export, in Letter or A4,
            so the PDF always matches what you see.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2.5">
            {PILLS.map((pill) => (
              <li
                key={pill}
                className="inline-flex min-h-9 items-center gap-2 rounded-full bg-white/12 px-3.5 text-sm font-semibold"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {pill}
              </li>
            ))}
          </ul>
        </div>

        <div
          role="img"
          aria-label="Illustration of the resume editor next to the live preview"
          className="flex min-w-0 flex-[1.3_1_340px] flex-wrap items-start justify-center gap-5"
        >
          {/* Editor panel */}
          <div className="flex max-w-[200px] flex-[1_1_150px] flex-col gap-3 rounded-2xl bg-white p-[18px]">
            <div className="h-[9px] w-1/2 rounded-[5px] bg-mh-ink" />
            <div className={fieldClass} />
            <div className="h-[9px] w-2/5 rounded-[5px] bg-mh-ink" />
            <div className={fieldClass} />
            <div className="h-[9px] w-3/5 rounded-[5px] bg-mh-ink" />
            <div className="h-[58px] rounded-lg border border-[#bcc9d4]" />
          </div>

          {/* Paper preview */}
          <div className="aspect-[8.5/11] max-w-[300px] flex-[1_1_220px] rounded-md bg-white px-6 py-[26px] shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
            <div className="h-3.5 w-[48%] rounded bg-mh-ink" />
            <div className="mt-[9px] h-[9px] w-[34%] rounded-[5px] bg-mh-line" />
            <div className="mt-[22px] h-[7px] w-[28%] rounded bg-mh-accent" />
            <div className="mt-2.5 h-[9px] w-full rounded-[5px] bg-mh-line" />
            <div className="mt-2 h-[9px] w-[94%] rounded-[5px] bg-mh-line" />
            <div className="mt-2 h-[9px] w-[98%] rounded-[5px] bg-mh-line" />
            <div className="mt-5 h-[7px] w-[28%] rounded bg-mh-accent" />
            <div className="mt-2.5 h-[9px] w-[90%] rounded-[5px] bg-mh-line" />
            <div className="mt-2 h-[9px] w-[76%] rounded-[5px] bg-mh-line" />
            <div className="mt-2 h-[9px] w-[92%] rounded-[5px] bg-mh-line" />
          </div>
        </div>
      </div>
    </section>
  );
}
