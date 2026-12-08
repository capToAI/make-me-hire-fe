import { Injectable, Logger } from '@nestjs/common';

import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';

import {
  ATS_CHECK_SYSTEM_PROMPT,
  buildAtsCheckUserPrompt,
} from '../prompt/ats-check.prompt';
import { AtsAnalyzerTool } from './tools/ats-analyzer.tool';
import { isSkillCoveredByCandidate } from '../utils/skill-aliases';

/**
 * Zod schema defining the expected structured response from the LLM for ATS analysis.
 */
const atsAnalysisZodSchema = z.object({
  score: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe('ATS compatibility score between 0 and 100'),
  rank: z
    .enum([
      'Excellent Match',
      'Strong Match',
      'Good Match',
      'Moderate Match',
      'Low Match',
    ])
    .describe('Match classification rank based on the score'),
  summary: z
    .string()
    .describe('Concise summary explaining how well the resume matches the job description'),
  matchedKeywords: z
    .array(z.string())
    .describe('Exhaustive list of keywords, methodologies, and concepts found in both the resume and the job description'),
  missingKeywords: z
    .array(z.string())
    .describe('Exhaustive, comprehensive list of all important keywords, methodologies, and domain concepts in the job description missing or weak in the resume'),
  matchedSkills: z
    .array(z.string())
    .describe('Specific technical and professional skills matched between resume and job description'),
  missingSkills: z
    .array(z.string())
    .describe('Exhaustive, comprehensive list of all requested technical skills, frameworks, tools, and platforms in the job description missing from the resume'),
  strengths: z
    .array(z.string())
    .describe('2 to 4 bullet points highlighting resume strengths for this job'),
  improvements: z
    .array(z.string())
    .describe('2 to 4 bullet points highlighting specific resume improvement areas'),
  recommendations: z
    .array(z.string())
    .describe('2 to 4 actionable recommendations for tailoring the resume'),
});

/**
 * Which engine produced a result: the LLM, or the rule-based heuristic analyzer.
 * Scores from different engines are not comparable with each other.
 */
export type AtsEngine = 'ai' | 'heuristic';

export type AtsAnalysisData = z.infer<typeof atsAnalysisZodSchema> & {
  engine: AtsEngine;
};

type AtsAnalysisLlmOutput = z.infer<typeof atsAnalysisZodSchema>;

/**
 * LangChain-powered AI Agent dedicated to conducting ATS resume evaluations.
 */
@Injectable()
export class AtsCheckAgent {
  private readonly logger = new Logger(AtsCheckAgent.name);

  constructor(private readonly analyzerTool: AtsAnalyzerTool) {}

  /**
   * Evaluates a candidate resume against a job description using LLM or deterministic fallback.
   *
   * @param {string} resumeText - Textual structured representation of the candidate resume.
   * @param {string} jobDescription - Target employer job description.
   * @param {{ name?: string; position?: string }} metadata - Resume title and position context.
   * @param {string[]} candidateExplicitSkills - Pre-extracted skills directly from the resume JSON.
   * @returns {Promise<AtsAnalysisData>} Structured ATS score and analysis metrics.
   */
  async analyzeResume(
    resumeText: string,
    jobDescription: string,
    metadata?: { name?: string; position?: string },
    candidateExplicitSkills: string[] = [],
  ): Promise<AtsAnalysisData> {
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      this.logger.warn(
        'OPENAI_API_KEY not configured. Falling back to deterministic heuristic ATS analysis.',
      );
      return this.analyzeWithHeuristic(
        resumeText,
        jobDescription,
        metadata,
        candidateExplicitSkills,
      );
    }

    try {
      this.logger.log(
        `Invoking AI ATS Check Agent for resume "${metadata?.name || 'Resume'}" against ${jobDescription.length} char JD`,
      );

      const model = new ChatOpenAI({
        modelName: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        // Scoring must be repeatable: same resume + same JD should give the same result.
        // Temperature 0 plus a fixed seed reduces (but does not remove) run-to-run noise.
        temperature: 0,
        modelKwargs: { seed: 42 },
        openAIApiKey: apiKey,
      });

      const structuredLlm = model.withStructuredOutput(atsAnalysisZodSchema, {
        name: 'ats_resume_analysis',
        method: 'functionCalling',
      });

      const result = (await structuredLlm.invoke([
        new SystemMessage(ATS_CHECK_SYSTEM_PROMPT),
        new HumanMessage(buildAtsCheckUserPrompt(resumeText, jobDescription)),
      ])) as AtsAnalysisLlmOutput;

      if (!result || typeof result.score !== 'number') {
        throw new Error('LLM returned an invalid or empty ATS score analysis.');
      }

      // Clamp score safely within 0 - 100
      const clampedScore = Math.max(0, Math.min(100, Math.round(result.score)));
      const derivedRank = this.analyzerTool.getRankFromScore(clampedScore);

      // Sanitize and ensure strict mutual exclusion between matched and missing
      const matchedSkills = Array.from(new Set(result.matchedSkills || []));
      const matchedKeywords = Array.from(new Set(result.matchedKeywords || []));

      // Extract detected skills from candidate resume and combine with explicit skills
      const detectedResumeSkills = this.analyzerTool.extractSkillsFromResume(
        resumeText,
        candidateExplicitSkills,
      );
      const allCandidateSkills = Array.from(
        new Set([...candidateExplicitSkills, ...detectedResumeSkills, ...matchedSkills]),
      );

      // Build lowercase lookup set of all matched tokens
      const matchedTokensLower = new Set([
        ...matchedSkills.map((s) => s.toLowerCase().trim()),
        ...matchedKeywords.map((k) => k.toLowerCase().trim()),
      ]);

      // Filter missingSkills: exclude anything already matched, detected in resume, or covered by alias
      const missingSkills = Array.from(new Set(result.missingSkills || [])).filter(
        (sk) => {
          const lower = sk.toLowerCase().trim();
          if (matchedTokensLower.has(lower)) return false;
          if (isSkillCoveredByCandidate(sk, allCandidateSkills)) return false;
          return true;
        },
      );

      // Filter missingKeywords: exclude anything matched or covered by candidate skills
      const missingKeywords = Array.from(new Set(result.missingKeywords || [])).filter(
        (kw) => {
          const lower = kw.toLowerCase().trim();
          if (matchedTokensLower.has(lower)) return false;
          if (isSkillCoveredByCandidate(kw, allCandidateSkills)) return false;
          return true;
        },
      );

      return {
        score: clampedScore,
        // Always derive the rank from the score in code, so the two can never disagree.
        rank: derivedRank,
        summary: result.summary.trim(),
        matchedKeywords,
        missingKeywords,
        matchedSkills,
        missingSkills,
        strengths: result.strengths || [],
        improvements: result.improvements || [],
        recommendations: result.recommendations || [],
        engine: 'ai',
      };
    } catch (error) {
      this.logger.error(
        `ATS agent LLM invocation failed: ${error instanceof Error ? error.message : 'Unknown error'}. Utilizing heuristic analyzer fallback.`,
      );
      // Fall back to the deterministic analyzer. The result is flagged as 'heuristic'
      // so callers never compare it with an AI-produced score.
      return this.analyzeWithHeuristic(
        resumeText,
        jobDescription,
        metadata,
        candidateExplicitSkills,
      );
    }
  }

  /**
   * Runs the rule-based analyzer directly. Used for the no-API-key fallback and when
   * two scores must come from the same engine to be compared.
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
}
