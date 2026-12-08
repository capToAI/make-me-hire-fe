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
import { User } from '../../users/entities/user.entity';
import { Resume } from '../../resumes/entities/resume.entity';
import { AtsEvaluation } from '../entities/ats-evaluation.entity';
import { AtsAnalyzerTool } from '../agent/tools/ats-analyzer.tool';
import { AtsAnalysisData, AtsCheckAgent } from '../agent/ats-check.agent';
import { JdParserAgent } from '../agent/jd-parser.agent';
import { ResumeTailorAgent } from '../agent/resume-tailor.agent';
import { AtsRequirementView, AtsScoreResponseDto } from '../models/ats-score-response.dto';
import { CheckAtsScoreDto } from '../models/check-ats-score.dto';
import {
  JobRequirements,
  RequirementResult,
  ScoreBreakdown,
} from '../models/job-requirements.interface';
import {
  ApplyTailoredResumeDto,
  TailorResumeDto,
  TailoredResumeResponseDto,
} from '../models/resume-tailor.dto';
import { computeExperienceFacts } from '../utils/experience-calculator';
import { serializeResume } from '../utils/resume-serializer';
import { ScoreCalculatorService } from './score-calculator.service';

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
  warnings: string[];
}

const HEURISTIC_WARNING =
  'The AI scorer was not available, so this score comes from the basic keyword checker and may be less accurate.';

/**
 * Service orchestrating ATS resume compatibility evaluations,
 * resume tailoring agent workflows, and structured score comparisons.
 */
@Injectable()
export class AtsScoreService {
  /** A score drop this big or bigger is reported to the user; smaller drops can be AI noise. */
  private static readonly SCORE_DROP_WARNING_POINTS = 3;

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

    const warnings: string[] = [];
    if (jobRequirements.isTruncated) {
      warnings.push(
        'Your job description was very long, so only its first part was used for this check.',
      );
    }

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
      strengths: assessment.strengthList,
      summary: assessment.summary,
      warnings,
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
   * Compares ATS scores before and after tailoring and enforces factual integrity.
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
    let linkedEvaluationId: string | null = null;
    if (dto.atsEvaluationId) {
      try {
        const linkedEvaluation = await this.getEvaluationById(user, dto.atsEvaluationId);
        linkedEvaluationId = linkedEvaluation.id;
      } catch (error) {
        if (!(error instanceof NotFoundException)) {
          throw error;
        }
        this.logger.warn(
          `ATS evaluation ${dto.atsEvaluationId} not found; tailoring resume ${dto.resumeId} without linking it.`,
        );
      }
    }

    this.logger.log(
      `Starting resume tailoring for "${resume.name}" (${resume.id}) by User ID: ${user.id}`,
    );

    // 1. Baseline: score the original resume. The parsed JD is cached, so the tailored
    // resume below is scored against exactly the same requirement list.
    let originalAnalysis = await this.evaluateResume(resume.data, dto.jobDescription, {
      name: resume.name,
      position: resume.position,
    });

    // 2. Invoke Resume Tailoring Agent with full matched and missing context
    const allMatchedForTailoring = Array.from(
      new Set([
        ...(originalAnalysis.matchedSkills || []),
        ...(originalAnalysis.matchedKeywords || []),
      ]),
    );
    const allMissingForTailoring = Array.from(
      new Set([
        ...(originalAnalysis.missingSkills || []),
        ...(originalAnalysis.missingKeywords || []),
      ]),
    );

    const tailoredAgentResult = await this.resumeTailorAgent.tailorResume(
      resume.data,
      dto.jobDescription,
      {
        matchedKeywords: allMatchedForTailoring,
        missingKeywords: allMissingForTailoring,
        matchedSkills: originalAnalysis.matchedSkills,
        missingSkills: originalAnalysis.missingSkills,
      },
      dto.confirmedSkills || [],
      dto.rejectedSkills || [],
    );

    // 3. Score the tailored resume against the SAME job description
    let tailoredPosition = resume.position;
    const basicSection = Object.values(
      tailoredAgentResult.tailoredResumeData?.sections || {},
    ).find((sec: any) => sec?.type === 'basic');
    if ((basicSection as any)?.data?.jobTitle) {
      tailoredPosition = (basicSection as any).data.jobTitle;
    }

    let tailoredAnalysis = await this.evaluateResume(
      tailoredAgentResult.tailoredResumeData,
      dto.jobDescription,
      { name: resume.name, position: tailoredPosition },
    );

    // Scores from different engines (AI vs heuristic) cannot be compared. If one of the
    // two evaluations fell back, score BOTH resumes with the heuristic so the difference is real.
    if (originalAnalysis.engine !== tailoredAnalysis.engine) {
      this.logger.warn(
        `Score engines differ for resume ${resume.id} (original: ${originalAnalysis.engine}, tailored: ${tailoredAnalysis.engine}). Re-scoring both with the heuristic engine.`,
      );
      originalAnalysis = this.evaluateWithHeuristic(resume.data, dto.jobDescription, {
        name: resume.name,
        position: resume.position,
      });
      tailoredAnalysis = this.evaluateWithHeuristic(
        tailoredAgentResult.tailoredResumeData,
        dto.jobDescription,
        { name: resume.name, position: tailoredPosition },
      );
    }
    const warnings: string[] = [...tailoredAnalysis.warnings];

    // Report the real score of the tailored resume. It can be lower than or equal to the
    // original score; hiding that would mislead the user.
    const originalScore = originalAnalysis.score;
    const tailoredScore = Math.max(0, Math.min(100, tailoredAnalysis.score));
    const tailoredRank = this.analyzerTool.getRankFromScore(tailoredScore);
    const scoreDifference = tailoredScore - originalScore;
    // The two scores come from separate AI calls, so a drop of 1-2 points can be noise.
    // Only warn when the drop is clearly larger than that.
    if (scoreDifference <= -AtsScoreService.SCORE_DROP_WARNING_POINTS) {
      warnings.push(
        'The tailored version scored lower than your original resume. Review the changes before using it.',
      );
    }
    if (tailoredAgentResult.warnings?.length) {
      warnings.push(...tailoredAgentResult.warnings);
    }

    // Persist or update the tailored resume in the resumes table
    let savedTailoredResume: Resume;

    if (dto.tailoredResumeId) {
      // Update existing tailored resume
      const existing = await this.resumeRepository.findOne({
        where: { id: dto.tailoredResumeId, user_id: user.id },
      });
      if (existing) {
        existing.data = tailoredAgentResult.tailoredResumeData;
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
          data: tailoredAgentResult.tailoredResumeData,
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
        data: tailoredAgentResult.tailoredResumeData,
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
      tailoredResumeData: tailoredAgentResult.tailoredResumeData,
      changes: tailoredAgentResult.changes,
      suggestedSkills: tailoredAgentResult.suggestedSkills,
      // Lists describe the TAILORED resume. An empty list is a real result (e.g. nothing
      // missing any more), so never fall back to the original resume's lists.
      matchedKeywords: tailoredAnalysis.matchedKeywords || [],
      missingKeywords: tailoredAnalysis.missingKeywords || [],
      matchedSkills: tailoredAnalysis.matchedSkills || [],
      missingSkills: tailoredAnalysis.missingSkills || [],
      engine: tailoredAnalysis.engine,
      warnings: Array.from(new Set(warnings)),
      requirements: this.buildRequirementViews(tailoredAnalysis),
      scoreBreakdown: tailoredAnalysis.scoreBreakdown ?? undefined,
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


