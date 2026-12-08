import { Injectable, Logger } from '@nestjs/common';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';

import { AiUnavailableException } from './ai-unavailable.exception';
import { findStrictSchemaIssues } from './strict-schema.util';

/**
 * The AI tasks in the app. Each task can use its own model, so cheap steps run on a
 * small model and quality-critical steps run on a stronger one.
 */
export type LlmTask = 'ats' | 'jd_parser' | 'refine' | 'tailor';

interface LlmTaskConfig {
  /** Env variable that names the model for this task. */
  modelEnvKey: string;
  /** Low temperature for judging (repeatable), a little higher for rewriting. */
  temperature: number;
}

const TASK_CONFIG: Record<LlmTask, LlmTaskConfig> = {
  ats: { modelEnvKey: 'OPENAI_MODEL_ATS', temperature: 0 },
  jd_parser: { modelEnvKey: 'OPENAI_MODEL_JD_PARSER', temperature: 0 },
  refine: { modelEnvKey: 'OPENAI_MODEL_REFINE', temperature: 0.2 },
  tailor: { modelEnvKey: 'OPENAI_MODEL_TAILOR', temperature: 0.2 },
};

/** Used when neither the task's model env nor OPENAI_MODEL is set. */
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

/** Fixed seed: with temperature 0 it makes repeated calls as stable as OpenAI allows. */
const LLM_SEED = 42;
const LLM_TIMEOUT_MS = 60_000;
const LLM_MAX_RETRIES = 2;

export interface LlmCallOptions {
  /** Version of the prompt, e.g. "ats-assess@2.0.0". Logged and stored with results. */
  promptVersion: string;
  /** Name of the output schema sent to OpenAI (letters, digits, "_" only). */
  schemaName: string;
}

export interface LlmTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

/** Running totals for one task since the process started (or since resetUsage). */
export interface LlmUsageTotals {
  callCount: number;
  failureCount: number;
  inputTokens: number;
  outputTokens: number;
  totalLatencyMs: number;
}

export interface LlmCallResult<T> {
  data: T;
  latencyMs: number;
  model: string;
  promptVersion: string;
  usage: LlmTokenUsage | null;
}

