interface StepHeadingProps {
  step: number;
  title: string;
  id: string;
}

export function StepHeading({ step, title, id }: StepHeadingProps) {
  return (
    <h2
      id={id}
      className="flex items-center gap-2.5 font-display text-lg font-semibold text-mh-ink"
    >
      <span
        className="flex h-7 w-7 items-center justify-center rounded-full bg-mh-ink text-sm font-bold text-white"
        aria-hidden="true"
      >
        {step}
      </span>
      <span>{title}</span>
    </h2>
  );
}
