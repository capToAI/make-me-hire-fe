import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { AiUnavailableException } from '../../../shared/ai/ai-unavailable.exception';
import {
  AddedFact,
  countWords,
  findAddedFact,
  keepAllowedBold,
} from '../../../shared/ai/fact-check.util';
import { LlmService } from '../../../shared/ai/llm.service';
import {
  BULLETS_REFINE_PROMPT_VERSION,
  BULLETS_REFINE_SYSTEM_PROMPT,
  buildBulletsRefineUserPrompt,
} from '../prompt/project-bullets-refinement.prompt';
import {
  SUMMARY_REFINE_PROMPT_VERSION,
  SUMMARY_REFINE_SYSTEM_PROMPT,
  buildSummaryRefineUserPrompt,
} from '../prompt/summary-refinement.prompt';

/** Strict-mode output schemas. */
export const refinedSummaryOutputSchema = z.object({
  refinedSummary: z.string().describe('The refined summary text only'),
});

export const refinedBulletsOutputSchema = z.object({
  refinedBullets: z.array(
    z.object({
      draftNumber: z.number().describe('Number of the draft bullet this comes from (1..N)'),
      text: z.string().describe('The refined bullet text'),
    }),
  ),
});

export interface SummaryRefineResult {
  /** Plain-language note for the user, e.g. the original text was kept. */
  notice: string | null;
  text: string;
}

export interface BulletsRefineResult {
  /** Same length and order as the input bullets. */
  bulletList: string[];
  notice: string | null;
}

/** Summary attempts: the first try, plus one retry that is told what was wrong. */
const MAX_SUMMARY_ATTEMPTS = 2;
const MAX_SUMMARY_BOLD = 3;
const MAX_BULLET_BOLD = 2;

const NO_AI_SUMMARY_NOTICE =
  'AI is not available right now, so only spacing and punctuation were fixed.';
const NO_SAFE_SUMMARY_NOTICE =
  'No safe improvement was found: the AI version added details that are not in your summary, so your original text was kept.';
const NO_AI_BULLETS_NOTICE = 'AI is not available right now, so your bullets were not changed.';

/**
 * Refines a resume summary and project bullets without changing facts.
 *
 * The AI only rewrites wording. Code then checks the answer against the original:
 * no new numbers or tool-like terms (C++, AWS, KPIs...), sensible length, and bold only
 * on phrases that are already in the text (summary) or on tools/numbers (bullets).
 * - Summary: if the check fails, the AI gets one retry with the reason; if that also
 *   fails, the original text is kept and the user is told.
 * - Bullets: matched one to one with the drafts by number; a bullet that fails keeps
 *   its original text.
 */
@Injectable()
export class SummaryRefinerAgent {
  private readonly logger = new Logger(SummaryRefinerAgent.name);

  constructor(private readonly llmService: LlmService) {}

  /**
   * @throws AiUnavailableException when the AI fails and the heuristic fallback is not allowed.
   */
  async refineSummary(summary: string): Promise<SummaryRefineResult> {
    const original = normalizeSpaces(summary);
    if (!original) {
      return { notice: null, text: '' };
    }
    if (!this.llmService.isAvailable()) {
      return { notice: NO_AI_SUMMARY_NOTICE, text: this.fallbackRefine(original) };
    }

    try {
      let previousProblem: string | undefined;
      for (let attempt = 1; attempt <= MAX_SUMMARY_ATTEMPTS; attempt += 1) {
        const response = await this.llmService.invokeStructured(
          'refine',
          SUMMARY_REFINE_SYSTEM_PROMPT,
          buildSummaryRefineUserPrompt(original, previousProblem),
          refinedSummaryOutputSchema,
          { promptVersion: SUMMARY_REFINE_PROMPT_VERSION, schemaName: 'refined_summary' },
        );
        const candidate = this.cleanSummary(response.data.refinedSummary ?? '', original);
        const problem = this.findSummaryProblem(candidate, original);
        if (!problem) {
          return { notice: null, text: candidate };
        }
        // Log only the kind of problem, never the text.
        this.logger.warn(`Summary refine attempt ${attempt} rejected: ${problem.kind}.`);
        previousProblem = problem.message;
      }
      // Return the user's text exactly (line breaks included): nothing was changed.
      return { notice: NO_SAFE_SUMMARY_NOTICE, text: summary.trim() };
    } catch (error) {
      if (error instanceof AiUnavailableException && this.llmService.isHeuristicFallbackAllowed()) {
        return { notice: NO_AI_SUMMARY_NOTICE, text: this.fallbackRefine(original) };
      }
      throw error;
    }
  }

  /**
   * No-AI cleanup: normalises spacing, capitalises the first letter and ends with a
   * full stop. Never changes words.
   */
  fallbackRefine(text: string): string {
    const cleaned = normalizeSpaces(text);
    if (!cleaned) {
      return '';
    }
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    return /[.!?]$/.test(formatted) ? formatted : `${formatted}.`;
  }