/**
 * Single entry point for every LLM call in the backend.
 *
 * - Picks the model per task from env (OPENAI_MODEL_<TASK> -> OPENAI_MODEL -> default).
 * - Uses OpenAI strict structured outputs, so the reply always matches the schema.
 * - Applies timeout, retries, temperature and seed in one place.
 * - Logs task, model, prompt version, tokens and latency. It NEVER logs prompt or
 *   resume/JD text, which can contain personal data.
 * - Throws AiUnavailableException (HTTP 503) when the call fails after retries.
 */
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);

  /** Per-task usage totals, for monitoring and the AI eval report. Never holds text. */
  private readonly usageByTask = new Map<LlmTask, LlmUsageTotals>();

  /** Schemas already checked for strict-mode problems (checked once per schema). */
  private readonly checkedSchemaSet = new WeakSet<z.ZodTypeAny>();

  /**
   * Returns the model name for a task: OPENAI_MODEL_<TASK>, then OPENAI_MODEL,
   * then the default.
   */
  getModelName(task: LlmTask): string {
    const taskModel = process.env[TASK_CONFIG[task].modelEnvKey]?.trim();
    const sharedModel = process.env.OPENAI_MODEL?.trim();
    return taskModel || sharedModel || DEFAULT_OPENAI_MODEL;
  }

  /**
   * Calls the model and returns output parsed against the given zod schema.
   *
   * The schema must be strict-mode compatible (see findStrictSchemaIssues):
   * use .nullable() instead of .optional()/.default(), and no transforms or records.
   */
  async invokeStructured<TSchema extends z.ZodTypeAny>(
    task: LlmTask,
    systemPrompt: string,
    userPrompt: string,
    schema: TSchema,
    options: LlmCallOptions,
  ): Promise<LlmCallResult<z.infer<TSchema>>> {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new AiUnavailableException('The AI service is not configured.');
    }

    this.validateSchemaOnce(schema, options.schemaName);

    const model = this.getModelName(task);
    const startedAt = Date.now();

    try {
      const chatModel = new ChatOpenAI({
        apiKey,
        maxRetries: LLM_MAX_RETRIES,
        model,
        modelKwargs: { seed: LLM_SEED },
        temperature: TASK_CONFIG[task].temperature,
        timeout: LLM_TIMEOUT_MS,
      });

      // Strict structured output through a forced function call.
      // Do NOT switch to method 'jsonSchema': in this install it goes through the OpenAI
      // SDK's zodResponseFormat helper, which turns our zod 3 schemas into an EMPTY
      // JSON schema (checked with openai@4.104.0 + zod@3.25.76). The function-calling
      // path uses LangChain's own converter, which produces the full strict schema.
      const structuredModel = chatModel.withStructuredOutput(schema, {
        includeRaw: true,
        method: 'functionCalling',
        name: options.schemaName,
        strict: true,
      });

      const response = await structuredModel.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(userPrompt),
      ]);

      const latencyMs = Date.now() - startedAt;
      const usage = this.readTokenUsage(response?.raw);

      if (response?.parsed === null || response?.parsed === undefined) {
        throw new Error('The model returned no parsable output (possibly a refusal).');
      }

      this.recordUsage(task, { isFailure: false, latencyMs, usage });
      this.logger.log(
        `LLM call ok task=${task} model=${model} prompt=${options.promptVersion} ` +
          `tokens_in=${usage?.inputTokens ?? '?'} tokens_out=${usage?.outputTokens ?? '?'} ` +
          `latency_ms=${latencyMs}`,
      );

      return {
        data: response.parsed as z.infer<TSchema>,
        latencyMs,
        model,
        promptVersion: options.promptVersion,
        usage,
      };
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      this.recordUsage(task, { isFailure: true, latencyMs, usage: null });
      this.logger.error(
        `LLM call failed task=${task} model=${model} prompt=${options.promptVersion} ` +
          `latency_ms=${latencyMs} error="${error instanceof Error ? error.message : 'Unknown error'}"`,
      );
      throw new AiUnavailableException();
    }
  }

  /**
   * Usage totals per task (calls, failures, tokens, latency) since start or last reset.
   */
  getUsageSummary(): Partial<Record<LlmTask, LlmUsageTotals>> {
    const summary: Partial<Record<LlmTask, LlmUsageTotals>> = {};
    this.usageByTask.forEach((totals, task) => {
      summary[task] = { ...totals };
    });
    return summary;
  }

  /** Clears the usage totals. */
  resetUsage(): void {
    this.usageByTask.clear();
  }

  private recordUsage(
    task: LlmTask,
    call: { isFailure: boolean; latencyMs: number; usage: LlmTokenUsage | null },
  ): void {
    const totals = this.usageByTask.get(task) ?? {
      callCount: 0,
      failureCount: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalLatencyMs: 0,
    };
    totals.callCount += 1;
    totals.failureCount += call.isFailure ? 1 : 0;
    totals.inputTokens += call.usage?.inputTokens ?? 0;
    totals.outputTokens += call.usage?.outputTokens ?? 0;
    totals.totalLatencyMs += call.latencyMs;
    this.usageByTask.set(task, totals);
  }

  /**
   * True when an OpenAI API key is configured.
   */
  isAvailable(): boolean {
    return Boolean(process.env.OPENAI_API_KEY?.trim());
  }

  /**
   * Whether the rule-based heuristic engine may stand in for the AI.
   * Allowed when no API key is configured (local development), or when
   * AI_ALLOW_HEURISTIC_FALLBACK=true is set explicitly. Otherwise an AI failure
   * must surface as an error, not as a silently weaker result.
   */
  isHeuristicFallbackAllowed(): boolean {
    if (!this.isAvailable()) {
      return true;
    }
    return process.env.AI_ALLOW_HEURISTIC_FALLBACK?.trim().toLowerCase() === 'true';
  }

  /**
   * Reads token counts from the raw model message, when the provider returns them.
   */
  private readTokenUsage(rawMessage: unknown): LlmTokenUsage | null {
    const usageMetadata = (rawMessage as AIMessage | undefined)?.usage_metadata;
    if (!usageMetadata) {
      return null;
    }
    return {
      inputTokens: usageMetadata.input_tokens ?? 0,
      outputTokens: usageMetadata.output_tokens ?? 0,
      totalTokens: usageMetadata.total_tokens ?? 0,
    };
  }

  /**
   * Fails fast (as a developer error, not a 503) when a schema uses features that
   * OpenAI strict mode rejects. Checked once per schema object.
   */
  private validateSchemaOnce(schema: z.ZodTypeAny, schemaName: string): void {
    if (this.checkedSchemaSet.has(schema)) {
      return;
    }
    const issueList = findStrictSchemaIssues(schema);
    if (issueList.length > 0) {
      throw new Error(
        `Schema "${schemaName}" is not compatible with OpenAI strict mode: ${issueList.join('; ')}`,
      );
    }
    this.checkedSchemaSet.add(schema);
  }
}
