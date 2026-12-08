import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { AiUnavailableException } from '../../../shared/ai/ai-unavailable.exception';
import { LlmService } from '../../../shared/ai/llm.service';
import { prepareJobDescription } from '../../../shared/ai/prompt-input.util';
import { User } from '../../users/entities/user.entity';
import { Resume } from '../../resumes/entities/resume.entity';
import { AtsEvaluation } from '../entities/ats-evaluation.entity';
import { AtsAnalyzerTool } from '../agent/tools/ats-analyzer.tool';
import { AtsAnalysisData, AtsCheckAgent } from '../agent/ats-check.agent';
import { JdParserAgent } from '../agent/jd-parser.agent';
import { AiTailorResult, ResumeTailorAgent } from '../agent/resume-tailor.agent';
import { AtsRequirementView, AtsScoreResponseDto } from '../models/ats-score-response.dto';
import { CheckAtsScoreDto } from '../models/check-ats-score.dto';
import {
  JobRequirements,
  RequirementResult,
  SKILL_CATEGORY_LIST,
  ScoreBreakdown,
  SeniorityFit,
} from '../models/job-requirements.interface';
import {
  ApplyTailoredResumeDto,
  SuggestedSkillItem,
  TailorResumeDto,
  TailoredChangesGroupDto,
  TailoredResumeResponseDto,
} from '../models/resume-tailor.dto';
import { ATS_ASSESS_PROMPT_VERSION } from '../prompt/ats-check.prompt';
import { JD_PARSER_PROMPT_VERSION } from '../prompt/jd-parser.prompt';
import { ExperienceFacts, computeExperienceFacts } from '../utils/experience-calculator';
import { SerializedResume, serializeResume } from '../utils/resume-serializer';
import { areSkillsEquivalent, isSkillCoveredByCandidate } from '../utils/skill-aliases';
import { isQuoteInText } from '../utils/text-match.util';
import { SCORING_VERSION, ScoreCalculatorService, ScoreInput } from './score-calculator.service';

/**
 * Full result of scoring one resume against one job description.
 * The AI engine fills the requirement fields; the heuristic engine leaves them null.
 */
export interface ResumeEvaluation extends AtsAnalysisData {
  jobRequirements: JobRequirements | null;
  promptVersion: string | null;
  requirementResults: RequirementResult[] | null;
  scoreBreakdown: ScoreBreakdown | null;
  scoringVersion: string;
  /** Seniority fit used in the score (AI engine only). */
  seniorityFit: SeniorityFit | null;
  warnings: string[];
}

/** Result of one tailoring run: both evaluations come from the same engine. */
interface TailorOutcome {
  changes: TailoredChangesGroupDto;
  originalEvaluation: ResumeEvaluation;
  suggestedSkills: SuggestedSkillItem[];
  tailoredEvaluation: ResumeEvaluation;
  tailoredResumeData: Record<string, any>;
  warnings: string[];
}

const HEURISTIC_WARNING =
  'The AI scorer was not available, so this score comes from the basic keyword checker and may be less accurate.';

const TRUNCATED_JD_WARNING =
  'Your job description was very long, so only its first part was used for this check.';

const MAX_SUGGESTION_REASON_CHARS = 160;

/**
 * Service orchestrating ATS resume compatibility evaluations,
 * resume tailoring agent workflows, and structured score comparisons.
 */
@Injectable()
export class AtsScoreService {
  private readonly logger = new Logger(AtsScoreService.name);

  constructor(
    @InjectRepository(Resume)
    private readonly resumeRepository: Repository<Resume>,
    @InjectRepository(AtsEvaluation)
    private readonly atsEvaluationRepository: Repository<AtsEvaluation>,
    private readonly atsCheckAgent: AtsCheckAgent,
    private readonly resumeTailorAgent: ResumeTailorAgent,
    private readonly analyzerTool: AtsAnalyzerTool,
    private readonly jdParserAgent: JdParserAgent,
    private readonly llmService: LlmService,
    private readonly scoreCalculator: ScoreCalculatorService,
  ) {}

  /**
   * Scores one resume against one job description.
   *
   * AI engine: JD parser -> resume serializer + experience facts (code) -> assessor
   * (AI, evidence verified in code) -> score calculator (code).
   * Heuristic engine: used when no API key is set, or when the AI fails and
   * AI_ALLOW_HEURISTIC_FALLBACK=true. Otherwise an AI failure becomes a 503.
   *
   * @throws BadRequestException when the text is not a job description.
   * @throws AiUnavailableException when the AI fails and fallback is not allowed.
   */
  async evaluateResume(
    resumeData: Record<string, any>,
    jobDescription: string,
    metadata: { name?: string; position?: string },
  ): Promise<ResumeEvaluation> {
    if (!this.llmService.isAvailable()) {
      return this.evaluateWithHeuristic(resumeData, jobDescription, metadata);
    }

    try {
      const jobRequirements = await this.jdParserAgent.parse(jobDescription);
      return await this.evaluateAgainstRequirements(resumeData, jobRequirements);
    } catch (error) {
      if (error instanceof AiUnavailableException && this.llmService.isHeuristicFallbackAllowed()) {
        this.logger.warn('AI evaluation failed; using the heuristic engine (fallback allowed).');
        return this.evaluateWithHeuristic(resumeData, jobDescription, metadata);
      }
      throw error;
    }
  }

