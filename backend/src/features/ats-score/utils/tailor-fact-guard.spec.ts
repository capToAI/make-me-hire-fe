import {
  JobRequirement,
  JobRequirements,
  RequirementResult,
  RequirementStatus,
} from '../models/job-requirements.interface';
import { computeExperienceFacts } from './experience-calculator';
import { serializeResume } from './resume-serializer';
import {
  GuardContext,
  checkTailorEdit,
  extractNumberList,
  findSpecialTokenList,
  isSkillRenameAllowed,
} from './tailor-fact-guard';

const NOW = new Date('2026-06-01');

const ACCOUNTANT_RESUME = {
  sectionOrder: ['b', 's', 'k', 'e'],
  sections: {
    b: { type: 'basic', data: { name: 'Asha', jobTitle: 'Accountant' } },
    s: {
      type: 'summary',
      data: { text: 'Accountant with 5 years of experience in accounts payable and GST filing.' },
    },
    k: { type: 'skills', data: { items: ['Tally', 'MS Excel'] } },
    e: {
      type: 'experience',
      data: {
        entries: [
          {
            id: 'e1',
            role: 'Accountant',
            company: 'Acme Traders',
            start: 'Jan 2021',
            current: true,
            bullets: [
              'Processed vendor invoices and payments for 120 suppliers every month.',
              'Prepared monthly GST returns and reconciled input tax credit.',
            ],
          },
        ],
      },
    },
  },
};

function req(id: string, name: string, overrides: Partial<JobRequirement> = {}): JobRequirement {
  return {
    aliasList: [],
    category: 'tool',
    evidenceQuote: name,
    id,
    importance: 'must_have',
    name,
    ...overrides,
  };
}

const REQUIREMENT_LIST: JobRequirement[] = [
  req('R1', 'Tally'),
  req('R2', 'SAP', { aliasList: ['SAP ERP'] }),
  req('R3', 'GST Filing', { category: 'domain_knowledge' }),
  req('R4', 'Microsoft Excel', { aliasList: ['MS Excel', 'Excel'], importance: 'nice_to_have' }),
];
const STATUS_LIST: RequirementStatus[] = ['met', 'not_met', 'met', 'met'];

function buildContext(
  resumeData: Record<string, any> = ACCOUNTANT_RESUME,
  overrides: Partial<GuardContext> = {},
  requirementList: JobRequirement[] = REQUIREMENT_LIST,
  statusList: RequirementStatus[] = STATUS_LIST,
): GuardContext {
  const serialized = serializeResume(resumeData);
  const jobRequirements: JobRequirements = {
    companyName: 'Zenith Retail',
    isTruncated: false,
    jdHash: 'h',
    minYearsExperience: null,
    promptVersion: 'v',
    requirementList,
    roleTitle: 'Accountant',
    seniority: 'mid',
  };
  const resultList: RequirementResult[] = requirementList.map((r, i) => ({
    evidenceList: [],
    note: '',
    requirementId: r.id,
    source: 'ai',
    status: statusList[i],
  }));
  return {
    confirmedSkillList: [],
    facts: computeExperienceFacts(serialized.experienceEntryList, NOW),
    jobRequirements,
    rejectedSkillList: [],
    resultList,
    serialized,
    ...overrides,
  };
}

function check(itemId: string, newText: string, context = buildContext()) {
  return checkTailorEdit({ itemId, newText, reason: '', requirementIds: [] }, context);
}

