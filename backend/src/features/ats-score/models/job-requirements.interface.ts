/**
 * Types for requirement-based ATS scoring.
 *
 * Flow: the JD parser turns a job description into JobRequirements; the assessor
 * judges each requirement against the resume (RequirementResult, with quoted
 * evidence); the score calculator turns those results into a score in code.
 */

export const REQUIREMENT_CATEGORY_LIST = [
  'hard_skill',
  'tool',
  'certification_license',
  'education',
  'domain_knowledge',
  'soft_skill',
  'language',
  'responsibility',
] as const;

export type RequirementCategory = (typeof REQUIREMENT_CATEGORY_LIST)[number];

export const REQUIREMENT_IMPORTANCE_LIST = ['must_have', 'nice_to_have'] as const;

export type RequirementImportance = (typeof REQUIREMENT_IMPORTANCE_LIST)[number];

export const JOB_SENIORITY_LIST = [
  'intern',
  'entry',
  'mid',
  'senior',
  'lead',
  'manager',
  'director',
  'executive',
  'unspecified',
] as const;

export type JobSeniority = (typeof JOB_SENIORITY_LIST)[number];

/** Categories shown to the user as "skills"; all others are shown as "keywords". */
export const SKILL_CATEGORY_LIST: readonly RequirementCategory[] = [
  'hard_skill',
  'tool',
  'certification_license',
  'language',
];

/** Categories scored in the Credentials pillar instead of the coverage pillars. */
export const CREDENTIAL_CATEGORY_LIST: readonly RequirementCategory[] = [
  'education',
  'certification_license',
];

export interface JobRequirement {
  /** Other common names for exactly the same thing (acronym, full form). */
  aliasList: string[];
  category: RequirementCategory;
  /** Exact text from the job description that states this requirement. */
  evidenceQuote: string;
  /** Assigned in code: R1, R2, ... */
  id: string;
  importance: RequirementImportance;
  name: string;
}

export interface JobRequirements {
  companyName: string | null;
  /** sha256 of the normalised job description (see prepareJobDescription). */
  jdHash: string;
  /** True when the job description was cut to the length limit before parsing. */
  isTruncated: boolean;
  minYearsExperience: number | null;
  promptVersion: string;
  requirementList: JobRequirement[];
  roleTitle: string | null;
  seniority: JobSeniority;
}

export type RequirementStatus = 'met' | 'partial' | 'not_met';

export interface RequirementEvidence {
  /** Id of the resume line, e.g. "EXP1.B2" (see resume-serializer). */
  lineId: string;
  /** Exact text from that line. Verified in code. */
  quote: string;
}

export interface RequirementResult {
  evidenceList: RequirementEvidence[];
  note: string;
  requirementId: string;
  /** 'ai' = judged by the assessor; 'skill_match' = matched in code to a listed skill. */
  source: 'ai' | 'skill_match';
  status: RequirementStatus;
}

export type SeniorityFit = 'below' | 'match' | 'above' | 'unclear';

export interface RequirementAssessment {
  improvementList: string[];
  model: string;
  promptVersion: string;
  recommendationList: string[];
  resultList: RequirementResult[];
  seniorityFit: SeniorityFit;
  seniorityReason: string;
  strengthList: string[];
  summary: string;
}

export type ScorePillarKey = 'credentials' | 'experience' | 'must_have' | 'nice_to_have' | 'quality';

export interface ScorePillar {
  /** False when the job has nothing to score in this pillar; its points are re-spread. */
  isApplicable: boolean;
  key: ScorePillarKey;
  label: string;
  maxPoints: number;
  /** Points earned out of maxPoints (before re-weighting and caps). */
  points: number;
}

export interface ScoreBreakdown {
  /** Plain-language reasons a cap lowered the score, if any. */
  capList: string[];
  pillarList: ScorePillar[];
  /** Version of the formula; stored with each evaluation. */
  scoringVersion: string;
  /**
   * Seniority fit used for the experience pillar. Stored so a saved evaluation can be
   * reused as the tailoring baseline and rescored with the same input.
   */
  seniorityFit: SeniorityFit;
  total: number;
}
