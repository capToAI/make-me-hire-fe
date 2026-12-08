import {
  JobRequirement,
  JobRequirements,
  RequirementResult,
} from '../models/job-requirements.interface';
import {
  ExperienceFacts,
  SENIORITY_LEVEL_LIST,
  getExplicitTitleLevel,
} from './experience-calculator';
import { ResumeLine, SerializedResume } from './resume-serializer';
import { areSkillsEquivalent, isSkillCoveredByCandidate } from './skill-aliases';
import { containsWholePhrase, normalizeForMatch } from './text-match.util';

/**
 * Fact guard for tailor edits. The AI proposes a new text for one resume item; code
 * accepts it only if it adds no new facts. A rejected edit is dropped and the
 * original text stays.
 *
 *   G1 item       the item id exists and is editable (TITLE, SUM*, bullets)
 *   G2 numbers    no number that is not already in the original item
 *                 (summary: anywhere in the resume, plus the computed years)
 *   G3 unmet      no name/alias of a not_met requirement, unless confirmed or
 *                 already in the original item (main check; any script)
 *   G4 rejected   no skill the user rejected, unless already in the original item
 *   G5 company    no hiring company name, unless it is already in the resume
 *   G6 level      the headline does not claim a higher level than held
 *   G7 length     bullets 6-40 words, summary 10-100, headline 1-12 (+ char limits)
 *   G8 new term   no new token with digits/symbols or ALL-CAPS acronym that is not
 *                 in the resume or the confirmed skills (backup check, Latin script)
 */

export interface ProposedEdit {
  itemId: string;
  newText: string;
  reason: string;
  requirementIds: string[];
}

export type GuardRule =
  | 'company'
  | 'item'
  | 'length'
  | 'level'
  | 'new_term'
  | 'numbers'
  | 'rejected_skill'
  | 'unchanged'
  | 'unmet_requirement';

export interface GuardContext {
  confirmedSkillList: string[];
  facts: ExperienceFacts;
  jobRequirements: JobRequirements;
  rejectedSkillList: string[];
  resultList: RequirementResult[];
  serialized: SerializedResume;
}

/** Accepted: line + cleaned text are set. Rejected: rule + detail are set. */
export interface GuardVerdict {
  detail?: string;
  isAccepted: boolean;
  line?: ResumeLine;
  rule?: GuardRule;
  text?: string;
}

const EDITABLE_KINDS: ResumeLine['kind'][] = ['bullet', 'summary', 'title'];

const LENGTH_LIMITS: Record<'bullet' | 'summary' | 'title', { maxChars: number; maxWords: number; minWords: number }> = {
  bullet: { maxChars: 400, maxWords: 40, minWords: 6 },
  summary: { maxChars: 1000, maxWords: 100, minWords: 10 },
  title: { maxChars: 120, maxWords: 12, minWords: 1 },
};

/** English number words with their value. "one" is left out: it is mostly a pronoun. */
const NUMBER_WORD_VALUE: Record<string, string> = {
  billion: '1000000000',
  dozen: '12',
  eight: '8',
  eighty: '80',
  eleven: '11',
  fifty: '50',
  five: '5',
  forty: '40',
  four: '4',
  hundred: '100',
  million: '1000000',
  nine: '9',
  ninety: '90',
  seven: '7',
  seventy: '70',
  six: '6',
  sixty: '60',
  ten: '10',
  thirty: '30',
  thousand: '1000',
  three: '3',
  twelve: '12',
  twenty: '20',
  two: '2',
};

/** Tokens with symbols that are ordinary writing, not tools or facts. */
const ALLOWED_SYMBOL_TOKENS = new Set(['and/or', 'e.g', 'etc', 'i.e', 'n/a', 'vs', 'w/']);

/**
 * Checks one proposed edit. Returns the cleaned text when accepted.
 */