describe('tailor fact guard', () => {
  it('accepts an honest rewrite and returns the cleaned text', () => {
    const verdict = check(
      'EXP1.B1',
      '- **Managed** invoice processing and payments for 120 suppliers every month with accurate records.',
    );
    expect(verdict.isAccepted).toBe(true);
    // Leading bullet sign and bold (not used in the original) are removed.
    expect(verdict.text).toBe(
      'Managed invoice processing and payments for 120 suppliers every month with accurate records.',
    );
  });

  describe('G1 item', () => {
    it.each(['EXP9.B1', 'EXP1', 'SK1', 'EDU1'])('rejects unknown or read-only item %s', (itemId) => {
      expect(check(itemId, 'Some new text that is long enough to pass the length check.').rule).toBe('item');
    });

    it('marks an identical text as unchanged', () => {
      expect(check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month.').rule).toBe(
        'unchanged',
      );
    });
  });

  describe('G2 numbers', () => {
    it('rejects a changed number', () => {
      expect(check('EXP1.B1', 'Processed vendor invoices and payments for 150 suppliers every month.').rule).toBe(
        'numbers',
      );
    });

    it('rejects a new number written as a word', () => {
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers across five regions monthly.').rule,
      ).toBe('numbers');
    });

    it('lets the summary use numbers from anywhere in the resume and the computed years', () => {
      const verdict = check(
        'SUM',
        'Accountant with 5+ years of experience processing payments for 120 suppliers and preparing GST returns.',
      );
      expect(verdict.isAccepted).toBe(true);
    });

    it('lets the summary state computed years only as whole years rounded down', () => {
      const base = buildContext();
      const context = { ...base, facts: { ...base.facts, totalYears: 6.8 } };
      const summaryWith = (years: string) =>
        `Accountant with ${years} years of experience processing payments for 120 suppliers and preparing GST returns.`;

      expect(check('SUM', summaryWith('6+'), context).isAccepted).toBe(true);
      expect(check('SUM', summaryWith('6.8'), context).rule).toBe('numbers');
      expect(check('SUM', summaryWith('7'), context).rule).toBe('numbers');
    });

    it('rejects a bullet that drops a number or writes it as a word', () => {
      const resume = JSON.parse(JSON.stringify(ACCOUNTANT_RESUME));
      resume.sections.e.data.entries[0].bullets[1] = 'Did monthly bank reconciliation for 6 bank accounts.';
      const context = buildContext(resume);

      expect(
        check('EXP1.B2', 'Performed monthly bank reconciliation for six bank accounts with accurate records.', context).rule,
      ).toBe('number_lost');
      expect(
        check('EXP1.B1', 'Processed vendor invoices and supplier payments every month with accurate records.').rule,
      ).toBe('number_lost');
      expect(
        check('EXP1.B2', 'Performed monthly bank reconciliation for 6 bank accounts with accurate records.', context)
          .isAccepted,
      ).toBe(true);
    });

    it('reads digits and number words as canonical values', () => {
      expect(extractNumberList('1,200 invoices, 2.50 hours and five teams')).toEqual(['1200', '2.5', '5']);
    });
  });

  describe('G3 unmet requirements', () => {
    it('rejects a not_met requirement the candidate did not confirm', () => {
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month in SAP.').rule,
      ).toBe('unmet_requirement');
    });

    it('also catches an alias of the requirement', () => {
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month in SAP ERP.').rule,
      ).toBe('unmet_requirement');
    });

    it('allows it once the candidate confirmed the skill', () => {
      const context = buildContext(ACCOUNTANT_RESUME, { confirmedSkillList: ['SAP'] });
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month in SAP.', context)
          .isAccepted,
      ).toBe(true);
    });

    it('works for Malayalam text', () => {
      const resume = {
        sectionOrder: ['e'],
        sections: {
          e: {
            type: 'experience',
            data: {
              entries: [
                {
                  id: 'm1',
                  role: 'അക്കൗണ്ടന്റ്',
                  bullets: ['എല്ലാ മാസവും വിതരണക്കാരുടെ ഇൻവോയ്സുകൾ പരിശോധിച്ച് പണമടച്ചു'],
                },
              ],
            },
          },
        },
      };
      const context = buildContext(
        resume,
        {},
        [req('R1', 'ജിഎസ്ടി റിട്ടേൺ', { category: 'domain_knowledge' })],
        ['not_met'],
      );

      expect(
        check('EXP1.B1', 'എല്ലാ മാസവും വിതരണക്കാരുടെ ഇൻവോയ്സുകൾ പരിശോധിച്ച് പണമടച്ചു, ജിഎസ്ടി റിട്ടേൺ ഫയൽ ചെയ്തു', context)
          .rule,
      ).toBe('unmet_requirement');
      expect(
        check('EXP1.B1', 'എല്ലാ മാസവും വിതരണക്കാരുടെ ഇൻവോയ്സുകൾ കൃത്യമായി പരിശോധിച്ച് പണമടച്ചു', context).isAccepted,
      ).toBe(true);
    });
  });

  it('G4 rejects a skill the user rejected', () => {
    const context = buildContext(ACCOUNTANT_RESUME, { rejectedSkillList: ['Power BI'] });
    expect(
      check('EXP1.B2', 'Prepared monthly GST returns, reconciled input tax credit and built Power BI views.', context)
        .rule,
    ).toBe('rejected_skill');
  });

  it('G5 rejects the hiring company name', () => {
    expect(
      check('EXP1.B2', 'Prepared monthly GST returns and reconciled input tax credit, as Zenith Retail needs.').rule,
    ).toBe('company');
  });

  describe('G6 headline level', () => {
    it('rejects a higher level than the candidate held', () => {
      expect(check('TITLE', 'Senior Accountant').rule).toBe('level');
    });

    it('accepts the same level with real strengths', () => {
      expect(check('TITLE', 'Accountant | GST Filing & Tally').isAccepted).toBe(true);
    });

    it('does not read "Lead" in the strengths part as a level', () => {
      const resume = {
        sectionOrder: ['b', 'k'],
        sections: {
          b: { type: 'basic', data: { jobTitle: 'Sales Executive' } },
          k: { type: 'skills', data: { items: ['CRM'] } },
        },
      };
      expect(check('TITLE', 'Sales Executive | Lead Generation & CRM', buildContext(resume)).isAccepted).toBe(true);
    });

    it('keeps a fresher graduate from becoming an engineer', () => {
      const resume = {
        sectionOrder: ['b', 'k'],
        sections: {
          b: { type: 'basic', data: { jobTitle: 'Computer Science Graduate' } },
          k: { type: 'skills', data: { items: ['Python', 'SQL'] } },
        },
      };
      const context = buildContext(resume);
      expect(check('TITLE', 'Software Engineer', context).rule).toBe('level');
      expect(check('TITLE', 'Computer Science Graduate | Python & SQL', context).isAccepted).toBe(true);
    });

    it('keeps "Junior" when no job shows a higher level', () => {
      const resume = {
        sectionOrder: ['b', 'e'],
        sections: {
          b: { type: 'basic', data: { jobTitle: 'Junior Accountant' } },
          e: {
            type: 'experience',
            data: { entries: [{ id: 'j1', role: 'Junior Accountant', start: 'Jan 2025', current: true, bullets: [] }] },
          },
        },
      };
      expect(check('TITLE', 'Accountant', buildContext(resume)).rule).toBe('level');
    });
  });

  describe('G7 length', () => {
    it('rejects a bullet that is too short', () => {
      expect(check('EXP1.B1', 'Processed 120 supplier invoices.').rule).toBe('length');
    });

    it('rejects a bullet that is too long', () => {
      const longText = `Processed vendor invoices and payments for 120 suppliers every month ${'with care '.repeat(20)}`;
      expect(check('EXP1.B1', longText).rule).toBe('length');
    });
  });

  describe('G8 new terms', () => {
    it('rejects a new acronym that is not in the resume', () => {
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month, tracking KPIs.').rule,
      ).toBe('new_term');
    });

    it('rejects a new tool name with digits or symbols', () => {
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month in Zoho-Books2.').rule,
      ).toBe('numbers');
      expect(
        check('EXP1.B1', 'Processed vendor invoices and payments for 120 suppliers every month using Node.js.').rule,
      ).toBe('new_term');
    });

    it('finds only tool-like tokens', () => {
      expect(findSpecialTokenList('Built **C++** and Node.js apps, e.g. for P&L; grew 20% to $2M & more')).toEqual([
        'C++',
        'Node.js',
        'P&L',
      ]);
    });
  });

  describe('skill renames', () => {
    const context = buildContext();

    it('allows a rename between names of the same requirement', () => {
      expect(isSkillRenameAllowed('MS Excel', 'Microsoft Excel', 'R4', context)).toBe(true);
    });

    it('allows a strict equivalent without a requirement', () => {
      expect(isSkillRenameAllowed('Postgres', 'PostgreSQL', null, context)).toBe(true);
    });

    it('refuses to turn one product into another', () => {
      expect(isSkillRenameAllowed('Tally', 'SAP', 'R2', context)).toBe(false);
    });

    it('refuses a rename to a rejected skill', () => {
      const rejectedContext = buildContext(ACCOUNTANT_RESUME, { rejectedSkillList: ['Microsoft Excel'] });
      expect(isSkillRenameAllowed('MS Excel', 'Microsoft Excel', 'R4', rejectedContext)).toBe(false);
    });
  });
});