  /**
   * AI engine: judges the resume against already-parsed requirements and computes the
   * score in code.
   */
  async evaluateAgainstRequirements(
    resumeData: Record<string, any>,
    jobRequirements: JobRequirements,
  ): Promise<ResumeEvaluation> {
    const serialized = serializeResume(resumeData);
    const facts = computeExperienceFacts(serialized.experienceEntryList);
    const assessment = await this.atsCheckAgent.assessRequirements(
      jobRequirements,
      serialized,
      facts,
    );
    const scoreResult = this.scoreCalculator.calculate({
      facts,
      jobRequirements,
      resultList: assessment.resultList,
      seniorityFit: assessment.seniorityFit,
      serialized,
    });

    return {
      engine: 'ai',
      improvements: assessment.improvementList,
      jobRequirements,
      matchedKeywords: scoreResult.matchedKeywords,
      matchedSkills: scoreResult.matchedSkills,
      missingKeywords: scoreResult.missingKeywords,
      missingSkills: scoreResult.missingSkills,
      promptVersion: `${jobRequirements.promptVersion}+${assessment.promptVersion}`,
      rank: scoreResult.rank,
      recommendations: assessment.recommendationList,
      requirementResults: assessment.resultList,
      score: scoreResult.score,
      scoreBreakdown: scoreResult.breakdown,
      scoringVersion: scoreResult.breakdown.scoringVersion,
      seniorityFit: assessment.seniorityFit,
      strengths: assessment.strengthList,
      summary: assessment.summary,
      warnings: jobRequirements.isTruncated ? [TRUNCATED_JD_WARNING] : [],
    };
  }

  /**
   * Heuristic engine: the rule-based keyword checker. No requirement details.
   */
  evaluateWithHeuristic(
    resumeData: Record<string, any>,
    jobDescription: string,
    metadata: { name?: string; position?: string },
  ): ResumeEvaluation {
    const analysis = this.atsCheckAgent.analyzeWithHeuristic(
      this.convertResumeToStructuredText(resumeData),
      jobDescription,
      metadata,
      this.extractExplicitCandidateSkills(resumeData),
    );
    return {
      ...analysis,
      jobRequirements: null,
      promptVersion: null,
      requirementResults: null,
      scoreBreakdown: null,
      scoringVersion: 'heuristic',
      seniorityFit: null,
      warnings: [HEURISTIC_WARNING],
    };
  }

  /**
   * Requirement list as shown to the user: name, status and the proving resume text.
   */
  buildRequirementViews(evaluation: ResumeEvaluation): AtsRequirementView[] | undefined {
    if (!evaluation.jobRequirements || !evaluation.requirementResults) {
      return undefined;
    }
    const resultById = new Map(evaluation.requirementResults.map((r) => [r.requirementId, r]));
    return evaluation.jobRequirements.requirementList.map((requirement) => {
      const result = resultById.get(requirement.id);
      return {
        category: requirement.category,
        evidence: result?.evidenceList ?? [],
        id: requirement.id,
        importance: requirement.importance,
        jobQuote: requirement.evidenceQuote,
        name: requirement.name,
        note: result?.note ?? '',
        status: result?.status ?? 'not_met',
      };
    });
  }

  /**
   * Serializes raw resume JSON state into a human-readable, structured textual format
   * optimized for ATS keyword and semantic extraction.
   *
   * @param {any} data - Raw resume state JSON.
   * @returns {string} Formatted text summarizing all resume sections.
   */
  convertResumeToStructuredText(data: any): string {
    if (!data || typeof data !== 'object') {
      return '';
    }

    const sections = data.sections || {};
    const sectionOrder: string[] = Array.isArray(data.sectionOrder)
      ? data.sectionOrder
      : Object.keys(sections);

    const parts: string[] = [];

    sectionOrder.forEach((sectionId) => {
      const section = sections[sectionId];
      if (!section || section.visible === false) return;

      const secType = section.type;
      const secTitle = section.title || secType;
      const secData = section.data || {};

      switch (secType) {
        case 'basic': {
          parts.push(
            `### Personal Information\n` +
              `Name: ${secData.name || ''}\n` +
              `Target Title / Current Role: ${secData.jobTitle || ''}\n` +
              `Email: ${secData.email || ''}\n` +
              `Location: ${secData.location || ''}\n` +
              (secData.linkedin ? `LinkedIn: ${secData.linkedin}\n` : '') +
              (secData.website ? `Website: ${secData.website}\n` : ''),
          );
          break;
        }

        case 'summary': {
          if (secData.text && secData.text.trim()) {
            parts.push(`### Professional Summary\n${secData.text.trim()}`);
          }
          break;
        }

        case 'skills': {
          const items: string[] = Array.isArray(secData.items) ? secData.items : [];
          if (items.length > 0) {
            const label = secData.categoryLabel || secTitle || 'Skills';
            parts.push(`### ${label}\n${items.join(', ')}`);
          }
          break;
        }

        case 'experience': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const expTexts = entries.map((entry) => {
              const bullets: string[] = Array.isArray(entry.bullets)
                ? entry.bullets.filter(Boolean)
                : [];
              const dateRange = `${entry.start || ''} - ${entry.current ? 'Present' : entry.end || ''}`;
              return (
                `Company: ${entry.company || ''}\n` +
                `Role: ${entry.role || ''} (${dateRange})\n` +
                bullets.map((b) => `- ${b}`).join('\n')
              );
            });
            parts.push(`### Work Experience\n${expTexts.join('\n\n')}`);
          }
          break;
        }

        case 'projects': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const projectTexts = entries.map((entry) => {
              const bullets: string[] = Array.isArray(entry.bullets)
                ? entry.bullets.filter(Boolean)
                : [];
              const tech =
                Array.isArray(entry.technologies) && entry.technologies.length > 0
                  ? `Technologies: ${entry.technologies.join(', ')}`
                  : '';
              const link = entry.link ? `Link: ${entry.link}` : '';
              const header = [entry.name, tech, link].filter(Boolean).join(' | ');
              return `${header}\n` + bullets.map((b) => `- ${b}`).join('\n');
            });
            parts.push(`### Projects\n${projectTexts.join('\n\n')}`);
          }
          break;
        }

