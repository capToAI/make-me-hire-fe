import { AtsAnalyzerTool } from '../agent/tools/ats-analyzer.tool';
import {
  JobRequirement,
  JobRequirements,
  RequirementResult,
  RequirementStatus,
} from '../models/job-requirements.interface';
import { ExperienceFacts } from '../utils/experience-calculator';
import { serializeResume } from '../utils/resume-serializer';
import { ScoreCalculatorService, ScoreInput } from './score-calculator.service';

/** A resume that earns full quality points (10/10). */
const FULL_QUALITY_RESUME = serializeResume({
  sectionOrder: ['b', 's', 'k', 'e'],
  sections: {
    b: { type: 'basic', data: { jobTitle: 'Accountant', email: 'a@x.com', phone: '1' } },
    s: { type: 'summary', data: { text: 'Accountant with 5 years.' } },
    k: { type: 'skills', data: { items: ['Tally'] } },
    e: {
      type: 'experience',
      data: {
        entries: [
          {
            id: 'e1',
            role: 'Accountant',
            bullets: [
              'Reconciled 300 vendor accounts every month with zero audit findings.',
              'Filed 48 GST returns on time for three client companies.',
            ],
          },
        ],
      },
    },
  },
});

const FACTS: ExperienceFacts = {
  highestLevel: 'mid',
  isApproximate: false,
  titleList: ['Accountant'],
  totalMonths: 60,
  totalYears: 5,
};

function req(id: string, overrides: Partial<JobRequirement> = {}): JobRequirement {
  return {
    aliasList: [],
    category: 'hard_skill',
    evidenceQuote: id,
    id,
    importance: 'must_have',
    name: `Skill ${id}`,
    ...overrides,
  };
}

function buildInput(
  requirementList: JobRequirement[],
  statusList: RequirementStatus[],
  extra: Partial<ScoreInput> = {},
): ScoreInput {
  const jobRequirements: JobRequirements = {
    companyName: null,
    isTruncated: false,
    jdHash: 'h',
    minYearsExperience: 3,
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
    facts: FACTS,
    jobRequirements,
    resultList,
    seniorityFit: 'match',
    serialized: FULL_QUALITY_RESUME,
    ...extra,
  };
}

describe('ScoreCalculatorService', () => {
  const calculator = new ScoreCalculatorService(new AtsAnalyzerTool());

  it('gives 100 when everything is met and the resume is complete', () => {
    const input = buildInput(
      [req('R1'), req('R2', { importance: 'nice_to_have' }), req('R3', { category: 'education' })],
      ['met', 'met', 'met'],
    );
    const result = calculator.calculate(input);

    expect(result.score).toBe(100);
    expect(result.rank).toBe('Excellent Match');
    expect(result.breakdown.capList).toEqual([]);
  });

  it('is deterministic: the same input always gives the same score', () => {
    const input = buildInput([req('R1'), req('R2'), req('R3')], ['met', 'partial', 'not_met']);
    const scoreList = [1, 2, 3].map(() => calculator.calculate(input).score);
    expect(new Set(scoreList).size).toBe(1);
  });

  it('re-spreads points of pillars with nothing to score', () => {
    // Only must-haves: no nice-to-have and no credential pillar.
    const result = calculator.calculate(buildInput([req('R1'), req('R2')], ['met', 'not_met']));
    const applicableKeyList = result.breakdown.pillarList.filter((p) => p.isApplicable).map((p) => p.key);

    expect(applicableKeyList).toEqual(['must_have', 'experience', 'quality']);
    // must 22.5/45 + experience 20/20 + quality 10/10 = 52.5 of 75 -> 70
    expect(result.score).toBe(70);
  });

  it('counts partial as half and soft skills at half weight', () => {
    const result = calculator.calculate(
      buildInput([req('R1'), req('R2', { category: 'soft_skill' })], ['partial', 'not_met']),
    );
    const mustPillar = result.breakdown.pillarList.find((p) => p.key === 'must_have')!;
    // (1 * 0.5 + 0.5 * 0) / 1.5 = 1/3 of 45 = 15
    expect(mustPillar.points).toBe(15);
  });

  it('caps the score at 69 when a must-have licence is missing', () => {
    const requirementList = [
      req('R1'),
      req('R2'),
      req('R3', { category: 'certification_license', name: 'RN Licence' }),
    ];
    const result = calculator.calculate(buildInput(requirementList, ['met', 'met', 'not_met']));

    expect(result.score).toBe(69);
    expect(result.breakdown.capList[0]).toContain('RN Licence');
  });

  it('caps the score at 54 when fewer than half of the must-haves are met', () => {
    const requirementList = [req('R1'), req('R2'), req('R3'), req('R4', { importance: 'nice_to_have' })];
    const result = calculator.calculate(buildInput(requirementList, ['met', 'not_met', 'not_met', 'met']));

    expect(result.score).toBeLessThanOrEqual(54);
    expect(result.breakdown.capList.join(' ')).toContain('fewer than half');
  });

  it('scores experience from years versus the minimum plus seniority fit', () => {
    const shortFacts = { ...FACTS, totalYears: 1.5 };
    const result = calculator.calculate(
      buildInput([req('R1')], ['met'], { facts: shortFacts, seniorityFit: 'below' }),
    );
    const experience = result.breakdown.pillarList.find((p) => p.key === 'experience')!;
    // 14 * (1.5 / 3) + 0 = 7
    expect(experience.points).toBe(7);
  });

  it('computes the real what-if impact of meeting one requirement', () => {
    const input = buildInput([req('R1'), req('R2'), req('R3'), req('R4')], ['met', 'met', 'met', 'not_met']);
    const current = calculator.calculate(input).score;
    const impact = calculator.calculateImpactIfMet(input, 'R4');
    const allMet = calculator.calculate(
      buildInput([req('R1'), req('R2'), req('R3'), req('R4')], ['met', 'met', 'met', 'met']),
    ).score;

    expect(impact).toBe(allMet - current);
    expect(impact).toBeGreaterThan(0);
  });

  it('builds the legacy skill/keyword lists by category, with partial as matched', () => {
    const requirementList = [
      req('R1', { name: 'Tally', category: 'tool' }),
      req('R2', { name: 'GST Filing', category: 'domain_knowledge' }),
      req('R3', { name: 'SAP', category: 'tool' }),
      req('R4', { name: 'Team Leadership', category: 'soft_skill' }),
    ];
    const result = calculator.calculate(buildInput(requirementList, ['met', 'partial', 'not_met', 'not_met']));

    expect(result.matchedSkills).toEqual(['Tally']);
    expect(result.missingSkills).toEqual(['SAP']);
    expect(result.matchedKeywords).toEqual(['GST Filing']);
    expect(result.missingKeywords).toEqual(['Team Leadership']);
  });
});
