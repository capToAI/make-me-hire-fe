/**
 * Computes experience facts in code, so the AI never has to do date arithmetic.
 *
 * Dates in this app are free text: the builder shows "Jan 2022" / "Present / Dec 2023"
 * as placeholders and PDF import produces things like "July 2025". Supported forms:
 *   - month name (short or long) + year: "Jan 2022", "January 2022", "Sept. 2021"
 *   - "MM/YYYY", "M/YYYY", "MM-YYYY", "MM.YYYY"
 *   - "YYYY-MM", "YYYY/MM"
 *   - year only: "2022" (treated as mid-year and flagged as approximate)
 *   - Present / Current / Now / Till date / To date / Ongoing, or current: true
 * Anything else is skipped and the total is flagged as approximate.
 */

export interface ExperienceEntryInput {
  current?: boolean;
  end?: string;
  role?: string;
  start?: string;
}

/**
 * Seniority levels, lowest to highest. Used to compare a candidate's titles with a
 * job's seniority, and (later) to stop the tailor from raising a headline's level.
 */
export const SENIORITY_LEVEL_LIST = [
  'intern',
  'junior',
  'mid',
  'senior',
  'lead',
  'manager',
  'director',
  'vp',
  'chief',
] as const;

export type SeniorityLevel = (typeof SENIORITY_LEVEL_LIST)[number];

export interface ExperienceFacts {
  /** Highest level found in any job title held. 'mid' when no level word is present. */
  highestLevel: SeniorityLevel;
  /** True when a date could not be parsed or only a year was given. */
  isApproximate: boolean;
  /** Distinct job titles held, most recent first (resume order). */
  titleList: string[];
  /** Total months worked, with overlapping jobs counted once. Null if nothing parsable. */
  totalMonths: number | null;
  /** totalMonths / 12, rounded to one decimal. Null if nothing parsable. */
  totalYears: number | null;
}

interface ParsedMonth {
  isApproximate: boolean;
  /** Months since year 0: year * 12 + (month - 1). */
  monthIndex: number;
}

const MONTH_PREFIX_LIST = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

const PRESENT_PATTERN = /^(present|current|currently|now|till date|to date|todate|ongoing|today)$/i;

const MIN_YEAR = 1950;

/**
 * Parses one free-text date. Returns 'present' for present-like words, or null.
 */
export function parseResumeDate(text: string | undefined, now: Date = new Date()): ParsedMonth | 'present' | null {
  const value = (text ?? '').trim().replace(/\s+/g, ' ');
  if (!value) {
    return null;
  }
  if (PRESENT_PATTERN.test(value)) {
    return 'present';
  }

  const maxYear = now.getFullYear() + 1;
  const isValidYear = (year: number): boolean => year >= MIN_YEAR && year <= maxYear;
  const build = (year: number, month: number, isApproximate: boolean): ParsedMonth | null =>
    isValidYear(year) && month >= 1 && month <= 12
      ? { isApproximate, monthIndex: year * 12 + (month - 1) }
      : null;

  // "Jan 2022", "January 2022", "Sept. 2021", "Jan, 2022"
  const monthNameMatch = value.match(/^([A-Za-z]{3,9})\.?,?\s+(\d{4})$/);
  if (monthNameMatch) {
    const monthNumber = MONTH_PREFIX_LIST.indexOf(monthNameMatch[1].slice(0, 3).toLowerCase()) + 1;
    return monthNumber > 0 ? build(Number(monthNameMatch[2]), monthNumber, false) : null;
  }

  // "01/2022", "1-2022", "01.2022"
  const monthFirstMatch = value.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (monthFirstMatch) {
    return build(Number(monthFirstMatch[2]), Number(monthFirstMatch[1]), false);
  }

  // "2022-01", "2022/1"
  const yearFirstMatch = value.match(/^(\d{4})[/.-](\d{1,2})$/);
  if (yearFirstMatch) {
    return build(Number(yearFirstMatch[1]), Number(yearFirstMatch[2]), false);
  }

  // "2022": mid-year, approximate.
  const yearOnlyMatch = value.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    return build(Number(yearOnlyMatch[1]), 6, true);
  }

  return null;
}

/**
 * Finds the seniority level of one job title from level words. Works for any field
 * ("Senior Accountant", "Nursing Manager", "Lead Electrician"). Titles in other
 * languages without these words return 'mid'.
 */
export function getTitleLevel(title: string): SeniorityLevel {
  return getExplicitTitleLevel(title) ?? 'mid';
}

/**
 * Like getTitleLevel, but returns null when the title has NO level word. This keeps
 * "no level word" (e.g. "Accountant", "Computer Science Graduate" is junior) apart from a
 * real mid level, which matters when checking that a headline does not raise the level.
 */
