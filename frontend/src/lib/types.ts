export type SectionType =
  | "basic"
  | "summary"
  | "skills"
  | "experience"
  | "projects"
  | "education"
  | "certifications"
  | "languages"
  | "custom";

export interface BasicData {
  name: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;
  website?: string;
}

export interface SummaryData {
  text: string;
}

export interface SkillsData {
  categoryLabel?: string;
  items: string[];
}

export interface ExperienceEntry {
  id: string;
  company: string;
  role: string;
  start: string;
  end: string;
  current: boolean;
  bullets: string[];
}

export interface ExperienceData {
  entries: ExperienceEntry[];
}

export interface ProjectEntry {
  id: string;
  name: string;
  link?: string;
  bullets: string[];
  technologies: string[];
}

export interface ProjectsData {
  entries: ProjectEntry[];
}

export interface EducationEntry {
  id: string;
  degree: string;
  field: string;
  start: string;
  end: string;
}

export interface EducationData {
  entries: EducationEntry[];
}

export interface CertificationEntry {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url: string;
}

export interface CertificationsData {
  entries: CertificationEntry[];
}

export interface LanguageEntry {
  id: string;
  language: string;
  proficiency: string;
}

export interface LanguagesData {
  entries: LanguageEntry[];
}

export interface CustomEntry {
  id: string;
  heading: string;
  subheading?: string;
  start?: string;
  end?: string;
  bullets: string[];
}

export interface CustomData {
  entries: CustomEntry[];
}

export type SectionData =
  | BasicData
  | SummaryData
  | SkillsData
  | ExperienceData
  | ProjectsData
  | EducationData
  | CertificationsData
  | LanguagesData
  | CustomData;

export interface Section {
  id: string;
  type: SectionType;
  title: string;
  visible: boolean;
  data: SectionData;
}

export interface ResumeState {
  sectionOrder: string[];
  sections: Record<string, Section>;
}

export interface SavedResume {
  id: string;
  userId: number;
  name: string;
  position: string;
  data: ResumeState;
  createdAt: string;
  updatedAt: string;
  resumeType?: "base" | "tailored";
  parentResumeId?: string | null;
  atsEvaluationId?: string | null;
}

export interface ResumeListItem {
  id: string;
  userId: number;
  name: string;
  position: string;
  createdAt: string;
  updatedAt: string;
  resumeType?: "base" | "tailored";
  parentResumeId?: string | null;
  atsEvaluationId?: string | null;
}

export type AtsMatchRank =
  | "Excellent Match"
  | "Strong Match"
  | "Good Match"
  | "Moderate Match"
  | "Low Match";

export interface AtsScoreData {
  id?: string;
  score: number;
  rank: AtsMatchRank;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  matchedSkills: string[];
  missingSkills: string[];
  strengths: string[];
  improvements: string[];
  recommendations: string[];
  resumeId: string;
  resumeName: string;
  position: string;
  analyzedAt: string;
  /** Engine that produced the score ("heuristic" = basic keyword checker, AI unavailable). */
  engine?: "ai" | "heuristic";
  /** One item per job requirement (AI engine only). */
  requirements?: AtsRequirementView[];
  /** How the score was built, pillar by pillar (AI engine only). */
  scoreBreakdown?: AtsScoreBreakdown;
  /** Plain-language notes for the user, e.g. the job description was cut. */
  warnings?: string[];
}

export type AtsRequirementStatus = "met" | "partial" | "not_met";

export interface AtsRequirementView {
  id: string;
  name: string;
  category: string;
  importance: "must_have" | "nice_to_have";
  status: AtsRequirementStatus;
  /** Exact text from the job description that asks for it. */
  jobQuote: string;
  /** Lines from the resume that show it (empty when not met). */
  evidence: { lineId: string; quote: string }[];
  note: string;
}

export interface AtsScorePillar {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  isApplicable: boolean;
}

export interface AtsScoreBreakdown {
  total: number;
  pillarList: AtsScorePillar[];
  /** Why the score was capped, if it was. */
  capList: string[];
  scoringVersion: string;
  /** How the candidate's level compares with the job's level. */
  seniorityFit?: "below" | "match" | "above" | "unclear";
}

export interface AtsEvaluationRecord {
  id: string;
  userId: number;
  resumeId: string;
  jobTitle: string;
  jobDescription: string;
  score: number;
  rank: AtsMatchRank;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  matchedSkills: string[];
  missingSkills: string[];
  strengths: string[];
  improvements: string[];
  recommendations: string[];
  createdAt: string;
  resume?: {
    id: string;
    name: string;
    position: string;
  };
}

export type SkillRelevance = "high" | "medium" | "low";
export type SkillStatus = "pending" | "confirmed" | "rejected";

export interface SuggestedSkill {
  name: string;
  reason: string;
  relevance: SkillRelevance;
  scoreImpact?: number;
  status: SkillStatus;
}

export interface TailorChangeItem {
  title: string;
  description: string;
  impact: string;
}

export interface TailorChangesGroup {
  summary: TailorChangeItem[];
  experience: TailorChangeItem[];
  projects?: TailorChangeItem[];
  keywords: TailorChangeItem[];
  skills: TailorChangeItem[];
}

export interface TailoredResumeResponse {
  originalScore: number;
  originalRank: AtsMatchRank;
  tailoredScore: number;
  tailoredRank: AtsMatchRank;
  scoreDifference: number;
  originalResumeData: ResumeState;
  tailoredResumeData: ResumeState;
  changes: TailorChangesGroup;
  suggestedSkills: SuggestedSkill[];
  matchedKeywords?: string[];
  missingKeywords?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  /** Engine that produced both scores ("heuristic" = basic keyword checker, AI unavailable). */
  engine?: "ai" | "heuristic";
  /** Plain-language notes for the user, e.g. the score went down. */
  warnings?: string[];
  /** Requirement results for the tailored resume (AI engine only). */
  requirements?: AtsRequirementView[];
  /** How the tailored score was built (AI engine only). */
  scoreBreakdown?: AtsScoreBreakdown;
  resumeId: string;
  tailoredResumeId?: string;
  atsEvaluationId?: string;
  resumeName: string;
  position: string;
  tailoredAt: string;
}


