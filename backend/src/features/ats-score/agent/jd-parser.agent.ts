import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { LlmService } from '../../../shared/ai/llm.service';
import { prepareJobDescription } from '../../../shared/ai/prompt-input.util';
import {
  JOB_SENIORITY_LIST,
  JobRequirement,
  JobRequirements,
  REQUIREMENT_CATEGORY_LIST,
  REQUIREMENT_IMPORTANCE_LIST,
} from '../models/job-requirements.interface';
import {
  JD_PARSER_PROMPT_VERSION,
  JD_PARSER_SYSTEM_PROMPT,
  buildJdParserUserPrompt,
} from '../prompt/jd-parser.prompt';
import { areSkillsEquivalent } from '../utils/skill-aliases';
import { containsWholePhrase, isQuoteInText, normalizeForMatch } from '../utils/text-match.util';

const LISTED_ITEM_SECTION_LIST = ['required', 'preferred', 'duty', 'other'] as const;

/** Strict-mode output schema (no optional/default: nullable instead). */
export const jdParserOutputSchema = z.object({
  isJobDescription: z.boolean().describe('False if the text is not a job posting or role description'),
  roleTitle: z.string().nullable().describe('Job title as written, or null'),
  seniority: z.enum(JOB_SENIORITY_LIST),
  minYearsExperience: z
    .number()
    .nullable()
    .describe('Smallest total years of experience asked for, or null'),
  companyName: z.string().nullable().describe('Hiring company name if stated, or null'),
  // Listed BEFORE requirements on purpose: the model writes fields in schema order, so it
  // copies every item first and then turns each one into a requirement. This stops it
  // from skipping short items such as "Bank reconciliation".
  listedItems: z.array(
    z.object({
      number: z.number().describe('1, 2, 3, ... in order'),
      text: z.string().describe('The item exactly as written (first 30 words if longer)'),
      section: z.enum(LISTED_ITEM_SECTION_LIST),
    }),
  ),
  requirements: z.array(
    z.object({
      name: z.string().describe('Short standard name, 1-6 words'),
      category: z.enum(REQUIREMENT_CATEGORY_LIST),
      importance: z.enum(REQUIREMENT_IMPORTANCE_LIST),
      evidenceQuote: z.string().describe('Exact 5-25 word copy from the job description, or the whole line if shorter'),
      aliases: z.array(z.string()).describe('Up to 4 exact equivalents; empty if none'),
      sourceItemNumbers: z.array(z.number()).describe('Numbers of the listedItems it comes from'),
    }),
  ),
});

type JdParserOutput = z.infer<typeof jdParserOutputSchema>;

/** Hard cap so one very long JD cannot produce an unbounded requirement list. */
const MAX_REQUIREMENT_COUNT = 40;
const MAX_ALIAS_COUNT = 4;
const MAX_YEARS = 50;

const CACHE_MAX_ENTRY_COUNT = 200;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  expiresAt: number;
  value: JobRequirements;
}

/**
 * Turns a job description into a verified requirement list.
 *
 * The AI proposes requirements; code then keeps only those whose quote (or name)
 * really appears in the job description, merges duplicates, cleans aliases and
 * assigns stable ids R1..Rn. Results are cached per JD text + prompt version, so the
 * ATS check and the tailor for the same JD score against the SAME requirements.
 */
@Injectable()
export class JdParserAgent {
  private readonly logger = new Logger(JdParserAgent.name);

