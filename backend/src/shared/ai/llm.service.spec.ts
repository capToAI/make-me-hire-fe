import { z } from 'zod';

import { AiUnavailableException } from './ai-unavailable.exception';
import { DEFAULT_OPENAI_MODEL, LlmService } from './llm.service';

const mockInvoke = jest.fn();
const mockWithStructuredOutput = jest.fn(() => ({ invoke: mockInvoke }));
const mockChatOpenAI = jest.fn();

jest.mock('@langchain/openai', () => ({
  ChatOpenAI: jest.fn().mockImplementation((fields: unknown) => {
    mockChatOpenAI(fields);
    return { withStructuredOutput: mockWithStructuredOutput };
  }),
}));

const ENV_KEY_LIST = [
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'OPENAI_MODEL_ATS',
  'OPENAI_MODEL_JD_PARSER',
  'OPENAI_MODEL_REFINE',
  'OPENAI_MODEL_TAILOR',
  'AI_ALLOW_HEURISTIC_FALLBACK',
];

const validSchema = z.object({
  answer: z.string(),
  note: z.string().nullable(),
});

const callOptions = { promptVersion: 'test@1.0.0', schemaName: 'test_output' };

describe('LlmService', () => {
  let service: LlmService;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    ENV_KEY_LIST.forEach((key) => {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    });
    process.env.OPENAI_API_KEY = 'test-key';
    mockInvoke.mockReset();
    mockWithStructuredOutput.mockClear();
    mockChatOpenAI.mockClear();
    service = new LlmService();
  });

  afterEach(() => {
    ENV_KEY_LIST.forEach((key) => {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    });
  });

  describe('getModelName', () => {
    it('uses the task model first, then OPENAI_MODEL, then the default', () => {
      expect(service.getModelName('ats')).toBe(DEFAULT_OPENAI_MODEL);

      process.env.OPENAI_MODEL = 'shared-model';
      expect(service.getModelName('ats')).toBe('shared-model');

      process.env.OPENAI_MODEL_ATS = 'ats-model';
      expect(service.getModelName('ats')).toBe('ats-model');
      expect(service.getModelName('tailor')).toBe('shared-model');
    });
  });

  describe('invokeStructured', () => {
    it('calls the model with strict function calling, task temperature, seed, timeout and retries', async () => {
      process.env.OPENAI_MODEL_TAILOR = 'tailor-model';
      mockInvoke.mockResolvedValue({
        parsed: { answer: 'ok', note: null },
        raw: { usage_metadata: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } },
      });

      const result = await service.invokeStructured(
        'tailor',
        'system',
        'user',
        validSchema,
        callOptions,
      );

      expect(mockChatOpenAI).toHaveBeenCalledWith(
        expect.objectContaining({
          maxRetries: 2,
          model: 'tailor-model',
          modelKwargs: { seed: 42 },
          temperature: 0.2,
          timeout: 60000,
        }),
      );
      expect(mockWithStructuredOutput).toHaveBeenCalledWith(validSchema, {
        includeRaw: true,
        method: 'functionCalling',
        name: 'test_output',
        strict: true,
      });
      expect(result.data).toEqual({ answer: 'ok', note: null });
      expect(result.model).toBe('tailor-model');
      expect(result.promptVersion).toBe('test@1.0.0');
      expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5, totalTokens: 15 });
    });

    it('uses temperature 0 for judging tasks', async () => {
      mockInvoke.mockResolvedValue({ parsed: { answer: 'ok', note: null }, raw: {} });

      await service.invokeStructured('ats', 's', 'u', validSchema, callOptions);
      await service.invokeStructured('jd_parser', 's', 'u', validSchema, callOptions);

      expect(mockChatOpenAI.mock.calls[0][0]).toMatchObject({ temperature: 0 });
      expect(mockChatOpenAI.mock.calls[1][0]).toMatchObject({ temperature: 0 });
    });

    it('keeps usage totals per task, including failures', async () => {
      mockInvoke
        .mockResolvedValueOnce({
          parsed: { answer: 'ok', note: null },
          raw: { usage_metadata: { input_tokens: 100, output_tokens: 20, total_tokens: 120 } },
        })
        .mockRejectedValueOnce(new Error('timeout'));

      await service.invokeStructured('ats', 's', 'u', validSchema, callOptions);
      await expect(service.invokeStructured('ats', 's', 'u', validSchema, callOptions)).rejects.toThrow(
        AiUnavailableException,
      );

      const summary = service.getUsageSummary();
      expect(summary.ats).toMatchObject({ callCount: 2, failureCount: 1, inputTokens: 100, outputTokens: 20 });
      expect(summary.tailor).toBeUndefined();

      service.resetUsage();
      expect(service.getUsageSummary()).toEqual({});
    });

    it('throws AiUnavailableException when no API key is set', async () => {
      delete process.env.OPENAI_API_KEY;

      await expect(
        service.invokeStructured('ats', 's', 'u', validSchema, callOptions),
      ).rejects.toThrow(AiUnavailableException);
      expect(mockChatOpenAI).not.toHaveBeenCalled();
    });

    it('throws AiUnavailableException when the model call fails', async () => {
      mockInvoke.mockRejectedValue(new Error('timeout'));

      await expect(
        service.invokeStructured('ats', 's', 'u', validSchema, callOptions),
      ).rejects.toThrow(AiUnavailableException);
    });

    it('throws AiUnavailableException when the model returns no parsed output', async () => {
      mockInvoke.mockResolvedValue({ parsed: null, raw: {} });

      await expect(
        service.invokeStructured('ats', 's', 'u', validSchema, callOptions),
      ).rejects.toThrow(AiUnavailableException);
    });

    it('rejects a schema that strict mode cannot accept, before calling the model', async () => {
      const looseSchema = z.object({ answer: z.string().optional() });

      await expect(
        service.invokeStructured('ats', 's', 'u', looseSchema, callOptions),
      ).rejects.toThrow(/not compatible with OpenAI strict mode/);
      expect(mockChatOpenAI).not.toHaveBeenCalled();
    });

    it('never puts prompt text in the logs', async () => {
      const logSpy = jest.spyOn((service as any).logger, 'log');
      const errorSpy = jest.spyOn((service as any).logger, 'error');
      mockInvoke.mockResolvedValueOnce({ parsed: { answer: 'ok', note: null }, raw: {} });

      await service.invokeStructured('ats', 'SECRET-SYSTEM', 'SECRET-RESUME', validSchema, callOptions);
      mockInvoke.mockRejectedValueOnce(new Error('boom'));
      await service
        .invokeStructured('ats', 'SECRET-SYSTEM', 'SECRET-RESUME', validSchema, callOptions)
        .catch(() => undefined);

      const loggedText = JSON.stringify([...logSpy.mock.calls, ...errorSpy.mock.calls]);
      expect(loggedText).not.toContain('SECRET-RESUME');
      expect(loggedText).not.toContain('SECRET-SYSTEM');
    });
  });

  describe('isHeuristicFallbackAllowed', () => {
    it('allows the heuristic only without an API key or when explicitly enabled', () => {
      expect(service.isHeuristicFallbackAllowed()).toBe(false);

      process.env.AI_ALLOW_HEURISTIC_FALLBACK = 'true';
      expect(service.isHeuristicFallbackAllowed()).toBe(true);

      delete process.env.AI_ALLOW_HEURISTIC_FALLBACK;
      delete process.env.OPENAI_API_KEY;
      expect(service.isAvailable()).toBe(false);
      expect(service.isHeuristicFallbackAllowed()).toBe(true);
    });
  });
});
