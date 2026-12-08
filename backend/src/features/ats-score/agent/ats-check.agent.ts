import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { LlmService } from '../../../shared/ai/llm.service';
import {
  JobRequirement,
  JobRequirements,
  RequirementAssessment,
  RequirementEvidence,
  RequirementResult,
  SKILL_CATEGORY_LIST,
} from '../models/job-requirements.interface';
import {
  ATS_ASSESS_PROMPT_VERSION,
  ATS_ASSESS_SYSTEM_PROMPT,
  buildAtsAssessUserPrompt,
} from '../prompt/ats-check.prompt';
import { ExperienceFacts } from '../utils/experience-calculator';
import {
  ResumeTerm,
  SerializedResume,
  formatResumeLinesForPrompt,
} from '../utils/resume-serializer';
import { isSkillCoveredByCandidate } from '../utils/skill-aliases';
import { isQuoteInText } from '../utils/text-match.util';
import { AtsAnalyzerTool } from './tools/ats-analyzer.tool';

/**
 * Which engine produced a result: the AI pipeline, or the rule-based heuristic analyzer.
 * Scores from different engines are not comparable with each other.
 */
export type AtsEngine = 'ai' | 'heuristic';

/**
 * Legacy-shaped analysis result (score + four keyword/skill lists + feedback).
 * Produced by the heuristic engine, and by the AI pipeline for API compatibility.
 */
export interface AtsAnalysisData {
  engine: AtsEngine;
  improvements: string[];
  matchedKeywords: string[];
  matchedSkills: string[];
  missingKeywords: string[];
  missingSkills: string[];
  rank: ReturnType<AtsAnalyzerTool['getRankFromScore']>;
  recommendations: string[];
  score: number;
  strengths: string[];
  summary: string;
}

/**
 * Strict-mode output schema for the assessor.
 *
 * feedbackItemSchema is a FUNCTION on purpose: each field must get its own zod object.
 * If one object is reused, the JSON schema gets a "$ref", and OpenAI strict mode
 * rejects the whole request with a 400 error.
 */
const feedbackItemSchema = () =>
  z.object({
    requirementIds: z.array(z.string()),
    text: z.string(),
  });

export const assessmentOutputSchema = z.object({
  results: z.array(
    z.object({
      requirementId: z.string(),
      status: z.enum(['met', 'partial', 'not_met']),
      evidence: z.array(
        z.object({
          lineId: z.string().describe('Resume line id, e.g. EXP1.B2'),
          quote: z.string().describe('Exact 3-20 word copy from that line'),
        }),
      ),
      note: z.string().describe('One short sentence, max 20 words'),
    }),
  ),
  seniorityFit: z.enum(['below', 'match', 'above', 'unclear']),
  seniorityReason: z.string(),
  summary: z.string(),
  strengths: z.array(feedbackItemSchema()),
  improvements: z.array(feedbackItemSchema()),
  recommendations: z.array(feedbackItemSchema()),
});

type AssessmentOutput = z.infer<typeof assessmentOutputSchema>;

const MAX_EVIDENCE_PER_REQUIREMENT = 2;
const MAX_FEEDBACK_ITEMS = 4;

/** Term kinds that can prove each requirement category in the code skill-match. */
const TERM_KINDS_BY_CATEGORY: Partial<Record<JobRequirement['category'], ResumeTerm['kind'][]>> = {
  certification_license: ['certification', 'skill'],
  hard_skill: ['skill', 'project_tool', 'certification'],
  language: ['language', 'skill'],
  tool: ['skill', 'project_tool', 'certification'],
};

/**
 * Assessor: judges each job requirement against the resume.
 *
 * The AI returns a status and quoted evidence per requirement. Code then:
 * 1. keeps only evidence quotes that really appear in the resume (fixing a wrong
 *    line id when the quote is found on another line);
 * 2. downgrades "met"/"partial" without valid evidence to "not_met";
 * 3. marks any skill/tool/language/certificate requirement that matches a listed
 *    skill, project tool, language or certificate as "met" (overrides AI misses);
 * 4. fills in requirements the AI skipped as "not_met".
 */