  /** In-memory LRU cache. Map keeps insertion order; re-insert on read = most recent. */
  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly llmService: LlmService) {}

  /**
   * Parses and verifies the requirements of a job description.
   *
   * @throws BadRequestException when the text is not a job description, or has no
   *   clear requirements.
   * @throws AiUnavailableException when the AI call fails.
   */
  async parse(jobDescription: string): Promise<JobRequirements> {
    const prepared = prepareJobDescription(jobDescription);
    const cacheKey = `${prepared.hash}:${JD_PARSER_PROMPT_VERSION}`;

    const cached = this.readCache(cacheKey);
    if (cached) {
      return cached;
    }

    const response = await this.llmService.invokeStructured(
      'jd_parser',
      JD_PARSER_SYSTEM_PROMPT,
      buildJdParserUserPrompt(prepared.text),
      jdParserOutputSchema,
      { promptVersion: JD_PARSER_PROMPT_VERSION, schemaName: 'job_requirements' },
    );

    if (!response.data.isJobDescription) {
      throw new BadRequestException(
        'This does not look like a job description. Please paste the full job posting.',
      );
    }

    const requirementList = this.verifyRequirements(response.data, prepared.text);
    this.logCoverageGaps(response.data, prepared.text);
    if (requirementList.length === 0) {
      throw new BadRequestException(
        'We could not find clear requirements in this job description. Please paste the full job posting, including the requirements section.',
      );
    }

    const minYears = response.data.minYearsExperience;
    const value: JobRequirements = {
      companyName: cleanText(response.data.companyName) || null,
      isTruncated: prepared.isTruncated,
      jdHash: prepared.hash,
      minYearsExperience:
        typeof minYears === 'number' && minYears > 0 && minYears <= MAX_YEARS ? minYears : null,
      promptVersion: JD_PARSER_PROMPT_VERSION,
      requirementList,
      roleTitle: cleanText(response.data.roleTitle) || null,
      seniority: response.data.seniority,
    };

    this.writeCache(cacheKey, value);
    return value;
  }

  /**
   * Keeps requirements backed by the job description text, merges duplicates,
   * cleans aliases and assigns ids.
   */
  private verifyRequirements(output: JdParserOutput, jobDescription: string): JobRequirement[] {
    const keptList: Omit<JobRequirement, 'id'>[] = [];
    let droppedCount = 0;

    for (const raw of output.requirements ?? []) {
      const name = cleanText(raw.name);
      if (!name) {
        droppedCount += 1;
        continue;
      }

      // The quote must be in the JD. If the AI paraphrased the quote, accept the
      // requirement only when its name itself is in the JD.
      const quote = cleanText(raw.evidenceQuote);
      const isBacked = isQuoteInText(jobDescription, quote) || containsWholePhrase(jobDescription, name);
      if (!isBacked) {
        droppedCount += 1;
        continue;
      }

      const aliasList = this.cleanAliases(name, raw.aliases ?? []);
      const duplicate = keptList.find(
        (kept) =>
          normalizeForMatch(kept.name) === normalizeForMatch(name) ||
          (kept.category === raw.category && areSkillsEquivalent(kept.name, name)),
      );

      if (duplicate) {
        // Merge: the stronger importance wins; aliases are combined.
        if (raw.importance === 'must_have') {
          duplicate.importance = 'must_have';
        }
        duplicate.aliasList = this.cleanAliases(duplicate.name, [...duplicate.aliasList, name, ...aliasList]);
        continue;
      }

      keptList.push({
        aliasList,
        category: raw.category,
        evidenceQuote: isQuoteInText(jobDescription, quote) ? quote : name,
        importance: raw.importance,
        name,
      });
    }

    if (droppedCount > 0) {
      this.logger.warn(`JD parser: dropped ${droppedCount} requirement(s) not found in the job description.`);
    }

    // Keep must-haves first if the list must be cut.
    const limitedList =
      keptList.length > MAX_REQUIREMENT_COUNT
        ? [
            ...keptList.filter((r) => r.importance === 'must_have'),
            ...keptList.filter((r) => r.importance !== 'must_have'),
          ].slice(0, MAX_REQUIREMENT_COUNT)
        : keptList;

    return limitedList.map((requirement, index) => ({ ...requirement, id: `R${index + 1}` }));
  }

  /**
   * Logs (counts only, never JD text) the "required" and "preferred" items the AI listed
   * but did not turn into any requirement. Items not found in the JD are ignored, so an
   * invented item cannot hide or create a gap. Code never adds a requirement here: it
   * would have to guess the category and importance, which decide the score.
   */
  private logCoverageGaps(output: JdParserOutput, jobDescription: string): void {
    const referencedSet = new Set<number>(
      (output.requirements ?? []).flatMap((requirement) => requirement.sourceItemNumbers ?? []),
    );
    const needList = (output.listedItems ?? []).filter(
      (item) =>
        (item.section === 'required' || item.section === 'preferred') &&
        isQuoteInText(jobDescription, cleanText(item.text)),
    );
    const gapList = needList.filter((item) => !referencedSet.has(item.number));
    if (gapList.length > 0) {
      const requiredGapCount = gapList.filter((item) => item.section === 'required').length;
      this.logger.warn(
        `JD parser: ${gapList.length} of ${needList.length} listed item(s) have no requirement ` +
          `(required=${requiredGapCount}, preferred=${gapList.length - requiredGapCount}).`,
      );
    }
  }

  /**
   * Removes empty aliases, aliases equal to the name, and duplicates; caps the count.
   */
  private cleanAliases(name: string, aliasList: string[]): string[] {
    const seen = new Set<string>([normalizeForMatch(name)]);
    const result: string[] = [];
    for (const alias of aliasList) {
      const value = cleanText(alias);
      const key = normalizeForMatch(value);
      if (value && key && !seen.has(key)) {
        seen.add(key);
        result.push(value);
      }
    }
    return result.slice(0, MAX_ALIAS_COUNT);
  }

  private readCache(key: string): JobRequirements | null {
    const entry = this.cache.get(key);
    if (!entry) {
      return null;
    }
    this.cache.delete(key);
    if (entry.expiresAt < Date.now()) {
      return null;
    }
    this.cache.set(key, entry);
    return entry.value;
  }

  private writeCache(key: string, value: JobRequirements): void {
    this.cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
    while (this.cache.size > CACHE_MAX_ENTRY_COUNT) {
      const oldestKey = this.cache.keys().next().value as string;
      this.cache.delete(oldestKey);
    }
  }
}

function cleanText(value: string | null | undefined): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}