  /**
   * @throws AiUnavailableException when the AI fails and the heuristic fallback is not allowed.
   */
  async refineProjectBullets(
    projectName?: string,
    technologies?: string[],
    bullets: string[] = [],
  ): Promise<BulletsRefineResult> {
    const draftList = bullets.map(normalizeSpaces).filter(Boolean);
    if (draftList.length === 0) {
      return { bulletList: [], notice: null };
    }
    const toolList = (technologies ?? []).map(normalizeSpaces).filter(Boolean);

    if (!this.llmService.isAvailable()) {
      return { bulletList: draftList, notice: NO_AI_BULLETS_NOTICE };
    }

    try {
      const response = await this.llmService.invokeStructured(
        'refine',
        BULLETS_REFINE_SYSTEM_PROMPT,
        buildBulletsRefineUserPrompt(projectName ?? '', toolList, draftList),
        refinedBulletsOutputSchema,
        { promptVersion: BULLETS_REFINE_PROMPT_VERSION, schemaName: 'refined_bullets' },
      );

      // One answer per draft number; the first one wins.
      const textByNumber = new Map<number, string>();
      (response.data.refinedBullets ?? []).forEach((item) => {
        const draftNumber = Number(item.draftNumber);
        if (Number.isInteger(draftNumber) && !textByNumber.has(draftNumber)) {
          textByNumber.set(draftNumber, item.text ?? '');
        }
      });

      let keptCount = 0;
      const bulletList = draftList.map((draft, index) => {
        const candidate = this.cleanBullet(textByNumber.get(index + 1) ?? '', toolList);
        if (!candidate || !this.isBulletSafe(candidate, draft, toolList)) {
          keptCount += 1;
          return draft;
        }
        return candidate;
      });

      if (keptCount > 0) {
        this.logger.warn(`Bullet refine: ${keptCount} of ${draftList.length} bullets kept the original text.`);
      }
      return {
        bulletList,
        notice:
          keptCount === 0
            ? null
            : keptCount === 1
              ? '1 bullet kept its original text because no safe improvement was found.'
              : `${keptCount} bullets kept their original text because no safe improvement was found.`,
      };
    } catch (error) {
      if (error instanceof AiUnavailableException && this.llmService.isHeuristicFallbackAllowed()) {
        return { bulletList: draftList, notice: NO_AI_BULLETS_NOTICE };
      }
      throw error;
    }
  }

  private cleanSummary(text: string, original: string): string {
    const cleaned = stripWrappingQuotes(normalizeSpaces(text));
    const lowerOriginal = original.toLowerCase().replace(/\*\*/g, '');
    return keepAllowedBold(
      cleaned,
      (phrase) => lowerOriginal.includes(phrase.trim().toLowerCase()),
      MAX_SUMMARY_BOLD,
    ).trim();
  }

  private findSummaryProblem(
    candidate: string,
    original: string,
  ): { kind: 'empty' | AddedFact['kind'] | 'length'; message: string } | null {
    if (!candidate) {
      return { kind: 'empty', message: 'it was empty' };
    }
    const addedFact = findAddedFact(candidate, original);
    if (addedFact) {
      return {
        kind: addedFact.kind,
        message: `it added "${addedFact.value}", which is not in the original summary`,
      };
    }
    const originalWordCount = countWords(original);
    if (
      countWords(candidate) > Math.max(100, Math.ceil(originalWordCount * 1.5)) ||
      candidate.length > Math.max(1200, Math.ceil(original.length * 1.5))
    ) {
      return { kind: 'length', message: 'it was too long' };
    }
    return null;
  }

  private cleanBullet(text: string, toolList: string[]): string {
    const cleaned = stripWrappingQuotes(
      normalizeSpaces(text).replace(/^(?:[-•*·▪●]|\d+[.)])\s+/u, ''),
    );
    const lowerToolList = toolList.map((tool) => tool.toLowerCase());
    return keepAllowedBold(
      cleaned,
      (phrase) =>
        /\p{Nd}/u.test(phrase) || lowerToolList.some((tool) => phrase.toLowerCase().includes(tool)),
      MAX_BULLET_BOLD,
    ).trim();
  }

  private isBulletSafe(candidate: string, draft: string, toolList: string[]): boolean {
    if (findAddedFact(candidate, `${draft}\n${toolList.join('\n')}`)) {
      return false;
    }
    const wordCount = countWords(candidate);
    const draftWordCount = countWords(draft);
    return (
      wordCount >= Math.min(6, draftWordCount) &&
      wordCount <= Math.max(40, draftWordCount) &&
      candidate.length <= Math.max(400, draft.length)
    );
  }
}

function normalizeSpaces(text: string): string {
  return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
}

function stripWrappingQuotes(text: string): string {
  const quoted = /^["“](.*)["”]$/u.exec(text);
  return quoted ? quoted[1].trim() : text;
}
