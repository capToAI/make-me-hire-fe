import { containsWholePhrase, isQuoteInText, normalizeForMatch } from './text-match.util';

describe('text-match.util', () => {
  it('normalises punctuation, quotes, dashes and case', () => {
    expect(normalizeForMatch('  “Grew SALES” — by 20%!  ')).toBe('grew sales by 20');
  });

  it('keeps non-Latin scripts intact', () => {
    expect(normalizeForMatch('രോഗി പരിചരണം')).toBe('രോഗി പരിചരണം');
    expect(containsWholePhrase('ഞാൻ രോഗി പരിചരണം ചെയ്തു', 'രോഗി പരിചരണം')).toBe(true);
  });

  it('matches whole words only', () => {
    expect(containsWholePhrase('Advanced Excel skills', 'excel')).toBe(true);
    expect(containsWholePhrase('Excellent communicator', 'excel')).toBe(false);
  });

  it('accepts a quote with different punctuation, rejects one that is not there', () => {
    const line = 'Monitored vital signs for 20 ICU patients per shift.';
    expect(isQuoteInText(line, 'monitored vital-signs for 20 ICU patients')).toBe(true);
    expect(isQuoteInText(line, 'monitored 30 ICU patients')).toBe(false);
    expect(isQuoteInText(line, '.')).toBe(false);
  });
});
