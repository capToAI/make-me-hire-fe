import { CheckCircle2, FileText, Lock, UploadCloud } from "lucide-react";

const FEATURES = [
  {
    Icon: Lock,
    title: "100% private",
    text: "Your draft is kept in your browser's local storage.",
  },
  {
    Icon: UploadCloud,
    title: "AI extraction",
    text: "Fast, structured parsing of the PDF you upload.",
  },
  {
    Icon: FileText,
    title: "Live preview",
    text: "Letter and A4 pagination as you edit.",
  },
  {
    Icon: CheckCircle2,
    title: "ATS friendly",
    text: "Layouts made to be read by scanners.",
  },
] as const;

export function FeatureTiles() {
  return (
    <section
      aria-label="Why MakeMeHire"
      className="mx-auto flex w-full max-w-[1200px] flex-wrap gap-5 px-4 pb-20 sm:px-6"
    >
      {FEATURES.map(({ Icon, title, text }) => (
        <div
          key={title}
          className="flex-[1_1_220px] rounded-[20px] bg-white p-6 shadow-mh-card"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
            <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
          </span>
          <h3 className="mt-3.5 font-display text-xl font-semibold">{title}</h3>
          <p className="mt-1 text-[15px] text-mh-muted">{text}</p>
        </div>
      ))}
    </section>
  );
}
