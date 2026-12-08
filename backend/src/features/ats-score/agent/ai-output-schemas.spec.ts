import { findStrictSchemaIssues } from '../../../shared/ai/strict-schema.util';
import { assessmentOutputSchema } from './ats-check.agent';
import { jdParserOutputSchema } from './jd-parser.agent';
import { tailorOutputSchema } from './resume-tailor.agent';

/**
 * Every LLM call mock skips the real schema check, so check each real output schema
 * here: a schema that breaks OpenAI strict mode would fail every live request.
 */
describe('AI output schemas', () => {
  it.each([
    ['jd parser', jdParserOutputSchema],
    ['assessor', assessmentOutputSchema],
    ['tailor', tailorOutputSchema],
  ])('%s schema is valid for OpenAI strict mode', (_name, schema) => {
    expect(findStrictSchemaIssues(schema)).toEqual([]);
  });
});
