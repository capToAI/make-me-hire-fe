import { createHash } from 'crypto';

/**
 * Helpers that prepare untrusted user text (resumes, job descriptions) before it
 * goes into a prompt. They never change the meaning of the text; they only:
 * - fence it in tags so the model can tell data from instructions,
 * - stop the text from closing or opening those tags itself (prompt injection),
 * - tidy whitespace and cap the length so cost and latency stay bounded.
 */

/** Maximum job description length sent to the model (roughly 3-4k tokens). */
export const MAX_JOB_DESCRIPTION_CHARS = 15000;

/** Maximum length for a single free-text field such as a summary. */
export const MAX_FREE_TEXT_CHARS = 6000;

/**
 * Tag names used to fence untrusted input in prompts. Any of these appearing inside
 * user text is neutralised, so the text cannot fake the end of its own block.
 */
export const PROMPT_TAG_LIST = [
  'bullets',
  'candidate_facts',
  'confirmed_skills',
  'job',
  'job_description',
  'project_name',
  'rejected_skills',
  'requirements',
  'resume',
  'summary',
  'tools',
] as const;

export type PromptTag = (typeof PROMPT_TAG_LIST)[number];

const PROMPT_TAG_PATTERN = new RegExp(`<(/?)\\s*(${PROMPT_TAG_LIST.join('|')})\\b`, 'gi');

/**
 * Replaces the "<" of any known prompt tag inside user text with a look-alike
 * character, so "</resume>" written by a user can no longer end the resume block.
 */
export function neutralizePromptTags(text: string): string {
  return (text ?? '').replace(PROMPT_TAG_PATTERN, '‹$1$2');
}

/**
 * Wraps untrusted text in a named tag after neutralising any prompt tags inside it.
 */
export function wrapUntrusted(tag: PromptTag, text: string): string {
  return `<${tag}>\n${neutralizePromptTags(text)}\n</${tag}>`;
}

/**
 * Collapses runs of spaces/tabs, trims each line and keeps at most one empty line
 * between paragraphs. Works for any script (no ASCII-only rules).
 */
export function normalizeWhitespace(text: string): string {
  return (text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface TruncatedText {
  isTruncated: boolean;
  text: string;
}

/**
 * Cuts text to at most maxChars, at the last whitespace before the limit when
 * possible so words are not split.
 */
export function truncateText(text: string, maxChars: number): TruncatedText {
  const value = text ?? '';
  if (value.length <= maxChars) {
    return { isTruncated: false, text: value };
  }
  const slice = value.slice(0, maxChars);
  const lastSpace = slice.search(/\s\S*$/);
  const cutAt = lastSpace > maxChars * 0.8 ? lastSpace : maxChars;
  return { isTruncated: true, text: slice.slice(0, cutAt).trimEnd() };
}

/**
 * Hex sha256 of a text. Used as a cache key and to check whether two job
 * descriptions are the same.
 */
export function hashText(text: string): string {
  return createHash('sha256').update(text ?? '', 'utf8').digest('hex');
}

export interface PreparedJobDescription {
  /** sha256 of the whitespace-normalised, lower-cased full text (before truncation). */
  hash: string;
  isTruncated: boolean;
  /** Normalised (and possibly truncated) text to send to the model. */
  text: string;
}

/**
 * Normalises and caps a job description, and computes its hash. The hash ignores
 * whitespace and letter case, so the same JD pasted twice gives the same hash.
 */
export function prepareJobDescription(jobDescription: string): PreparedJobDescription {
  const normalized = normalizeWhitespace(jobDescription);
  const hash = hashText(normalized.toLowerCase().replace(/\s+/g, ' '));
  const truncated = truncateText(normalized, MAX_JOB_DESCRIPTION_CHARS);
  return { hash, isTruncated: truncated.isTruncated, text: truncated.text };
}