export function checkTailorEdit(edit: ProposedEdit, context: GuardContext): GuardVerdict {
  // G1: the item must exist and be editable.
  const line = context.serialized.lineById.get((edit.itemId ?? '').trim());
  if (!line || !line.isEditable || !EDITABLE_KINDS.includes(line.kind)) {
    return reject('item', `unknown or read-only item "${edit.itemId}"`);
  }
  const kind = line.kind as 'bullet' | 'summary' | 'title';
  const originalText = line.text;
  const text = cleanEditText(edit.newText, originalText, kind);

  if (!text || text === originalText) {
    return reject('unchanged', 'no change');
  }

  // G7: length.
  const limit = LENGTH_LIMITS[kind];
  const wordCount = countWords(text);
  const originalWordCount = countWords(originalText);
  if (
    wordCount < Math.min(limit.minWords, originalWordCount) ||
    wordCount > Math.max(limit.maxWords, originalWordCount) ||
    text.length > Math.max(limit.maxChars, originalText.length)
  ) {
    return reject('length', `${wordCount} words`);
  }

  // G2: numbers.
  const allowedNumberSet = new Set(extractNumberList(originalText));
  if (kind === 'summary') {
    context.serialized.lineList.forEach((l) => extractNumberList(l.text).forEach((n) => allowedNumberSet.add(n)));
    yearVariants(context.facts.totalYears).forEach((n) => allowedNumberSet.add(n));
  }
  const newNumber = extractNumberList(text).find((n) => !allowedNumberSet.has(n));
  if (newNumber !== undefined) {
    return reject('numbers', `new number ${newNumber}`);
  }

  // G3: not_met requirements must not be claimed.
  const statusById = new Map(context.resultList.map((r) => [r.requirementId, r.status]));
  for (const requirement of context.jobRequirements.requirementList) {
    if ((statusById.get(requirement.id) ?? 'not_met') !== 'not_met') {
      continue;
    }
    const nameList = requirementNameList(requirement);
    if (nameList.some((name) => isSkillCoveredByCandidate(name, context.confirmedSkillList))) {
      continue;
    }
    const claimedName = nameList.find(
      (name) => containsWholePhrase(text, name) && !containsWholePhrase(originalText, name),
    );
    if (claimedName) {
      return reject('unmet_requirement', `mentions unmet requirement ${requirement.id}`);
    }
  }

  // G4: rejected skills.
  const rejectedHit = context.rejectedSkillList.find(
    (skill) =>
      normalizeForMatch(skill).length >= 2 &&
      containsWholePhrase(text, skill) &&
      !containsWholePhrase(originalText, skill),
  );
  if (rejectedHit) {
    return reject('rejected_skill', 'mentions a rejected skill');
  }

  // G5: hiring company.
  const allResumeText = context.serialized.lineList.map((l) => l.text).join('\n');
  const companyName = (context.jobRequirements.companyName ?? '').trim();
  if (
    normalizeForMatch(companyName).length >= 2 &&
    containsWholePhrase(text, companyName) &&
    !containsWholePhrase(allResumeText, companyName)
  ) {
    return reject('company', 'mentions the hiring company');
  }

  // G6: headline level.
  if (kind === 'title' && isHeadlineLevelRaised(text, originalText, context)) {
    return reject('level', 'headline claims a higher level');
  }

  // G8: new special tokens (backup for G3; Latin script only).
  const knownText = `${allResumeText}\n${context.confirmedSkillList.join('\n')}`.toLowerCase();
  const newToken = findSpecialTokenList(text).find((token) => !isTokenKnown(token, knownText));
  if (newToken) {
    return reject('new_term', 'new tool or acronym');
  }

  return { isAccepted: true, line, text };
}

/**
 * True when a skill rename is a strict equivalent, or when both names are the name or an
 * alias of the same requirement. A rename never introduces a rejected skill.
 */
export function isSkillRenameAllowed(
  from: string,
  to: string,
  requirementId: string | null,
  context: Pick<GuardContext, 'jobRequirements' | 'rejectedSkillList'>,
): boolean {
  const fromText = (from ?? '').trim();
  const toText = (to ?? '').trim();
  if (!fromText || !toText || normalizeForMatch(fromText) === normalizeForMatch(toText)) {
    return false;
  }
  if (context.rejectedSkillList.some((skill) => areSkillsEquivalent(skill, toText))) {
    return false;
  }
  if (areSkillsEquivalent(fromText, toText)) {
    return true;
  }
  const requirement = context.jobRequirements.requirementList.find((r) => r.id === requirementId);
  if (!requirement) {
    return false;
  }
  const normalizedNameList = requirementNameList(requirement).map(normalizeForMatch);
  return (
    normalizedNameList.includes(normalizeForMatch(fromText)) &&
    normalizedNameList.includes(normalizeForMatch(toText))
  );
}

/**
 * Trims, collapses spaces, removes a leading bullet sign and wrapping quotes, and
 * removes **bold** when the original item has none.
 */