@Injectable()
export class AtsCheckAgent {
  private readonly logger = new Logger(AtsCheckAgent.name);

  constructor(
    private readonly analyzerTool: AtsAnalyzerTool,
    private readonly llmService: LlmService,
  ) {}

  /**
   * Runs the rule-based analyzer. Used when no AI key is configured, or when the AI
   * failed and the heuristic fallback is allowed.
   */
  analyzeWithHeuristic(
    resumeText: string,
    jobDescription: string,
    metadata?: { name?: string; position?: string },
    candidateExplicitSkills: string[] = [],
  ): AtsAnalysisData {
    return {
      ...this.analyzerTool.analyzeDeterministically(
        resumeText,
        jobDescription,
        metadata,
        candidateExplicitSkills,
      ),
      engine: 'heuristic',
    };
  }

  /**
   * Judges every requirement against the resume, with verified evidence.
   *
   * @param requirementIdList optional subset of requirement ids to judge (others are
   *   left out of the result); used when re-checking only some requirements.
   * @throws AiUnavailableException when the AI call fails.
   */
  async assessRequirements(
    jobRequirements: JobRequirements,
    serialized: SerializedResume,
    facts: ExperienceFacts,
    requirementIdList?: string[],
  ): Promise<RequirementAssessment> {
    const targetRequirements: JobRequirements = requirementIdList
      ? {
          ...jobRequirements,
          requirementList: jobRequirements.requirementList.filter((r) =>
            requirementIdList.includes(r.id),
          ),
        }
      : jobRequirements;

    const response = await this.llmService.invokeStructured(
      'ats',
      ATS_ASSESS_SYSTEM_PROMPT,
      buildAtsAssessUserPrompt(targetRequirements, formatResumeLinesForPrompt(serialized), facts),
      assessmentOutputSchema,
      { promptVersion: ATS_ASSESS_PROMPT_VERSION, schemaName: 'requirement_assessment' },
    );

    const resultList = this.verifyResults(
      targetRequirements.requirementList,
      response.data,
      serialized,
    );
    const nameById = new Map(jobRequirements.requirementList.map((r) => [r.id, r.name]));

    return {
      improvementList: this.cleanFeedback(response.data.improvements, nameById),
      model: response.model,
      promptVersion: ATS_ASSESS_PROMPT_VERSION,
      recommendationList: this.cleanFeedback(response.data.recommendations, nameById),
      resultList: resultList.map((result) => ({
        ...result,
        note: this.replaceRequirementIds(result.note, nameById),
      })),
      seniorityFit: response.data.seniorityFit ?? 'unclear',
      seniorityReason: this.replaceRequirementIds(response.data.seniorityReason ?? '', nameById),
      strengthList: this.cleanFeedback(response.data.strengths, nameById),
      summary: this.replaceRequirementIds(response.data.summary ?? '', nameById),
    };
  }

