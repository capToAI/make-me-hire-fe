import { Injectable } from '@nestjs/common';

import { AtsAnalyzerTool } from '../agent/tools/ats-analyzer.tool';
import {
  CREDENTIAL_CATEGORY_LIST,
  JobRequirement,
  JobRequirements,
  RequirementResult,
  RequirementStatus,
  SKILL_CATEGORY_LIST,
  ScoreBreakdown,
  ScorePillar,
  SeniorityFit,
} from '../models/job-requirements.interface';
import { ExperienceFacts } from '../utils/experience-calculator';
import { SerializedResume } from '../utils/resume-serializer';

/** Version of the scoring formula below. Stored with each evaluation. */
export const SCORING_VERSION = '2';

const STATUS_VALUE: Record<RequirementStatus, number> = {
  met: 1,
  not_met: 0,
  partial: 0.5,
};

/** Caps (see Appendix B of the plan). */
const CAP_MISSING_MUST_HAVE_CREDENTIAL = 69;
const CAP_LOW_MUST_HAVE_COVERAGE = 54;
const LOW_MUST_HAVE_COVERAGE_RATIO = 0.5;

export interface ScoreInput {
  facts: ExperienceFacts;
  jobRequirements: JobRequirements;
  resultList: RequirementResult[];
  seniorityFit: SeniorityFit;
  serialized: SerializedResume;
}

export interface ScoreResult {
  breakdown: ScoreBreakdown;
  matchedKeywords: string[];
  matchedSkills: string[];
  missingKeywords: string[];
  missingSkills: string[];
  rank: ReturnType<AtsAnalyzerTool['getRankFromScore']>;
  score: number;
}

/**
 * Computes the ATS score from per-requirement results. Pure code: same input, same
 * score, every time. The AI never does arithmetic.
 *
 * Pillars (points): must-have coverage 45, nice-to-have coverage 15, experience fit 20,
 * credentials 10, resume quality 10. A pillar with nothing to score (e.g. no
 * nice-to-haves in the JD) is not applicable and its points are spread over the rest.
 */
@Injectable()
export class ScoreCalculatorService {
  constructor(private readonly analyzerTool: AtsAnalyzerTool) {}

  /**
   * Full score, rank, pillar breakdown and the legacy matched/missing lists.
   */
  calculate(input: ScoreInput): ScoreResult {
    const statusById = new Map(input.resultList.map((r) => [r.requirementId, r.status]));
    const requirementList = input.jobRequirements.requirementList;
    const statusOf = (requirement: JobRequirement): RequirementStatus =>
      statusById.get(requirement.id) ?? 'not_met';

    const coverageList = requirementList.filter((r) => !CREDENTIAL_CATEGORY_LIST.includes(r.category));
    const mustHaveList = coverageList.filter((r) => r.importance === 'must_have');
    const niceToHaveList = coverageList.filter((r) => r.importance === 'nice_to_have');
    const credentialList = requirementList.filter((r) => CREDENTIAL_CATEGORY_LIST.includes(r.category));

    const mustHaveRatio = this.weightedCoverage(mustHaveList, statusOf);
    const niceToHaveRatio = this.weightedCoverage(niceToHaveList, statusOf);
    const credentialRatio = this.weightedCoverage(credentialList, statusOf, (r) =>
      r.importance === 'must_have' ? 1 : 0.5,
    );

    const pillarList: ScorePillar[] = [
      this.pillar('must_have', 'Must-have requirements', 45, mustHaveRatio),
      this.pillar('nice_to_have', 'Nice-to-have requirements', 15, niceToHaveRatio),
      this.pillar('experience', 'Experience fit', 20, this.experienceRatio(input)),
      this.pillar('credentials', 'Education & certifications', 10, credentialRatio),
      this.pillar('quality', 'Resume quality', 10, this.qualityRatio(input.serialized)),
    ];

    const applicableList = pillarList.filter((p) => p.isApplicable);
    const earned = applicableList.reduce((sum, p) => sum + p.points, 0);
    const possible = applicableList.reduce((sum, p) => sum + p.maxPoints, 0);
    let total = possible > 0 ? Math.round((earned / possible) * 100) : 0;

    const capList: string[] = [];
    const missingMustHaveCredential = credentialList.find(
      (r) =>
        r.category === 'certification_license' &&
        r.importance === 'must_have' &&
        statusOf(r) === 'not_met',
    );
    if (missingMustHaveCredential && total > CAP_MISSING_MUST_HAVE_CREDENTIAL) {
      total = CAP_MISSING_MUST_HAVE_CREDENTIAL;
      capList.push(
        `Capped at ${CAP_MISSING_MUST_HAVE_CREDENTIAL}: the required "${missingMustHaveCredential.name}" was not found in your resume.`,
      );
    }
    if (
      mustHaveRatio !== null &&
      mustHaveRatio < LOW_MUST_HAVE_COVERAGE_RATIO &&
      total > CAP_LOW_MUST_HAVE_COVERAGE
    ) {
      total = CAP_LOW_MUST_HAVE_COVERAGE;
      capList.push(
        `Capped at ${CAP_LOW_MUST_HAVE_COVERAGE}: fewer than half of the must-have requirements were found in your resume.`,
      );
    }

    total = Math.max(0, Math.min(100, total));
    const lists = this.buildLegacyLists(requirementList, statusOf);

    return {
      ...lists,
      breakdown: {
        capList,
        pillarList,
        scoringVersion: SCORING_VERSION,
        seniorityFit: input.seniorityFit,
        total,
      },
      rank: this.analyzerTool.getRankFromScore(total),
      score: total,
    };
  }

