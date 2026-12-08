import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';

/**
 * Guard test against dependency drift, using the REAL LangChain library (no network).
 *
 * LlmService relies on LangChain turning our zod schema into a complete, strict
 * OpenAI schema. One path ('jsonSchema') silently produced an EMPTY schema in this
 * install because of a zod / OpenAI SDK version mismatch. Mocked unit tests cannot see
 * that, so this test builds the actual request parameters and checks the schema.
 */

function findObjectWithKey(root: unknown, key: string): Record<string, any> | null {
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number): Record<string, any> | null => {
    if (!value || typeof value !== 'object' || seen.has(value) || depth > 10) {
      return null;
    }
    seen.add(value);
    const record = value as Record<string, any>;
    if (record[key]) {
      return record;
    }
    for (const child of Object.values(record)) {
      const found = visit(child, depth + 1);
      if (found) {
        return found;
      }
    }
    return null;
  };
  return visit(root, 0);
}

describe('LLM request format (real LangChain, offline)', () => {
  it('sends the full strict schema for the method LlmService uses', () => {
    const schema = z.object({
      answer: z.string(),
      note: z.string().nullable(),
      itemList: z.array(z.object({ id: z.string(), level: z.enum(['low', 'high']) })),
    });
    const chatModel = new ChatOpenAI({ apiKey: 'offline-test', model: 'gpt-4o-mini' });

    const runnable = chatModel.withStructuredOutput(schema, {
      includeRaw: true,
      method: 'functionCalling',
      name: 'test_output',
      strict: true,
    });

    const binding = findObjectWithKey(runnable, 'tools');
    expect(binding).not.toBeNull();

    const params = chatModel.invocationParams({
      strict: true,
      tool_choice: binding!.tool_choice,
      tools: binding!.tools,
    } as any);
    const tool = (params.tools as any[])[0];
    const parameters = tool.function.parameters;

    expect(tool.function.name).toBe('test_output');
    expect(tool.function.strict).toBe(true);
    expect(parameters.additionalProperties).toBe(false);
    expect(parameters.required).toEqual(['answer', 'note', 'itemList']);
    expect(parameters.properties.note.type).toEqual(['string', 'null']);
    expect(parameters.properties.itemList.items.required).toEqual(['id', 'level']);
    expect(parameters.properties.itemList.items.additionalProperties).toBe(false);
  });
});
