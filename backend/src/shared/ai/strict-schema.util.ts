import { z } from 'zod';

/**
 * OpenAI "strict" structured outputs only accept a subset of JSON Schema:
 * every property must be required, no additionalProperties, no defaults and
 * no transforms. LangChain converts zod schemas to JSON Schema, so a zod
 * schema that uses unsupported features fails at request time with a 400.
 *
 * This checker finds those problems up front (in tests and before the first
 * call), so a bad schema is caught by the developer, not by a user.
 *
 * Use `.nullable()` instead of `.optional()` / `.default()`.
 */
export function findStrictSchemaIssues(schema: z.ZodTypeAny): string[] {
  const issueList: string[] = [];
  if (getTypeName(schema) !== z.ZodFirstPartyTypeKind.ZodObject) {
    issueList.push('root: the root schema must be a z.object()');
  }
  collectIssues(schema, 'root', issueList);
  return issueList;
}

function getTypeName(schema: z.ZodTypeAny): string {
  return (schema?._def as { typeName?: string })?.typeName ?? 'unknown';
}

function collectIssues(schema: z.ZodTypeAny, path: string, issueList: string[]): void {
  const typeName = getTypeName(schema);
  const def = schema._def as Record<string, any>;

  switch (typeName) {
    case z.ZodFirstPartyTypeKind.ZodObject: {
      const shape = (schema as z.ZodObject<z.ZodRawShape>).shape;
      Object.entries(shape).forEach(([key, child]) => {
        collectIssues(child as z.ZodTypeAny, `${path}.${key}`, issueList);
      });
      return;
    }
    case z.ZodFirstPartyTypeKind.ZodArray:
      collectIssues(def.type, `${path}[]`, issueList);
      return;
    case z.ZodFirstPartyTypeKind.ZodNullable:
      collectIssues(def.innerType, path, issueList);
      return;
    case z.ZodFirstPartyTypeKind.ZodUnion:
    case z.ZodFirstPartyTypeKind.ZodDiscriminatedUnion: {
      const optionList: z.ZodTypeAny[] = Array.isArray(def.options)
        ? def.options
        : Array.from((def.options as Map<unknown, z.ZodTypeAny>).values());
      optionList.forEach((option, index) => {
        collectIssues(option, `${path}|${index}`, issueList);
      });
      return;
    }
    case z.ZodFirstPartyTypeKind.ZodString:
    case z.ZodFirstPartyTypeKind.ZodNumber:
    case z.ZodFirstPartyTypeKind.ZodBoolean:
    case z.ZodFirstPartyTypeKind.ZodEnum:
    case z.ZodFirstPartyTypeKind.ZodLiteral:
    case z.ZodFirstPartyTypeKind.ZodNull:
      return;
    case z.ZodFirstPartyTypeKind.ZodOptional:
      issueList.push(`${path}: .optional() is not allowed in strict mode; use .nullable()`);
      return;
    case z.ZodFirstPartyTypeKind.ZodDefault:
      issueList.push(`${path}: .default() is not allowed in strict mode; use .nullable()`);
      return;
    case z.ZodFirstPartyTypeKind.ZodEffects:
      issueList.push(
        `${path}: .transform()/.refine()/.preprocess() are not allowed in strict mode; post-process in code`,
      );
      return;
    case z.ZodFirstPartyTypeKind.ZodRecord:
      issueList.push(`${path}: z.record() is not allowed in strict mode; use a z.object() with fixed keys`);
      return;
    default:
      issueList.push(`${path}: ${typeName} is not supported in strict mode`);
  }
}
