/**
 * Dynamic Skill Alias & Equivalence Utility.
 *
 * Algorithmically normalizes common spelling variations, punctuation differences,
 * common suffixes (e.g. "React" vs "React.js", "Node" vs "NodeJS"),
 * prefixes (e.g. "Postgres" vs "PostgreSQL"), and cross-industry acronyms
 * (e.g. "AWS" vs "Amazon Web Services", "GAAP" vs "Generally Accepted Accounting Principles",
 * "BLS" vs "Basic Life Support", "SEO" vs "Search Engine Optimization").
 *
 * Fully dynamic and domain-agnostic with ZERO hardcoded dictionary maintenance.
 */

/**
 * Normalizes a skill string for comparison (lowercased, trimmed, whitespace collapsed).
 */
export function normalizeSkillString(skill: string): string {
  if (!skill || typeof skill !== 'string') return '';
  return skill
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Strips formatting noise and common domain suffixes (e.g. .js, js, css, api, sql)
 * to compute a stemmed canonical root without maintaining static lists.
 */
export function getStemmedSkill(skill: string): string {
  if (!skill || typeof skill !== 'string') return '';
  let clean = skill
    .toLowerCase()
    .trim()
    // Strip a trailing version only when it is a separate word ("Python 3", "Vue v3", "Java 17+").
    // Digits inside a token are part of the name and must stay ("S3", "EC2", "Web3").
    .replace(/\s+v?\d+(?:\.\d+)*\+?$/i, '')
    .replace(/[^a-z0-9+#]/g, '');

  // Guard distinct isolated words from stem collisions (e.g. Java vs JavaScript, Go vs Django)
  const strictIsolated = new Set(['java', 'javascript', 'go', 'c', 'c++', 'c#', 'r', 'rust']);
  if (strictIsolated.has(clean)) {
    return clean;
  }

  // Strip common tool suffixes, but only when a meaningful root remains
  // (so "MySQL" and "NoSQL" are not reduced to "my" and "no").
  const withoutSuffix = clean.replace(/(?:js|css|apis?|sql|framework)$/i, '');
  if (withoutSuffix.length >= 3) {
    clean = withoutSuffix;
  }

  return clean || normalizeSkillString(skill);
}

/**
 * Generates an acronym from a multi-word phrase by extracting the first letter
 * of each significant word (e.g. "Amazon Web Services" -> "aws", "Basic Life Support" -> "bls").
 */
export function generateAcronym(multiWordPhrase: string): string {
  if (!multiWordPhrase || typeof multiWordPhrase !== 'string') return '';

  const stopWords = new Set(['and', 'or', '&', 'of', 'the', 'for', 'in', 'to', 'with', 'on']);
  const words = multiWordPhrase
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !stopWords.has(w));

  if (words.length <= 1) return '';
  return words.map((w) => w[0]).join('');
}

/**
 * Resolves a skill name to its canonical identifier dynamically.
 */
export function getCanonicalSkillId(skill: string): string {
  return getStemmedSkill(skill);
}

/**
 * Directional containment check: does the candidate's (longer) phrase contain the
 * target skill as whole words? "Advanced Excel" contains "Excel", so a candidate
 * listing "Advanced Excel" covers a job asking for "Excel". The reverse is never
 * true: a candidate listing "React" does not cover a job asking for "React Native".
 */
function doesPhraseContainSkill(containerPhrase: string, containedSkill: string): boolean {
  if (!containerPhrase || !containedSkill) return false;
  const container = normalizeSkillString(containerPhrase);
  const contained = normalizeSkillString(containedSkill);
  if (container === contained) return true;
  if (contained.length < 3 || container.length <= contained.length) return false;

  const strictIsolated = new Set(['java', 'javascript', 'go', 'c', 'c++', 'c#', 'r', 'rust']);
  if (strictIsolated.has(contained)) {
    return false;
  }

  const escaped = contained.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const boundaryRegex = new RegExp(`(?:^|[^a-zA-Z0-9])${escaped}(?:$|[^a-zA-Z0-9])`, 'i');
  return boundaryRegex.test(container);
}

/**
 * Checks if two skill names are the same skill (symmetric) through:
 * 1. Normalized text equality
 * 2. Stemmed root equality (React.js == React, Tailwind CSS == Tailwind)
 * 3. Dynamic acronym matching (AWS == Amazon Web Services, GAAP == Generally Accepted Accounting Principles)
 * 4. Single-word spelling variants with a short suffix (Postgres == PostgreSQL)
 *
 * Phrase containment is NOT equivalence ("React" != "React Native", "Azure" != "Azure DevOps");
 * see isSkillCoveredByCandidate for the one-directional coverage check.
 */
export function areSkillsEquivalent(skillA: string, skillB: string): boolean {
  if (!skillA || !skillB) return false;

  const normA = normalizeSkillString(skillA);
  const normB = normalizeSkillString(skillB);
  if (normA === normB) return true;

  // Guard distinct isolated words (e.g. Java != JavaScript, React != Angular)
  const strictIsolated = new Set(['java', 'javascript', 'go', 'c', 'c++', 'c#', 'r', 'rust']);
  if ((strictIsolated.has(normA) || strictIsolated.has(normB)) && normA !== normB) {
    return false;
  }

  // 1. Stemmed comparison (React.js vs React, Node.js vs NodeJS vs Node)
  const stemA = getStemmedSkill(skillA);
  const stemB = getStemmedSkill(skillB);
  if (stemA && stemB && stemA === stemB) return true;

  // 2. Dynamic Acronym matching
  const shorter = normA.length <= normB.length ? normA : normB;
  const longer = normA.length <= normB.length ? normB : normA;

  const cleanShorter = shorter.replace(/[^a-z0-9]/g, '');
  if (cleanShorter.length >= 2 && cleanShorter.length <= 5) {
    const generated = generateAcronym(longer);
    if (generated && cleanShorter === generated) {
      return true;
    }
  }

  // Common single-word abbreviation fast-paths (e.g. TypeScript <-> TS, Postgres <-> PostgreSQL)
  if ((cleanShorter === 'ts' && longer === 'typescript') || (cleanShorter === 'js' && longer === 'javascript')) {
    return true;
  }
  // Single-word spelling variant with a short suffix (e.g. "postgres" -> "postgresql").
  // Multi-word phrases are excluded so a product family never matches its base word.
  const isSingleWord = !/\s/.test(longer);
  if (
    isSingleWord &&
    shorter.length >= 5 &&
    longer.startsWith(shorter) &&
    longer.length - shorter.length <= 3
  ) {
    return true;
  }

  return false;
}

/**
 * Determines whether a given job description skill is covered by any of the candidate's skills.
 * Coverage is one-directional: an equivalent skill covers it, and so does a longer candidate
 * phrase that contains it ("Advanced Excel" covers "Excel"). A shorter candidate skill never
 * covers a longer target ("React" does not cover "React Native").
 */
export function isSkillCoveredByCandidate(
  targetSkill: string,
  candidateSkills: string[],
): boolean {
  if (!targetSkill || !Array.isArray(candidateSkills) || candidateSkills.length === 0) {
    return false;
  }

  return candidateSkills.some(
    (candidateSkill) =>
      areSkillsEquivalent(targetSkill, candidateSkill) ||
      doesPhraseContainSkill(candidateSkill, targetSkill),
  );
}

/**
 * Finds the matching original skill from a candidate list for a target JD skill if equivalent.
 */
export function findMatchingAliasInCandidateSkills(
  targetSkill: string,
  candidateSkills: string[],
): string | null {
  if (!targetSkill || !Array.isArray(candidateSkills)) return null;

  for (const candidateSkill of candidateSkills) {
    if (areSkillsEquivalent(targetSkill, candidateSkill)) {
      return candidateSkill;
    }
  }

  return null;
}
