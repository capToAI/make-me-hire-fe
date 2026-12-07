/**
 * Shared Tailwind class strings for the resume editor form fields.
 * Colors come from the `mh-*` tokens in `app/globals.css`
 * (same "soft cards" theme as the landing page and dashboard).
 */

export const inputClass =
  "min-h-11 w-full rounded-full border border-mh-field bg-white px-4 text-[15px] text-mh-ink placeholder:text-mh-muted transition-[border-color,box-shadow] duration-200 focus:border-mh-accent focus:outline-none focus:ring-3 focus:ring-mh-accent-tint disabled:cursor-not-allowed disabled:bg-mh-soft disabled:text-mh-muted";

export const labelClass =
  "mb-1.5 flex items-center gap-1.5 text-[13px] font-bold text-mh-ink";

export const smallButtonClass =
  "inline-flex min-h-9 items-center gap-1 rounded-full border border-mh-field bg-white px-3 py-1 text-xs font-semibold text-mh-ink transition-colors duration-200 hover:bg-mh-soft focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint cursor-pointer";

export const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-mh-accent px-5 text-sm font-bold text-white shadow-[0_2px_6px_rgba(191,55,24,0.25)] transition-colors duration-200 hover:bg-mh-accent-hover focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint cursor-pointer";

export const iconButtonClass =
  "inline-flex size-9 items-center justify-center rounded-full text-mh-muted transition-colors duration-200 hover:bg-mh-soft hover:text-mh-ink focus:outline-none focus-visible:ring-3 focus-visible:ring-mh-accent-tint cursor-pointer";
