import { findAddedFact, keepAllowedBold } from './fact-check.util';

describe('fact-check util', () => {
  describe('findAddedFact', () => {
    const SOURCE = 'Reduced invoice errors by 1,200 cases a year using SAP and Excel.';

    it('returns null when nothing new is added', () => {
      expect(findAddedFact('Cut invoice errors by 1200 cases each year with SAP and Excel.', SOURCE)).toBeNull();
    });

    it('finds a new number, in digits or words', () => {
      expect(findAddedFact('Reduced invoice errors by 35% using SAP.', SOURCE)).toEqual({ kind: 'number', value: '35' });
      expect(findAddedFact('Reduced invoice errors across three teams using SAP.', SOURCE)).toEqual({
        kind: 'number',
        value: '3',
      });
    });

    it('finds a new tool-like term', () => {
      expect(findAddedFact('Reduced invoice errors in SAP through ETL jobs.', SOURCE)).toEqual({
        kind: 'term',
        value: 'ETL',
      });
    });

    it('ignores scripts without Latin tool names', () => {
      expect(findAddedFact('ഇൻവോയ്സ് പിശകുകൾ കുറച്ചു', 'ഇൻവോയ്സ് പിശകുകൾ കുറച്ചു')).toBeNull();
    });
  });

  describe('keepAllowedBold', () => {
    it('keeps allowed bold up to the limit and removes the rest', () => {
      const result = keepAllowedBold('**A** and **B** and **C**', (phrase) => phrase !== 'B', 1);
      expect(result).toBe('**A** and B and C');
    });

    it('removes unbalanced markers', () => {
      expect(keepAllowedBold('Built **Leaflet** map **fast', () => true, 2)).toBe('Built **Leaflet** map fast');
    });
  });
});
