import { z } from 'zod';

import { findStrictSchemaIssues } from './strict-schema.util';

describe('findStrictSchemaIssues', () => {
  it('accepts a strict-compatible schema', () => {
    const schema = z.object({
      name: z.string(),
      count: z.number().int(),
      isActive: z.boolean(),
      level: z.enum(['low', 'high']),
      note: z.string().nullable(),
      itemList: z.array(
        z.object({
          id: z.string(),
          value: z.union([z.string(), z.number()]),
        }),
      ),
    });

    expect(findStrictSchemaIssues(schema)).toEqual([]);
  });

  it('reports optional, default, transform and record with their paths', () => {
    const schema = z.object({
      a: z.string().optional(),
      b: z.array(z.object({ c: z.string().default('') })),
      d: z.string().transform((v) => v.trim()),
      e: z.record(z.string()),
    });

    const issueList = findStrictSchemaIssues(schema);

    expect(issueList).toHaveLength(4);
    expect(issueList[0]).toContain('root.a: .optional()');
    expect(issueList[1]).toContain('root.b[].c: .default()');
    expect(issueList[2]).toContain('root.d: .transform()');
    expect(issueList[3]).toContain('root.e: z.record()');
  });

  it('requires an object at the root', () => {
    expect(findStrictSchemaIssues(z.array(z.string()))[0]).toContain('root schema must be');
  });
});