  /**
   * Verifies AI results against the resume text and applies the code skill-match.
   */
  private verifyResults(
    requirementList: JobRequirement[],
    output: AssessmentOutput,
    serialized: SerializedResume,
  ): RequirementResult[] {
    const outputById = new Map<string, AssessmentOutput['results'][number]>();
    (output.results ?? []).forEach((result) => {
      const id = (result.requirementId ?? '').trim();
      if (!outputById.has(id)) {
        outputById.set(id, result);
      }
    });

    let downgradedCount = 0;
    let missingCount = 0;

    const resultList = requirementList.map((requirement): RequirementResult => {
      const raw = outputById.get(requirement.id);
      let result: RequirementResult;

      if (!raw) {
        missingCount += 1;
        result = {
          evidenceList: [],
          note: 'Not found in your resume.',
          requirementId: requirement.id,
          source: 'ai',
          status: 'not_met',
        };
      } else {
        const evidenceList = this.verifyEvidence(raw.evidence, serialized);
        const isClaimedPresent = raw.status === 'met' || raw.status === 'partial';
        if (isClaimedPresent && evidenceList.length === 0) {
          downgradedCount += 1;
          result = {
            evidenceList: [],
            note: 'No clear evidence found in your resume.',
            requirementId: requirement.id,
            source: 'ai',
            status: 'not_met',
          };
        } else {
          result = {
            evidenceList: raw.status === 'not_met' ? [] : evidenceList,
            note: (raw.note ?? '').trim(),
            requirementId: requirement.id,
            source: 'ai',
            status: raw.status,
          };
        }
      }

      return this.applySkillMatch(requirement, result, serialized);
    });

    if (downgradedCount > 0 || missingCount > 0) {
      this.logger.warn(
        `Assessor: ${downgradedCount} result(s) downgraded for missing evidence, ${missingCount} requirement(s) not returned by the AI.`,
      );
    }
    return resultList;
  }

  /**
   * Keeps evidence whose quote is really in the resume. If the quote is not on the
   * cited line but is on another line, the line id is corrected.
   */
  private verifyEvidence(
    rawEvidenceList: AssessmentOutput['results'][number]['evidence'],
    serialized: SerializedResume,
  ): RequirementEvidence[] {
    const verifiedList: RequirementEvidence[] = [];

    for (const raw of rawEvidenceList ?? []) {
      const quote = (raw.quote ?? '').trim();
      const citedLine = serialized.lineById.get((raw.lineId ?? '').trim());
      const line =
        citedLine && isQuoteInText(citedLine.text, quote)
          ? citedLine
          : serialized.lineList.find((candidate) => isQuoteInText(candidate.text, quote));

      if (line && !verifiedList.some((e) => e.lineId === line.id)) {
        verifiedList.push({ lineId: line.id, quote });
      }
      if (verifiedList.length >= MAX_EVIDENCE_PER_REQUIREMENT) {
        break;
      }
    }
    return verifiedList;
  }

  /**
   * A skill-like requirement that matches a term the candidate lists (skill, project
   * tool, language, certificate) is "met", whatever the AI said. Pure code, no AI call:
   * also used when rescoring a tailored resume.
   */
  applySkillMatch(
    requirement: JobRequirement,
    result: RequirementResult,
    serialized: SerializedResume,
  ): RequirementResult {
    const kindList = TERM_KINDS_BY_CATEGORY[requirement.category];
    if (!kindList || !SKILL_CATEGORY_LIST.includes(requirement.category) || result.status === 'met') {
      return result;
    }

    const nameList = [requirement.name, ...requirement.aliasList];
    const matchedTerm = serialized.termList.find(
      (term) =>
        kindList.includes(term.kind) &&
        nameList.some((name) => isSkillCoveredByCandidate(name, [term.term])),
    );
    if (!matchedTerm) {
      return result;
    }

    return {
      evidenceList: [{ lineId: matchedTerm.lineId, quote: matchedTerm.term }],
      note: `Listed in your resume as "${matchedTerm.term}".`,
      requirementId: requirement.id,
      source: 'skill_match',
      status: 'met',
    };
  }

  /**
   * Keeps non-empty feedback text, replaces any leaked requirement ids with names,
   * and caps the count.
   */
  private cleanFeedback(
    itemList: AssessmentOutput['strengths'],
    nameById: Map<string, string>,
  ): string[] {
    return (itemList ?? [])
      .map((item) => this.replaceRequirementIds(item.text ?? '', nameById))
      .filter((text) => text.length > 0)
      .slice(0, MAX_FEEDBACK_ITEMS);
  }

  /** Users never see ids like "R3": replace each known id with the requirement name. */
  private replaceRequirementIds(text: string, nameById: Map<string, string>): string {
    return text.replace(/\bR\d+\b/g, (match) => nameById.get(match) ?? match).trim();
  }
}