        case 'education': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const eduTexts = entries.map((entry) => {
              const dateRange = `${entry.start || ''} - ${entry.end || ''}`;
              return `${entry.degree || ''} in ${entry.field || ''} (${dateRange})`;
            });
            parts.push(`### Education\n${eduTexts.join('\n')}`);
          }
          break;
        }

        case 'certifications': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const certTexts = entries.map((entry) => {
              return `${entry.name || ''} - Issued by ${entry.issuer || ''} (${entry.date || ''})`;
            });
            parts.push(`### Certifications\n${certTexts.join('\n')}`);
          }
          break;
        }

        case 'languages': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const langTexts = entries.map(
              (entry) => `${entry.language || ''}: ${entry.proficiency || ''}`,
            );
            parts.push(`### Languages\n${langTexts.join(', ')}`);
          }
          break;
        }

        case 'custom': {
          const entries: any[] = Array.isArray(secData.entries) ? secData.entries : [];
          if (entries.length > 0) {
            const customTexts = entries.map((entry) => {
              const bullets: string[] = Array.isArray(entry.bullets)
                ? entry.bullets.filter(Boolean)
                : [];
              return (
                `${entry.heading || ''} ${entry.subheading ? `(${entry.subheading})` : ''}\n` +
                bullets.map((b) => `- ${b}`).join('\n')
              );
            });
            parts.push(`### ${secTitle}\n${customTexts.join('\n\n')}`);
          }
          break;
        }

        default:
          break;
      }
    });

    return parts.join('\n\n');
  }

  /**
   * Extracts all explicit candidate skills, technologies, and certifications directly
   * from the resume JSON state across any profession (tech, healthcare, accounting, etc.).
   */
  extractExplicitCandidateSkills(data: any): string[] {
    if (!data || typeof data !== 'object') return [];

    const skills = new Set<string>();
    const sections = data.sections || {};

    Object.values(sections).forEach((section: any) => {
      if (!section) return;

      // 1. Skills section items
      if (section.type === 'skills' && Array.isArray(section.data?.items)) {
        section.data.items.forEach((item: any) => {
          if (typeof item === 'string' && item.trim()) {
            skills.add(item.trim());
          }
        });
      }

      // 2. Projects technology tags
      if (section.type === 'projects' && Array.isArray(section.data?.entries)) {
        section.data.entries.forEach((entry: any) => {
          if (Array.isArray(entry.technologies)) {
            entry.technologies.forEach((tech: any) => {
              if (typeof tech === 'string' && tech.trim()) {
                skills.add(tech.trim());
              }
            });
          }
        });
      }

      // 3. Certifications titles/names
      if (section.type === 'certifications' && Array.isArray(section.data?.entries)) {
        section.data.entries.forEach((entry: any) => {
          if (typeof entry.name === 'string' && entry.name.trim()) {
            skills.add(entry.name.trim());
          }
        });
      }

      // Custom section headings (e.g. "Awards", "Volunteering") are NOT skills; counting
      // them made unrelated words look like matched skills. Custom bullets are still read
      // by the scorer through the structured resume text.
    });

    return Array.from(skills);
  }

  /**
   * Conducts a complete ATS score evaluation for a user's resume against a job description.
   * Validates resume ownership before invoking the AI agent.
   *
   * @param {User} user - Authenticated user, resolved and verified by AuthGuard.
   * @param {CheckAtsScoreDto} dto - Request containing resumeId and jobDescription.
   * @returns {Promise<AtsScoreResponseDto>} Structured ATS compatibility score response.
   */
  async checkAtsScore(
    user: User,
    dto: CheckAtsScoreDto,
  ): Promise<AtsScoreResponseDto> {
    const resume = await this.resumeRepository.findOne({
      where: { id: dto.resumeId },
    });

    if (!resume) {
      throw new NotFoundException(`Resume with ID ${dto.resumeId} was not found`);
    }

    if (resume.user_id !== user.id) {
      this.logger.warn(
        `Unauthorized ATS evaluation attempt: User ${user.id} tried to evaluate Resume ${dto.resumeId} owned by User ${resume.user_id}`,
      );
      throw new ForbiddenException('You do not have permission to analyze this resume');
    }

    this.logger.log(
      `Starting ATS analysis for resume ${resume.id} by User ID: ${user.id}`,
    );

    const analysis = await this.evaluateResume(resume.data, dto.jobDescription, {
      name: resume.name,
      position: resume.position,
    });

    // Persist ATS evaluation to history, with everything needed to reuse it later as
    // the tailoring baseline (requirements, results, versions, JD hash).
    const jobTitle = (analysis.jobRequirements?.roleTitle || resume.position || 'Target Role').slice(0, 255);
    const evaluation = this.atsEvaluationRepository.create({
      userId: user.id,
      resumeId: resume.id,
      jobTitle,
      jobDescription: dto.jobDescription,
      score: analysis.score,
      rank: analysis.rank,
      summary: analysis.summary,
      matchedKeywords: analysis.matchedKeywords || [],
      missingKeywords: analysis.missingKeywords || [],
      matchedSkills: analysis.matchedSkills || [],
      missingSkills: analysis.missingSkills || [],
      strengths: analysis.strengths || [],
      improvements: analysis.improvements || [],
      recommendations: analysis.recommendations || [],
      engine: analysis.engine,
      jdHash: analysis.jobRequirements?.jdHash ?? null,
      jobRequirements: (analysis.jobRequirements as unknown as Record<string, any>) ?? null,
      promptVersion: analysis.promptVersion,
      requirementResults: (analysis.requirementResults as unknown as Record<string, any>[]) ?? null,
      scoreBreakdown: (analysis.scoreBreakdown as unknown as Record<string, any>) ?? null,
      scoringVersion: analysis.scoringVersion,
    });

    const savedEvaluation = await this.atsEvaluationRepository.save(evaluation);
    this.logger.log(`Persisted ATS evaluation ${savedEvaluation.id} for Resume ${resume.id}`);

    return {
      id: savedEvaluation.id,
      score: analysis.score,
      rank: analysis.rank,
      summary: analysis.summary,
      matchedKeywords: analysis.matchedKeywords,
      missingKeywords: analysis.missingKeywords,
      matchedSkills: analysis.matchedSkills,
      missingSkills: analysis.missingSkills,
      strengths: analysis.strengths,
      improvements: analysis.improvements,
      recommendations: analysis.recommendations,
      engine: analysis.engine,
      requirements: this.buildRequirementViews(analysis),
      scoreBreakdown: analysis.scoreBreakdown ?? undefined,
      warnings: analysis.warnings,
      resumeId: resume.id,
      resumeName: resume.name,
      position: resume.position,
      analyzedAt: savedEvaluation.createdAt
        ? savedEvaluation.createdAt.toISOString()
        : new Date().toISOString(),
    };
  }

  /**
   * Generates a tailored version of a candidate's resume for a specific job description.
   *
   * AI engine: baseline (reused from the linked ATS check when still valid, else
   * scored now) -> tailor agent (checked edits) -> targeted rescore -> suggested skills
   * with real what-if impact. Heuristic engine: skills-only tailoring, both versions
   * scored by the keyword checker. Both scores always come from the same engine.
   */
  async tailorResume(
    user: User,
    dto: TailorResumeDto,
  ): Promise<TailoredResumeResponseDto> {
    const resume = await this.resumeRepository.findOne({
      where: { id: dto.resumeId },
    });

    if (!resume) {
      throw new NotFoundException(`Resume with ID ${dto.resumeId} was not found`);
    }

    if (resume.user_id !== user.id) {
      this.logger.warn(
        `Unauthorized resume tailoring attempt: User ${user.id} tried to tailor Resume ${dto.resumeId} owned by User ${resume.user_id}`,
      );
      throw new ForbiddenException('You do not have permission to tailor this resume');
    }

    // The evaluation id is written onto the saved resume, so it must belong to this user.
    // Another user's evaluation -> 403. A deleted/missing evaluation is not an error for
    // tailoring (the user may have removed it from history): we just don't link it.
    let linkedEvaluation: AtsEvaluation | null = null;
    if (dto.atsEvaluationId) {
      try {
        linkedEvaluation = await this.getEvaluationById(user, dto.atsEvaluationId);
      } catch (error) {
        if (!(error instanceof NotFoundException)) {
          throw error;
        }
        this.logger.warn(
          `ATS evaluation ${dto.atsEvaluationId} not found; tailoring resume ${dto.resumeId} without linking it.`,
        );
      }
    }
    const linkedEvaluationId = linkedEvaluation?.id ?? null;

    this.logger.log(
      `Starting resume tailoring for "${resume.name}" (${resume.id}) by User ID: ${user.id}`,
    );

    const confirmedSkillList = this.cleanSkillList(dto.confirmedSkills);
    const rejectedSkillList = this.cleanSkillList(dto.rejectedSkills);

    let outcome: TailorOutcome;
    if (!this.llmService.isAvailable()) {
      outcome = this.tailorWithHeuristic(resume, dto.jobDescription, confirmedSkillList, rejectedSkillList);
    } else {
      try {
        outcome = await this.tailorWithAi(
          resume,
          dto.jobDescription,
          linkedEvaluation,
          confirmedSkillList,
          rejectedSkillList,
        );
      } catch (error) {
        if (error instanceof AiUnavailableException && this.llmService.isHeuristicFallbackAllowed()) {
          this.logger.warn('AI tailoring failed; using the heuristic engine (fallback allowed).');
          outcome = this.tailorWithHeuristic(resume, dto.jobDescription, confirmedSkillList, rejectedSkillList);
        } else {
          throw error;
        }
      }
    }

    const { originalEvaluation, tailoredEvaluation } = outcome;
    const tailoredPosition = this.getHeadline(outcome.tailoredResumeData) || resume.position;

    // Report the real score of the tailored resume. It can be lower than or equal to the
    // original score; hiding that would mislead the user.
    const originalScore = originalEvaluation.score;
    const tailoredScore = Math.max(0, Math.min(100, tailoredEvaluation.score));
    const tailoredRank = this.analyzerTool.getRankFromScore(tailoredScore);
    const scoreDifference = tailoredScore - originalScore;

    const warnings: string[] = [...tailoredEvaluation.warnings, ...outcome.warnings];
    if (scoreDifference < 0) {
      warnings.push(
        'The tailored version scored lower than your original resume. Review the changes before using it.',
      );
    }

    // Persist or update the tailored resume in the resumes table
    let savedTailoredResume: Resume;

    if (dto.tailoredResumeId) {
      // Update existing tailored resume
      const existing = await this.resumeRepository.findOne({
        where: { id: dto.tailoredResumeId, user_id: user.id },
      });
      if (existing) {
        existing.data = outcome.tailoredResumeData;
        existing.position = tailoredPosition;
        if (linkedEvaluationId) {
          existing.ats_evaluation_id = linkedEvaluationId;
        }
        existing.updated_at = new Date();
        savedTailoredResume = await this.resumeRepository.save(existing);
        this.logger.log(
          `Updated tailored resume ${savedTailoredResume.id} for user ${user.id}`,
        );
      } else {
        // Fallback: create if specified ID not found
        const newRecord = this.resumeRepository.create({
          user_id: user.id,
          name: `${resume.name} (Tailored)`,
          position: tailoredPosition,
          data: outcome.tailoredResumeData,
          resume_type: 'tailored',
          parent_resume_id: resume.id,
          ats_evaluation_id: linkedEvaluationId,
        });
        savedTailoredResume = await this.resumeRepository.save(newRecord);
        this.logger.log(
          `Created new tailored resume ${savedTailoredResume.id} for user ${user.id}`,
        );
      }
    } else {
      // First-time tailoring: create brand-new tailored resume entry
      const newRecord = this.resumeRepository.create({
        user_id: user.id,
        name: `${resume.name} (Tailored)`,
        position: tailoredPosition,
        data: outcome.tailoredResumeData,
        resume_type: 'tailored',
        parent_resume_id: resume.id,
        ats_evaluation_id: linkedEvaluationId,
      });
      savedTailoredResume = await this.resumeRepository.save(newRecord);
      this.logger.log(
        `Created new tailored resume ${savedTailoredResume.id} for user ${user.id}`,
      );
    }

    return {
      originalScore,
      originalRank: this.analyzerTool.getRankFromScore(originalScore),
      tailoredScore,
      tailoredRank,
      scoreDifference,
      originalResumeData: resume.data,
      tailoredResumeData: outcome.tailoredResumeData,
      changes: outcome.changes,
      suggestedSkills: outcome.suggestedSkills,
      // Lists describe the TAILORED resume. An empty list is a real result (e.g. nothing
      // missing any more), so never fall back to the original resume's lists.
      matchedKeywords: tailoredEvaluation.matchedKeywords || [],
      missingKeywords: tailoredEvaluation.missingKeywords || [],
      matchedSkills: tailoredEvaluation.matchedSkills || [],
      missingSkills: tailoredEvaluation.missingSkills || [],
      engine: tailoredEvaluation.engine,
      warnings: Array.from(new Set(warnings)),
      requirements: this.buildRequirementViews(tailoredEvaluation),
      scoreBreakdown: tailoredEvaluation.scoreBreakdown ?? undefined,
      resumeId: resume.id,
      tailoredResumeId: savedTailoredResume.id,
      atsEvaluationId:
        savedTailoredResume.ats_evaluation_id || linkedEvaluationId || undefined,
      resumeName: resume.name,
      position: tailoredPosition,
      tailoredAt: savedTailoredResume.updated_at
        ? savedTailoredResume.updated_at.toISOString()
        : new Date().toISOString(),
    };
  }

  /**
   * AI tailoring: baseline -> checked edits -> targeted rescore -> suggestions.
   *
   * @throws AiUnavailableException when an AI call fails.
   */
  private async tailorWithAi(
    resume: Resume,
    jobDescription: string,
    linkedEvaluation: AtsEvaluation | null,
    confirmedSkillList: string[],
    rejectedSkillList: string[],
  ): Promise<TailorOutcome> {
    const reusedBaseline = this.reuseBaseline(resume, linkedEvaluation, jobDescription);
    const originalEvaluation =
      reusedBaseline ??
      (await this.evaluateAgainstRequirements(
        resume.data,
        await this.jdParserAgent.parse(jobDescription),
      ));
    if (reusedBaseline) {
      this.logger.log(`Tailor baseline reused from ATS evaluation ${linkedEvaluation?.id}.`);
    }

    const jobRequirements = originalEvaluation.jobRequirements!;
    const baselineResultList = originalEvaluation.requirementResults ?? [];
    const originalSerialized = serializeResume(resume.data);
    const facts = computeExperienceFacts(originalSerialized.experienceEntryList);

    const tailorResult = await this.resumeTailorAgent.tailor({
      confirmedSkillList,
      facts,
      jobRequirements,
      rejectedSkillList,
      resultList: baselineResultList,
      resumeData: resume.data,
      serialized: originalSerialized,
    });

    const rescored = await this.rescoreTailored(originalEvaluation, tailorResult, facts);

    return {
      changes: tailorResult.changes,
      originalEvaluation,
      suggestedSkills: this.buildSuggestedSkills(rescored.scoreInput, confirmedSkillList, rejectedSkillList),
      tailoredEvaluation: rescored.evaluation,
      tailoredResumeData: tailorResult.tailoredResumeData,
      warnings: [...tailorResult.warnings, ...rescored.warnings],
    };
  }

  /**
   * Heuristic tailoring: skills-only changes, both versions scored by the keyword checker.
   */
  private tailorWithHeuristic(
    resume: Resume,
    jobDescription: string,
    confirmedSkillList: string[],
    rejectedSkillList: string[],
  ): TailorOutcome {
    const result = this.resumeTailorAgent.tailorWithHeuristic(
      resume.data,
      jobDescription,
      confirmedSkillList,
      rejectedSkillList,
    );
    const originalEvaluation = this.evaluateWithHeuristic(resume.data, jobDescription, {
      name: resume.name,
      position: resume.position,
    });
    const tailoredEvaluation = this.evaluateWithHeuristic(result.tailoredResumeData, jobDescription, {
      name: resume.name,
      position: this.getHeadline(result.tailoredResumeData) || resume.position,
    });
    return {
      changes: result.changes,
      originalEvaluation,
      suggestedSkills: result.suggestedSkills,
      tailoredEvaluation,
      tailoredResumeData: result.tailoredResumeData,
      warnings: [],
    };
  }

  /**
   * Returns the linked ATS evaluation as the baseline when it is still valid for this
   * resume and JD, so the "before" score equals what the user saw on the ATS page.
   * Valid means: same resume, AI engine, same scoring and prompt versions, same JD, the
   * resume has not changed since, and the stored data is complete.
   */
  private reuseBaseline(
    resume: Resume,
    evaluation: AtsEvaluation | null,
    jobDescription: string,
  ): ResumeEvaluation | null {
    if (!evaluation) {
      return null;
    }
    const breakdown = evaluation.scoreBreakdown as unknown as ScoreBreakdown | null;
    const jobRequirements = evaluation.jobRequirements as unknown as JobRequirements | null;
    const requirementResults = evaluation.requirementResults as unknown as RequirementResult[] | null;
    const createdAt = evaluation.createdAt ? new Date(evaluation.createdAt).getTime() : NaN;
    const updatedAt = resume.updated_at ? new Date(resume.updated_at).getTime() : NaN;

    const isReusable =
      evaluation.resumeId === resume.id &&
      evaluation.engine === 'ai' &&
      evaluation.scoringVersion === SCORING_VERSION &&
      evaluation.promptVersion === this.currentAiPromptVersion() &&
      evaluation.jdHash === prepareJobDescription(jobDescription).hash &&
      Boolean(jobRequirements?.requirementList?.length) &&
      Array.isArray(requirementResults) &&
      Boolean(breakdown?.seniorityFit) &&
      Number.isFinite(createdAt) &&
      Number.isFinite(updatedAt) &&
      updatedAt <= createdAt;
    if (!isReusable) {
      return null;
    }

    return {
      engine: 'ai',
      improvements: evaluation.improvements ?? [],
      jobRequirements,
      matchedKeywords: evaluation.matchedKeywords ?? [],
      matchedSkills: evaluation.matchedSkills ?? [],
      missingKeywords: evaluation.missingKeywords ?? [],
      missingSkills: evaluation.missingSkills ?? [],
      promptVersion: evaluation.promptVersion,
      rank: this.analyzerTool.getRankFromScore(evaluation.score),
      recommendations: evaluation.recommendations ?? [],
      requirementResults,
      score: evaluation.score,
      scoreBreakdown: breakdown,
      scoringVersion: SCORING_VERSION,
      seniorityFit: breakdown!.seniorityFit,
      strengths: evaluation.strengths ?? [],
      summary: evaluation.summary ?? '',
      warnings: jobRequirements!.isTruncated ? [TRUNCATED_JD_WARNING] : [],
    };
  }

  /** Prompt version string stored with AI evaluations: "<jd parser>+<assessor>". */
  private currentAiPromptVersion(): string {
    return `${JD_PARSER_PROMPT_VERSION}+${ATS_ASSESS_PROMPT_VERSION}`;
  }

  /**
   * Scores the tailored resume against the SAME requirements, changing only what the
   * edits can have changed, so the score difference comes from the edits and not from
   * a second AI opinion:
   * - a met requirement whose evidence quotes are still on the same lines stays met;
   * - skill-like requirements are re-checked in code (renamed/confirmed skills);
   * - only lost evidence and requirements an edit targeted are sent to the assessor.
   * The seniority fit is the baseline's: tailoring never changes job titles or dates.
   */
  private async rescoreTailored(
    baseline: ResumeEvaluation,
    tailorResult: AiTailorResult,
    facts: ExperienceFacts,
  ): Promise<{ evaluation: ResumeEvaluation; scoreInput: ScoreInput; warnings: string[] }> {
    const jobRequirements = baseline.jobRequirements!;
    const tailoredSerialized = serializeResume(tailorResult.tailoredResumeData);
    const baselineById = new Map(
      (baseline.requirementResults ?? []).map((result) => [result.requirementId, result]),
    );
    const targetedIdSet = new Set(tailorResult.appliedEditList.flatMap((edit) => edit.requirementIdList));

    const resultById = new Map<string, RequirementResult>();
    const reassessIdList: string[] = [];

    for (const requirement of jobRequirements.requirementList) {
      const base: RequirementResult = baselineById.get(requirement.id) ?? {
        evidenceList: [],
        note: 'Not found in your resume.',
        requirementId: requirement.id,
        source: 'ai',
        status: 'not_met',
      };

      if (base.status === 'met' && this.isEvidenceStillPresent(base, tailoredSerialized)) {
        resultById.set(requirement.id, base);
        continue;
      }

      const skillMatched = this.atsCheckAgent.applySkillMatch(
        requirement,
        { ...base, status: 'not_met' },
        tailoredSerialized,
      );
      if (skillMatched.status === 'met') {
        resultById.set(requirement.id, skillMatched);
        continue;
      }

      if (base.status === 'met' || targetedIdSet.has(requirement.id)) {
        reassessIdList.push(requirement.id);
      }
      resultById.set(requirement.id, base);
    }

    if (reassessIdList.length > 0) {
      const assessment = await this.atsCheckAgent.assessRequirements(
        jobRequirements,
        tailoredSerialized,
        facts,
        reassessIdList,
      );
      assessment.resultList.forEach((result) => resultById.set(result.requirementId, result));
    }

    const resultList = jobRequirements.requirementList.map((r) => resultById.get(r.id)!);
    const scoreInput: ScoreInput = {
      facts,
      jobRequirements,
      resultList,
      seniorityFit: baseline.seniorityFit ?? 'unclear',
      serialized: tailoredSerialized,
    };
    const scoreResult = this.scoreCalculator.calculate(scoreInput);

    const warnings: string[] = [];
    const lostNameList = jobRequirements.requirementList
      .filter((r) => baselineById.get(r.id)?.status === 'met' && resultById.get(r.id)?.status !== 'met')
      .map((r) => r.name);
    if (lostNameList.length > 0) {
      warnings.push(
        `Some requirements your original resume showed are less clear in the tailored version: ${lostNameList.join(', ')}. Review those changes.`,
      );
    }

    return {
      evaluation: {
        ...baseline,
        matchedKeywords: scoreResult.matchedKeywords,
        matchedSkills: scoreResult.matchedSkills,
        missingKeywords: scoreResult.missingKeywords,
        missingSkills: scoreResult.missingSkills,
        rank: scoreResult.rank,
        requirementResults: resultList,
        score: scoreResult.score,
        scoreBreakdown: scoreResult.breakdown,
        scoringVersion: scoreResult.breakdown.scoringVersion,
      },
      scoreInput,
      warnings,
    };
  }

  /** True when every evidence quote is still on the same line of the tailored resume. */
  private isEvidenceStillPresent(result: RequirementResult, serialized: SerializedResume): boolean {
    return (
      result.evidenceList.length > 0 &&
      result.evidenceList.every((evidence) => {
        const line = serialized.lineById.get(evidence.lineId);
        return Boolean(line) && isQuoteInText(line!.text, evidence.quote);
      })
    );
  }

  /**
   * Skills the job asks for that the tailored resume still does not show. The score
   * impact is a real what-if: the tailored score with that requirement met, minus the
   * tailored score.
   */
  private buildSuggestedSkills(
    scoreInput: ScoreInput,
    confirmedSkillList: string[],
    rejectedSkillList: string[],
  ): SuggestedSkillItem[] {
    const statusById = new Map(scoreInput.resultList.map((r) => [r.requirementId, r.status]));
    return scoreInput.jobRequirements.requirementList
      .filter((r) => SKILL_CATEGORY_LIST.includes(r.category) && statusById.get(r.id) === 'not_met')
      .filter(
        (r) => ![r.name, ...r.aliasList].some((name) => isSkillCoveredByCandidate(name, confirmedSkillList)),
      )
      .map((requirement): SuggestedSkillItem => {
        const quote = requirement.evidenceQuote.trim();
        const shortQuote =
          quote.length > MAX_SUGGESTION_REASON_CHARS
            ? `${quote.slice(0, MAX_SUGGESTION_REASON_CHARS - 1).trimEnd()}…`
            : quote;
        const isRejected = rejectedSkillList.some((skill) =>
          [requirement.name, ...requirement.aliasList].some((name) => areSkillsEquivalent(name, skill)),
        );
        return {
          name: requirement.name,
          reason: `Job asks: "${shortQuote}"`,
          relevance: requirement.importance === 'must_have' ? 'high' : 'medium',
          scoreImpact: this.scoreCalculator.calculateImpactIfMet(scoreInput, requirement.id),
          status: isRejected ? 'rejected' : 'pending',
        };
      })
      .sort((a, b) => (a.relevance === b.relevance ? 0 : a.relevance === 'high' ? -1 : 1));
  }

  /** Trims, drops empty values and removes duplicates (case-insensitive). */
  private cleanSkillList(skillList: string[] | undefined): string[] {
    const seen = new Set<string>();
    return (skillList ?? [])
      .map((skill) => (typeof skill === 'string' ? skill.replace(/\s+/g, ' ').trim() : ''))
      .filter((skill) => {
        const key = skill.toLowerCase();
        if (!skill || seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
  }

  /** Headline (basic.jobTitle) of resume data, or ''. */
  private getHeadline(resumeData: Record<string, any>): string {
    const basicSection: any = Object.values(resumeData?.sections || {}).find(
      (section: any) => section?.type === 'basic',
    );
    return typeof basicSection?.data?.jobTitle === 'string' ? basicSection.data.jobTitle.trim() : '';
  }

  /**
   * Applies tailored resume content to the persistent database record.
   */
  async applyTailoredResume(
    user: User,
    dto: ApplyTailoredResumeDto,
  ): Promise<Resume> {
    const resume = await this.resumeRepository.findOne({
      where: { id: dto.resumeId },
    });

    if (!resume) {
      throw new NotFoundException(`Resume with ID ${dto.resumeId} was not found`);
    }

    if (resume.user_id !== user.id) {
      this.logger.warn(
        `Unauthorized apply attempt: User ${user.id} tried to modify Resume ${dto.resumeId} owned by User ${resume.user_id}`,
      );
      throw new ForbiddenException('You do not have permission to update this resume');
    }

    if (!dto.tailoredData || typeof dto.tailoredData !== 'object') {
      throw new BadRequestException('Invalid tailored resume data provided');
    }

    resume.data = dto.tailoredData;
    // Keep top-level position synchronized with basic section jobTitle
    const basicSection = Object.values(dto.tailoredData?.sections || {}).find(
      (sec: any) => sec?.type === 'basic',
    );
    if ((basicSection as any)?.data?.jobTitle) {
      resume.position = (basicSection as any).data.jobTitle;
    }
    resume.updated_at = new Date();

    const saved = await this.resumeRepository.save(resume);
    this.logger.log(`Successfully applied tailored resume ${resume.id} for user ${user.id}`);
    return saved;
  }

  /**
   * Retrieves ATS evaluation history for an authenticated user, optionally filtered by resume.
   */
  async getEvaluationHistory(
    user: User,
    resumeId?: string,
    limit: number = 20,
  ): Promise<AtsEvaluation[]> {
    const query = this.atsEvaluationRepository
      .createQueryBuilder('eval')
      .leftJoinAndSelect('eval.resume', 'resume')
      .where('eval.userId = :userId', { userId: user.id })
      .orderBy('eval.createdAt', 'DESC')
      .take(Math.min(Math.max(1, limit), 50));

    if (resumeId) {
      query.andWhere('eval.resumeId = :resumeId', { resumeId });
    }

    return query.getMany();
  }

  /**
   * Retrieves a specific saved ATS evaluation by its UUID, enforcing user ownership.
   */
  async getEvaluationById(
    user: User,
    evaluationId: string,
  ): Promise<AtsEvaluation> {
    const evaluation = await this.atsEvaluationRepository.findOne({
      where: { id: evaluationId },
      relations: ['resume'],
    });

    if (!evaluation) {
      throw new NotFoundException(`Evaluation with ID ${evaluationId} was not found`);
    }

    if (evaluation.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to view this evaluation');
    }

    return evaluation;
  }

  /**
   * Deletes a saved ATS evaluation record, enforcing user ownership.
   */
  async deleteEvaluation(
    user: User,
    evaluationId: string,
  ): Promise<{ success: boolean; message: string }> {
    const evaluation = await this.atsEvaluationRepository.findOne({
      where: { id: evaluationId },
    });

    if (!evaluation) {
      throw new NotFoundException(`Evaluation with ID ${evaluationId} was not found`);
    }

    if (evaluation.userId !== user.id) {
      throw new ForbiddenException('You do not have permission to delete this evaluation');
    }

    await this.atsEvaluationRepository.remove(evaluation);
    this.logger.log(`Deleted ATS evaluation ${evaluationId} for user ${user.id}`);
    return { success: true, message: 'Evaluation deleted successfully' };
  }
}