export function getExplicitTitleLevel(title: string): SeniorityLevel | null {
  const value = ` ${(title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const has = (word: string): boolean => value.includes(` ${word} `);

  let level: SeniorityLevel | null = null;
  if (has('intern') || has('internship') || has('trainee') || has('apprentice')) {
    level = 'intern';
  } else if (has('junior') || has('jr') || has('entry level') || has('graduate')) {
    level = 'junior';
  }
  if (has('senior') || has('sr')) {
    level = 'senior';
  }
  if (has('lead') || has('principal') || has('staff engineer') || has('supervisor') || has('team leader')) {
    level = 'lead';
  }
  if (has('manager') || has('head') || has('superintendent')) {
    level = 'manager';
  }
  if (has('director')) {
    level = 'director';
  }
  if (has('vp') || has('vice president')) {
    level = 'vp';
  }
  if (
    has('chief') ||
    ['ceo', 'cto', 'cfo', 'coo', 'cmo', 'cio', 'cpo', 'chro'].some((word) => has(word))
  ) {
    level = 'chief';
  }

  // "Assistant Manager", "Associate Director", "Deputy Head" sit one step lower.
  const isDeputy = has('assistant') || has('associate') || has('deputy');
  const levelIndex = SENIORITY_LEVEL_LIST.indexOf(level);
  if (isDeputy && levelIndex > SENIORITY_LEVEL_LIST.indexOf('senior')) {
    return SENIORITY_LEVEL_LIST[levelIndex - 1];
  }
  return level;
}

/**
 * Total experience with overlapping jobs counted once, plus titles and highest level.
 */
/**
 * Whole years for text the candidate will show to employers: rounded DOWN, so the
 * resume never claims more than the dates prove (5.8 -> 5). Null when unknown or zero.
 */
export function wholeYears(totalYears: number | null | undefined): number | null {
  if (totalYears === null || totalYears === undefined || !(totalYears >= 1)) {
    return null;
  }
  return Math.floor(totalYears);
}

export function computeExperienceFacts(
  entryList: ExperienceEntryInput[],
  now: Date = new Date(),
): ExperienceFacts {
  const nowIndex = now.getFullYear() * 12 + now.getMonth();
  const intervalList: Array<[number, number]> = [];
  let isApproximate = false;

  entryList.forEach((entry) => {
    const start = parseResumeDate(entry.start, now);
    const end = entry.current ? 'present' : parseResumeDate(entry.end, now);

    if (!start || start === 'present' || !end) {
      // A job with an unreadable date is left out of the total.
      if ((entry.start ?? '').trim() || (entry.end ?? '').trim() || entry.current) {
        isApproximate = true;
      }
      return;
    }

    const startIndex = start.monthIndex;
    const endIndex = end === 'present' ? nowIndex : end.monthIndex;
    if (start.isApproximate || (end !== 'present' && end.isApproximate)) {
      isApproximate = true;
    }
    if (endIndex < startIndex) {
      isApproximate = true;
      return;
    }
    intervalList.push([startIndex, Math.min(endIndex, nowIndex)]);
  });

  const totalMonths = intervalList.length > 0 ? sumMergedMonths(intervalList) : null;

  const titleList: string[] = [];
  entryList.forEach((entry) => {
    const title = (entry.role ?? '').trim();
    if (title && !titleList.some((t) => t.toLowerCase() === title.toLowerCase())) {
      titleList.push(title);
    }
  });

  const highestLevel = titleList.reduce<SeniorityLevel>((best, title) => {
    const level = getTitleLevel(title);
    return SENIORITY_LEVEL_LIST.indexOf(level) > SENIORITY_LEVEL_LIST.indexOf(best) ? level : best;
  }, titleList.length > 0 ? 'intern' : 'mid');

  return {
    highestLevel,
    isApproximate,
    titleList,
    totalMonths,
    totalYears: totalMonths === null ? null : Math.round((totalMonths / 12) * 10) / 10,
  };
}

/**
 * Sums inclusive month intervals, counting overlapping or touching ranges once.
 */
function sumMergedMonths(intervalList: Array<[number, number]>): number {
  const sorted = [...intervalList].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [currentStart, currentEnd] = sorted[0];

  for (const [start, end] of sorted.slice(1)) {
    if (start <= currentEnd + 1) {
      currentEnd = Math.max(currentEnd, end);
    } else {
      total += currentEnd - currentStart + 1;
      [currentStart, currentEnd] = [start, end];
    }
  }
  total += currentEnd - currentStart + 1;
  return total;
}
