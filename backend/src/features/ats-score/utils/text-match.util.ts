/**
 * Script-independent text matching used to verify AI output against source text.
 *
 * Normalisation keeps letters and digits of ANY script (Latin, Malayalam, Devanagari,
 * Arabic, ...) and turns everything else (punctuation, quotes, dashes, extra spaces)
 * into single spaces. This lets us check "is this quote really in the resume / JD?"
 * without failing on curly quotes, bullet symbols or line breaks.
 */

/**
 * Lower-cases, applies Unicode NFKC, and replaces every run of non letter/digit
 * characters with one space. Combining marks (\p{M}) are kept so scripts like
 * Malayalam stay intact.
 */
export function normalizeForMatch(text: string): string {
  return (text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * True when `phrase` appears in `text` as whole words (after normalisation).
 * "excel" is found in "advanced excel skills" but not in "excellent".
 */
export function containsWholePhrase(text: string, phrase: string): boolean {
  const normalizedPhrase = normalizeForMatch(phrase);
  if (!normalizedPhrase) {
    return false;
  }
  return ` ${normalizeForMatch(text)} `.includes(` ${normalizedPhrase} `);
}

/**
 * True when a quote returned by the AI really appears in the source text.
 * Quotes shorter than 2 characters after normalisation are never accepted.
 */
export function isQuoteInText(text: string, quote: string): boolean {
  const normalizedQuote = normalizeForMatch(quote);
  if (normalizedQuote.length < 2) {
    return false;
  }
  return containsWholePhrase(text, quote);
}