export function cleanEditText(text: string, originalText: string, kind: ResumeLine['kind']): string {
  let value = (text ?? '').replace(/\s+/g, ' ').trim();
  if (kind === 'bullet') {
    value = value.replace(/^[-•*·▪●]\s+/u, '');
  }
  const quoted = /^["“](.*)["”]$/u.exec(value);
  if (quoted) {
    value = quoted[1].trim();
  }
  if (!originalText.includes('**')) {
    value = value.replace(/\*\*/g, '');
  }
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Number values in a text, as canonical strings: digits ("1,200" -> "1200",
 * "2.50" -> "2.5") and English number words ("five" -> "5").
 */
export function extractNumberList(text: string): string[] {
  const valueList: string[] = [];
  for (const match of (text ?? '').matchAll(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu)) {
    const raw = match[0].replace(/,/g, '');
    const value = Number(raw);
    valueList.push(Number.isFinite(value) ? String(value) : raw);
  }
  normalizeForMatch(text)
    .split(' ')
    .forEach((word) => {
      if (NUMBER_WORD_VALUE[word]) {
        valueList.push(NUMBER_WORD_VALUE[word]);
      }
    });
  return valueList;
}

/**
 * Tokens that look like a tool, product or acronym: they contain a digit or a symbol
 * (C++, Node.js, ISO-9001, P&L) or are ALL CAPS ("AWS", "KPIs"). Plain numbers are
 * left to G2.
 */
export function findSpecialTokenList(text: string): string[] {
  return (text ?? '')
    .replace(/\*\*/g, '')
    .split(/[\s,;:()[\]{}"“”'‘’!?]+/u)
    .map((token) => token.replace(/^[-–—.]+|[-–—.]+$/gu, ''))
    .filter((token) => token.length > 0)
    .filter((token) => !/^[\p{Sc}]?\d[\d.,]*[%+]?[kKmMbB]?\+?$/u.test(token))
    .filter((token) => !ALLOWED_SYMBOL_TOKENS.has(token.toLowerCase()))
    .filter(
      (token) =>
        /^[A-Za-z0-9+#./&-]+$/.test(token) &&
        /[A-Za-z0-9]/.test(token) &&
        (/\d/.test(token) || /[+#./&]/.test(token) || /^[A-Z]{2,}s?$/.test(token)),
    );
}

function isTokenKnown(token: string, knownLowerText: string): boolean {
  const lower = token.toLowerCase();
  if (knownLowerText.includes(lower)) {
    return true;
  }
  // Plural of an acronym: "KPIs" is known when "KPI" is.
  return /^[A-Z]{2,}s$/.test(token) && knownLowerText.includes(lower.slice(0, -1));
}

/**
 * G6. Compares the level word of the headline's role part (before " | ") with the
 * highest level the candidate held. "No level word" is NOT treated as mid: a junior,
 * trainee or graduate headline must keep that word unless a job shows a higher level.
 */
function isHeadlineLevelRaised(text: string, originalText: string, context: GuardContext): boolean {
  const rolePart = (value: string): string => value.split('|')[0];
  const newLevel = getExplicitTitleLevel(rolePart(text));
  const originalLevel = getExplicitTitleLevel(rolePart(originalText));

  const levelIndex = (level: string): number =>
    SENIORITY_LEVEL_LIST.indexOf(level as (typeof SENIORITY_LEVEL_LIST)[number]);
  const midIndex = levelIndex('mid');

  let allowedIndex = levelIndex(originalLevel ?? 'mid');
  if (context.serialized.experienceEntryList.length > 0) {
    allowedIndex = Math.max(allowedIndex, levelIndex(context.facts.highestLevel));
  }

  if (newLevel !== null) {
    return levelIndex(newLevel) > allowedIndex;
  }
  // No level word in the new headline: only fine when the candidate is mid level or above.
  return allowedIndex < midIndex;
}

function requirementNameList(requirement: JobRequirement): string[] {
  return [requirement.name, ...requirement.aliasList].filter(
    (name) => normalizeForMatch(name).length >= 2,
  );
}

function yearVariants(totalYears: number | null): string[] {
  if (totalYears === null || totalYears <= 0) {
    return [];
  }
  return Array.from(
    new Set([String(totalYears), String(Math.floor(totalYears)), String(Math.round(totalYears))]),
  );
}

function countWords(text: string): number {
  return (text ?? '').split(/\s+/).filter(Boolean).length;
}

function reject(rule: GuardRule, detail: string): GuardVerdict {
  return { detail, isAccepted: false, rule };
}
