/**
 * Shared Tailwind class strings for the "soft cards" theme
 * (landing page, dashboard, auth and dashboard modals).
 * Colors come from the `mh-*` tokens in `app/globals.css`.
 */

const buttonBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";

export const mhPrimaryButtonClass = `${buttonBase} bg-mh-accent text-white shadow-[0_2px_6px_rgba(191,55,24,0.25)] hover:bg-mh-accent-hover`;

export const mhSecondaryButtonClass = `${buttonBase} border border-mh-field bg-white text-mh-ink hover:bg-mh-soft`;

export const mhDangerButtonClass = `${buttonBase} bg-mh-danger text-white hover:bg-[#a8242e]`;

export const mhIconButtonClass =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-mh-muted transition-colors cursor-pointer hover:bg-mh-soft hover:text-mh-ink disabled:cursor-not-allowed disabled:opacity-50";

export const mhInputClass =
  "min-h-11 w-full rounded-full border border-mh-field bg-white px-4 text-[15px] text-mh-ink placeholder:text-mh-muted";

export const mhCardClass =
  "rounded-[18px] border border-mh-line-soft bg-mh-surface shadow-mh-card";

export const mhErrorBoxClass =
  "rounded-2xl border border-mh-danger-line bg-mh-danger-tint p-3 text-sm text-mh-danger-ink";

export const mhTextareaClass =
  "w-full resize-y rounded-[18px] border border-mh-field bg-white p-4 text-[15px] leading-relaxed text-mh-ink placeholder:text-mh-muted transition-[border-color,box-shadow] duration-200 focus:border-mh-accent focus:outline-none focus:ring-3 focus:ring-mh-accent-tint disabled:cursor-not-allowed disabled:bg-mh-soft disabled:text-mh-muted";

export const mhSmallButtonClass =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-mh-field bg-white px-3.5 py-1 text-[13px] font-semibold text-mh-ink transition-colors duration-200 hover:bg-mh-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";
