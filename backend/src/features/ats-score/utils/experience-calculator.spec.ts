import { computeExperienceFacts, getTitleLevel, parseResumeDate, wholeYears } from './experience-calculator';

const NOW = new Date(2025, 5, 15); // June 2025

describe('experience-calculator', () => {
  describe('parseResumeDate', () => {
    it.each([
      ['Jan 2022', 2022 * 12 + 0],
      ['January 2022', 2022 * 12 + 0],
      ['Sept. 2021', 2021 * 12 + 8],
      ['July 2025', 2025 * 12 + 6],
      ['03/2020', 2020 * 12 + 2],
      ['3-2020', 2020 * 12 + 2],
      ['2020-03', 2020 * 12 + 2],
    ])('parses "%s"', (text, monthIndex) => {
      expect(parseResumeDate(text, NOW)).toEqual({ isApproximate: false, monthIndex });
    });

    it('treats a year alone as mid-year and approximate', () => {
      expect(parseResumeDate('2019', NOW)).toEqual({ isApproximate: true, monthIndex: 2019 * 12 + 5 });
    });

    it.each(['Present', 'current', 'Till date', 'Ongoing'])('reads "%s" as present', (text) => {
      expect(parseResumeDate(text, NOW)).toBe('present');
    });

    it.each(['', 'soon', '13/2020', 'Foo 2020', '1800'])('returns null for "%s"', (text) => {
      expect(parseResumeDate(text, NOW)).toBeNull();
    });
  });

  describe('computeExperienceFacts', () => {
    it('counts overlapping jobs once and includes current jobs up to now', () => {
      const facts = computeExperienceFacts(
        [
          { role: 'Accountant', start: 'Jan 2020', end: 'Dec 2021' }, // 24 months
          { role: 'Freelance Bookkeeper', start: 'Jun 2021', end: 'Mar 2022' }, // overlaps; adds Jan-Mar 2022
          { role: 'Senior Accountant', start: 'Jan 2024', current: true }, // Jan 2024 - Jun 2025 = 18
        ],
        NOW,
      );

      expect(facts.totalMonths).toBe(24 + 3 + 18);
      expect(facts.totalYears).toBe(3.8);
      expect(facts.isApproximate).toBe(false);
      expect(facts.highestLevel).toBe('senior');
      expect(facts.titleList).toEqual(['Accountant', 'Freelance Bookkeeper', 'Senior Accountant']);
    });

    it('flags unreadable dates as approximate and skips that job', () => {
      const facts = computeExperienceFacts(
        [
          { role: 'Driver', start: 'Jan 2023', end: 'Dec 2023' },
          { role: 'Helper', start: 'some time', end: 'later' },
        ],
        NOW,
      );

      expect(facts.totalMonths).toBe(12);
      expect(facts.isApproximate).toBe(true);
    });

    it('returns null years when no job has readable dates', () => {
      const facts = computeExperienceFacts([{ role: 'Teacher' }], NOW);
      expect(facts.totalYears).toBeNull();
      expect(facts.highestLevel).toBe('mid');
    });
  });

  describe('getTitleLevel', () => {
    it.each([
      ['Nursing Intern', 'intern'],
      ['Junior Accountant', 'junior'],
      ['Staff Nurse', 'mid'],
      ['Sr. Sales Executive', 'senior'],
      ['Team Leader - Customer Support', 'lead'],
      ['Assistant Manager', 'lead'],
      ['Store Manager', 'manager'],
      ['Head Nurse', 'manager'],
      ['Associate Director', 'manager'],
      ['VP Sales', 'vp'],
      ['CFO', 'chief'],
    ])('"%s" is %s', (title, level) => {
      expect(getTitleLevel(title)).toBe(level);
    });
  });
});

describe('wholeYears', () => {
  it('rounds down and hides unknown or under-one-year values', () => {
    expect(wholeYears(5.8)).toBe(5);
    expect(wholeYears(5)).toBe(5);
    expect(wholeYears(0.7)).toBeNull();
    expect(wholeYears(null)).toBeNull();
  });
});
