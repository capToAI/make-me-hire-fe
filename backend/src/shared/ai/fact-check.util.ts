/**
 * Code checks that AI-rewritten resume text adds no new facts. Shared by the tailor
 * fact guard and the summary / bullet refiners.
 *
 * Two kinds of facts are checked, because they are the ones an AI most often invents
 * and a recruiter is most likely to ask about:
 * - numbers (digits and English number words): "120", "1,200", "five";
 * - tool-like tokens: words with digits or symbols ("C++", "Node.js", "P&L", "ISO9001")
 *   and ALL-CAPS acronyms ("AWS", "KPIs"). Latin script only; plain capitalised words
 *   such as "Patient Care" are not checked.
 */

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

export interface AddedFact {
  kind: 'number' | 'term';
  value: string;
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
  (text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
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
 * left to the number check.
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

/**
 * True when a tool-like token already appears in the known text (lower-cased).
 * The plural of an acronym ("KPIs") is known when the singular ("KPI") is.
 */
export function isTokenKnown(token: string, knownLowerText: string): boolean {
  const lower = token.toLowerCase();
  if (knownLowerText.includes(lower)) {
    return true;
  }
  return /^[A-Z]{2,}s$/.test(token) && knownLowerText.includes(lower.slice(0, -1));
}

/**
 * The first number or tool-like token in `newText` that is not in `sourceText`,
 * or null when the new text adds none.
 */
export function findAddedFact(newText: string, sourceText: string): AddedFact | null {
  const allowedNumberSet = new Set(extractNumberList(sourceText));
  const newNumber = extractNumberList(newText).find((value) => !allowedNumberSet.has(value));
  if (newNumber !== undefined) {
    return { kind: 'number', value: newNumber };
  }
  const knownLowerText = (sourceText ?? '').toLowerCase();
  const newTerm = findSpecialTokenList(newText).find((token) => !isTokenKnown(token, knownLowerText));
  if (newTerm) {
    return { kind: 'term', value: newTerm };
  }
  return null;
}

/**
 * Keeps **bold** only on phrases that pass `isAllowed`, and at most `maxCount` of them.
 * Other bold markers are removed; the words stay.
 */
export function keepAllowedBold(
  text: string,
  isAllowed: (phrase: string) => boolean,
  maxCount: number,
): string {
  const OPEN = '\u0000';
  const CLOSE = '\u0001';
  let keptCount = 0;
  const marked = (text ?? '')
    .replace(/[\u0000\u0001]/g, '')
    .replace(/\*\*([^*]+?)\*\*/g, (_match, phrase: string) => {
      if (keptCount < maxCount && phrase.trim() && isAllowed(phrase)) {
        keptCount += 1;
        return `${OPEN}${phrase}${CLOSE}`;
      }
      return phrase;
    });
  // Any "**" left now is unbalanced: remove it, then restore the kept pairs.
  return marked.replace(/\*\*/g, '').replace(/\u0000/g, '**').replace(/\u0001/g, '**');
}

/** Words separated by spaces (scripts without spaces count as one word per run). */
export function countWords(text: string): number {
  return (text ?? '').split(/\s+/).filter(Boolean).length;
}