  /**
   * Real "what-if" impact of one requirement: the score if it were met, minus the
   * current score. Used to show how much confirming a skill would help.
   */
  calculateImpactIfMet(input: ScoreInput, requirementId: string): number {
    const current = this.calculate(input).score;
    const resultList = input.resultList.some((r) => r.requirementId === requirementId)
      ? input.resultList.map((r) =>
          r.requirementId === requirementId ? { ...r, status: 'met' as const } : r,
        )
      : [
          ...input.resultList,
          {
            evidenceList: [],
            note: '',
            requirementId,
            source: 'ai' as const,
            status: 'met' as const,
          },
        ];
    return Math.max(0, this.calculate({ ...input, resultList }).score - current);
  }

  /**
   * Weighted share of requirements met (met 1, partial 0.5). Soft skills count half,
   * because resumes rarely prove them. Null when the list is empty.
   */
  private weightedCoverage(
    requirementList: JobRequirement[],
    statusOf: (r: JobRequirement) => RequirementStatus,
    weightOf: (r: JobRequirement) => number = (r) => (r.category === 'soft_skill' ? 0.5 : 1),
  ): number | null {
    if (requirementList.length === 0) {
      return null;
    }
    const totalWeight = requirementList.reduce((sum, r) => sum + weightOf(r), 0);
    const earnedWeight = requirementList.reduce(
      (sum, r) => sum + weightOf(r) * STATUS_VALUE[statusOf(r)],
      0,
    );
    return totalWeight > 0 ? earnedWeight / totalWeight : null;
  }

  /**
   * Experience fit as a 0-1 ratio of its 20 points.
   * With a minimum: 14 points for years (capped at the minimum) + 6 for seniority.
   * Without a minimum: match/above 20, unclear 14, below 10. Unknown years: 10.
   */
  private experienceRatio(input: ScoreInput): number {
    const minYears = input.jobRequirements.minYearsExperience;
    const years = input.facts.totalYears;
    const fitPoints: Record<SeniorityFit, number> = { above: 6, below: 0, match: 6, unclear: 3 };

    if (minYears !== null && minYears > 0) {
      if (years === null) {
        return 10 / 20;
      }
      const yearPoints = 14 * Math.min(1, years / minYears);
      return (yearPoints + fitPoints[input.seniorityFit]) / 20;
    }

    const noMinimumPoints: Record<SeniorityFit, number> = { above: 20, below: 10, match: 20, unclear: 14 };
    return noMinimumPoints[input.seniorityFit] / 20;
  }

  /**
   * Resume quality measured in code (0-1 of its 10 points):
   * bullets with a number 4, bullets 8-35 words 2, summary 1, email + phone 1,
   * skills list 1, no repeated opening verb within one entry 1.
   */
  private qualityRatio(serialized: SerializedResume): number {
    const bulletList = serialized.lineList.filter((line) => line.kind === 'bullet');
    const hasSummary = serialized.lineList.some((line) => line.kind === 'summary');
    const hasSkills = serialized.lineList.some((line) => line.kind === 'skills');

    let points = 0;
    if (bulletList.length > 0) {
      const numberShare = bulletList.filter((line) => /\p{N}/u.test(line.text)).length / bulletList.length;
      const lengthShare =
        bulletList.filter((line) => {
          const wordCount = line.text.split(/\s+/).filter(Boolean).length;
          return wordCount >= 8 && wordCount <= 35;
        }).length / bulletList.length;
      points += 4 * numberShare + 2 * lengthShare;
      points += this.hasRepeatedOpeningVerb(bulletList) ? 0 : 1;
    }
    points += hasSummary ? 1 : 0;
    points += serialized.hasEmail && serialized.hasPhone ? 1 : 0;
    points += hasSkills ? 1 : 0;
    return points / 10;
  }

  /**
   * True when two bullets of the same entry start with the same word.
   */
  private hasRepeatedOpeningVerb(bulletList: SerializedResume['lineList']): boolean {
    const seenByEntry = new Map<string, Set<string>>();
    for (const line of bulletList) {
      const entryKey = line.id.split('.')[0];
      const firstWord = line.text.split(/\s+/)[0]?.toLowerCase().replace(/[^\p{L}]/gu, '');
      if (!firstWord) {
        continue;
      }
      const seen = seenByEntry.get(entryKey) ?? new Set<string>();
      if (seen.has(firstWord)) {
        return true;
      }
      seen.add(firstWord);
      seenByEntry.set(entryKey, seen);
    }
    return false;
  }

  private pillar(
    key: ScorePillar['key'],
    label: string,
    maxPoints: number,
    ratio: number | null,
  ): ScorePillar {
    return {
      isApplicable: ratio !== null,
      key,
      label,
      maxPoints,
      points: ratio === null ? 0 : Math.round(maxPoints * ratio * 10) / 10,
    };
  }

  /**
   * The four lists the API has always returned. Skills = hard skills, tools,
   * certifications/licences, languages; keywords = everything else. "partial"
   * counts as matched (the candidate has it, with weaker evidence).
   */
  private buildLegacyLists(
    requirementList: JobRequirement[],
    statusOf: (r: JobRequirement) => RequirementStatus,
  ): Pick<ScoreResult, 'matchedKeywords' | 'matchedSkills' | 'missingKeywords' | 'missingSkills'> {
    const lists = { matchedKeywords: [] as string[], matchedSkills: [] as string[], missingKeywords: [] as string[], missingSkills: [] as string[] };
    requirementList.forEach((requirement) => {
      const isSkill = SKILL_CATEGORY_LIST.includes(requirement.category);
      const isMatched = statusOf(requirement) !== 'not_met';
      if (isSkill) {
        (isMatched ? lists.matchedSkills : lists.missingSkills).push(requirement.name);
      } else {
        (isMatched ? lists.matchedKeywords : lists.missingKeywords).push(requirement.name);
      }
    });
    return lists;
  }
}
