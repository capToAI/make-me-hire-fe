import {
  areSkillsEquivalent,
  isSkillCoveredByCandidate,
  findMatchingAliasInCandidateSkills,
  getCanonicalSkillId,
} from './skill-aliases';

describe('Skill Aliases Utility', () => {
  describe('areSkillsEquivalent', () => {
    it('recognizes React and React.js as equivalent', () => {
      expect(areSkillsEquivalent('React', 'React.js')).toBe(true);
      expect(areSkillsEquivalent('reactjs', 'React')).toBe(true);
      expect(areSkillsEquivalent('React JS', 'react.js')).toBe(true);
    });

    it('recognizes Node, Node.js and NodeJS as equivalent', () => {
      expect(areSkillsEquivalent('Node', 'Node.js')).toBe(true);
      expect(areSkillsEquivalent('nodejs', 'node')).toBe(true);
    });

    it('recognizes TypeScript and TS as equivalent', () => {
      expect(areSkillsEquivalent('TypeScript', 'TS')).toBe(true);
    });

    it('recognizes Postgres and PostgreSQL as equivalent', () => {
      expect(areSkillsEquivalent('Postgres', 'PostgreSQL')).toBe(true);
    });

    it('recognizes AWS and Amazon Web Services as equivalent via dynamic acronym', () => {
      expect(areSkillsEquivalent('AWS', 'Amazon Web Services')).toBe(true);
    });

    it('recognizes Finance acronyms dynamically (GAAP)', () => {
      expect(areSkillsEquivalent('GAAP', 'Generally Accepted Accounting Principles')).toBe(true);
    });

    it('recognizes Healthcare acronyms dynamically (BLS, EHR)', () => {
      expect(areSkillsEquivalent('BLS', 'Basic Life Support')).toBe(true);
      expect(areSkillsEquivalent('EHR', 'Electronic Health Records')).toBe(true);
    });

    it('recognizes Marketing acronyms dynamically (SEO, PPC)', () => {
      expect(areSkillsEquivalent('SEO', 'Search Engine Optimization')).toBe(true);
      expect(areSkillsEquivalent('PPC', 'Pay Per Click')).toBe(true);
    });

    it('does not equate genuinely different skills', () => {
      expect(areSkillsEquivalent('React', 'Angular')).toBe(false);
      expect(areSkillsEquivalent('Docker', 'Kubernetes')).toBe(false);
      expect(areSkillsEquivalent('Java', 'JavaScript')).toBe(false);
    });

    it('does not equate a product with a longer product of the same family', () => {
      expect(areSkillsEquivalent('React', 'React Native')).toBe(false);
      expect(areSkillsEquivalent('Azure', 'Azure DevOps')).toBe(false);
      expect(areSkillsEquivalent('Oracle', 'Oracle Cloud')).toBe(false);
    });

    it('keeps digits that are part of a name, but strips a separate version word', () => {
      expect(areSkillsEquivalent('S3', 'SQS')).toBe(false);
      expect(areSkillsEquivalent('EC2', 'ECS')).toBe(false);
      expect(areSkillsEquivalent('Python 3', 'Python')).toBe(true);
      expect(areSkillsEquivalent('Vue v3', 'Vue.js')).toBe(true);
    });

    it('does not shrink MySQL or NoSQL to a two-letter root', () => {
      expect(areSkillsEquivalent('MySQL', 'NoSQL')).toBe(false);
      expect(areSkillsEquivalent('MySQL', 'MySQL')).toBe(true);
    });
  });

  describe('isSkillCoveredByCandidate', () => {
    const candidateSkills = [
      'React',
      'TypeScript',
      'Tailwind CSS',
      'PostgreSQL',
      'Generally Accepted Accounting Principles',
      'Basic Life Support',
    ];

    it('returns true when candidate has alias of target skill', () => {
      expect(isSkillCoveredByCandidate('React.js', candidateSkills)).toBe(true);
      expect(isSkillCoveredByCandidate('TS', candidateSkills)).toBe(true);
      expect(isSkillCoveredByCandidate('Postgres', candidateSkills)).toBe(true);
      expect(isSkillCoveredByCandidate('Tailwind', candidateSkills)).toBe(true);
      expect(isSkillCoveredByCandidate('GAAP', candidateSkills)).toBe(true);
      expect(isSkillCoveredByCandidate('BLS', candidateSkills)).toBe(true);
    });

    it('returns false when candidate does not have skill or alias', () => {
      expect(isSkillCoveredByCandidate('Docker', candidateSkills)).toBe(false);
      expect(isSkillCoveredByCandidate('AWS', candidateSkills)).toBe(false);
      expect(isSkillCoveredByCandidate('GraphQL', candidateSkills)).toBe(false);
    });

    it('lets a longer candidate phrase cover a shorter job skill', () => {
      expect(isSkillCoveredByCandidate('Excel', ['Advanced Excel'])).toBe(true);
      expect(isSkillCoveredByCandidate('Patient Care', ['Critical Patient Care'])).toBe(true);
    });

    it('never lets a shorter candidate skill cover a longer job skill', () => {
      expect(isSkillCoveredByCandidate('React Native', ['React'])).toBe(false);
      expect(isSkillCoveredByCandidate('Azure DevOps', ['Azure'])).toBe(false);
      expect(isSkillCoveredByCandidate('Azure DevOps', ['DevOps'])).toBe(false);
    });
  });

  describe('findMatchingAliasInCandidateSkills', () => {
    const candidateSkills = ['React', 'TypeScript', 'PostgreSQL', 'Basic Life Support'];

    it('finds original skill for an alias', () => {
      expect(findMatchingAliasInCandidateSkills('React.js', candidateSkills)).toBe('React');
      expect(findMatchingAliasInCandidateSkills('Postgres', candidateSkills)).toBe('PostgreSQL');
      expect(findMatchingAliasInCandidateSkills('BLS', candidateSkills)).toBe('Basic Life Support');
      expect(findMatchingAliasInCandidateSkills('Docker', candidateSkills)).toBeNull();
    });
  });
});
