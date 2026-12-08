import { Test, TestingModule } from '@nestjs/testing';
import { ResumeTailorAgent } from './resume-tailor.agent';
import { ResumeTailorTool } from './tools/resume-tailor.tool';
import { AtsAnalyzerTool } from './tools/ats-analyzer.tool';

// Mocked LLM: each test sets the structured payload the "model" returns.
const mockLlmInvoke = jest.fn();
jest.mock('@langchain/openai', () => ({
  ChatOpenAI: jest.fn().mockImplementation(() => ({
    withStructuredOutput: () => ({ invoke: mockLlmInvoke }),
  })),
}));

describe('ResumeTailorAgent', () => {
  let agent: ResumeTailorAgent;
  let tailorTool: ResumeTailorTool;
  let analyzerTool: AtsAnalyzerTool;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ResumeTailorAgent, ResumeTailorTool, AtsAnalyzerTool],
    }).compile();

    agent = module.get<ResumeTailorAgent>(ResumeTailorAgent);
    tailorTool = module.get<ResumeTailorTool>(ResumeTailorTool);
    analyzerTool = module.get<AtsAnalyzerTool>(AtsAnalyzerTool);
  });

  it('should be defined', () => {
    expect(agent).toBeDefined();
    expect(tailorTool).toBeDefined();
    expect(analyzerTool).toBeDefined();
  });

  it('should tailor resume deterministically when OPENAI_API_KEY is not set', async () => {
    const originalKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const mockResumeState = {
      sectionOrder: ['basic-1', 'summary-1', 'skills-1', 'exp-1'],
      sections: {
        'basic-1': {
          id: 'basic-1',
          type: 'basic',
          title: 'Personal Info',
          visible: true,
          data: {
            name: 'Alex Johnson',
            jobTitle: 'Full Stack Developer',
            email: 'alex@example.com',
            location: 'San Francisco, CA',
          },
        },
        'summary-1': {
          id: 'summary-1',
          type: 'summary',
          title: 'Summary',
          visible: true,
          data: {
            text: 'Passionate developer building web apps with modern technologies.',
          },
        },
        'skills-1': {
          id: 'skills-1',
          type: 'skills',
          title: 'Skills',
          visible: true,
          data: {
            categoryLabel: 'Technical Skills',
            items: ['JavaScript', 'HTML5', 'CSS3', 'React'],
          },
        },
        'exp-1': {
          id: 'exp-1',
          type: 'experience',
          title: 'Work Experience',
          visible: true,
          data: {
            entries: [
              {
                id: 'exp-entry-1',
                company: 'Acme Corp',
                role: 'Frontend Developer',
                start: '2021',
                end: '2023',
                current: false,
                bullets: [
                  'Worked on dashboard UI components in React.',
                  'Collaborated with designers to deliver responsive designs.',
                ],
              },
            ],
          },
        },
      },
    };

    const jobDescription = `
      We are hiring a Senior React and TypeScript Engineer.
      Requirements:
      - Deep expertise in React and TypeScript.
      - Experience with Docker, Kubernetes, and AWS is preferred.
      - Strong REST API design experience.
    `;

    // 1. Initial tailoring without confirmed skills
    const result = await agent.tailorResume(
      mockResumeState,
      jobDescription,
      {
        matchedKeywords: ['React'],
        missingKeywords: ['TypeScript', 'Docker', 'Kubernetes', 'AWS'],
      },
      [], // no confirmed skills yet
    );

    expect(result).toBeDefined();
    expect(result.tailoredResumeData).toBeDefined();
    // Verify original resume is not mutated
    expect(mockResumeState.sections['skills-1'].data.items).not.toContain('Docker');

    // Verify suggested skills are identified and marked pending
    expect(result.suggestedSkills.length).toBeGreaterThan(0);
    const suggestedNames = result.suggestedSkills.map((s) => s.name);
    expect(suggestedNames).toContain('Docker');
    expect(suggestedNames).toContain('AWS');

    // Verify unconfirmed skills are NOT added to tailored resume
    const tailoredSkills =
      result.tailoredResumeData.sections['skills-1'].data.items;
    expect(tailoredSkills).not.toContain('Docker');
    expect(tailoredSkills).not.toContain('Kubernetes');

    // Verify changes are logged
    expect(result.changes).toBeDefined();
    expect(Array.isArray(result.changes.skills)).toBe(true);
    expect(Array.isArray(result.changes.experience)).toBe(true);

    // 2. Tailoring with user-confirmed skill "Docker"
    const resultWithConfirmed = await agent.tailorResume(
      mockResumeState,
      jobDescription,
      {
        matchedKeywords: ['React'],
        missingKeywords: ['TypeScript', 'Docker', 'Kubernetes', 'AWS'],
      },
      ['Docker'], // user confirmed Docker
    );

    const skillsWithConfirmed =
      resultWithConfirmed.tailoredResumeData.sections['skills-1'].data.items;
    expect(skillsWithConfirmed).toContain('Docker');
    // Unconfirmed skill Kubernetes still shouldn't be added
    expect(skillsWithConfirmed).not.toContain('Kubernetes');

    process.env.OPENAI_API_KEY = originalKey;
  });

  describe('merging AI output (mocked LLM)', () => {
    const resumeWithSameRoles = {
      sectionOrder: ['basic-1', 'skills-1', 'exp-1'],
      sections: {
        'basic-1': {
          id: 'basic-1',
          type: 'basic',
          visible: true,
          data: { name: 'Sam', jobTitle: 'Engineer', email: 'sam@example.com' },
        },
        'skills-1': {
          id: 'skills-1',
          type: 'skills',
          visible: true,
          data: { items: ['React', 'JavaScript', 'HTML5'] },
        },
        'exp-1': {
          id: 'exp-1',
          type: 'experience',
          visible: true,
          data: {
            entries: [
              { id: 'exp-a', company: 'Acme', role: 'Engineer', bullets: ['Built Acme dashboards.'] },
              { id: 'exp-b', company: 'Beta', role: 'Engineer', bullets: ['Maintained Beta billing.'] },
            ],
          },
        },
      },
    };

    let originalKey: string | undefined;

    beforeEach(() => {
      originalKey = process.env.OPENAI_API_KEY;
      process.env.OPENAI_API_KEY = 'test-key';
      mockLlmInvoke.mockReset();
    });

    afterEach(() => {
      process.env.OPENAI_API_KEY = originalKey;
    });

    it('applies bullets by entry id only, even when two jobs share a role title', async () => {
      mockLlmInvoke.mockResolvedValue({
        experienceBullets: [
          { id: 'exp-a', company: 'Acme', role: 'Engineer', bullets: ['Built Acme dashboards in React.'] },
          // No id: must NOT be applied to exp-b through the shared role name or position.
          { id: '', company: 'Beta', role: 'Engineer', bullets: ['Wrong bullet for Beta.'] },
        ],
        tailoredSkills: ['React', 'JavaScript', 'HTML5'],
        changes: { summary: [], experience: [], projects: [], keywords: [], skills: [] },
        suggestedSkills: [],
      });

      const result = await agent.tailorResume(resumeWithSameRoles, 'React engineer job', {});
      const entries = result.tailoredResumeData.sections['exp-1'].data.entries;

      expect(entries[0].bullets).toEqual(['Built Acme dashboards in React.']);
      expect(entries[1].bullets).toEqual(['Maintained Beta billing.']);
      // The skipped entry is reported to the user, not dropped silently.
      expect(result.warnings).toEqual([
        expect.stringContaining('1 entry was not updated'),
      ]);
    });

    it('rejects a longer product the candidate does not have and never drops original skills', async () => {
      mockLlmInvoke.mockResolvedValue({
        experienceBullets: [],
        tailoredSkills: ['React Native', 'JavaScript'],
        changes: { summary: [], experience: [], projects: [], keywords: [], skills: [] },
        suggestedSkills: [],
      });

      const result = await agent.tailorResume(resumeWithSameRoles, 'React Native job', {});
      const skills: string[] = result.tailoredResumeData.sections['skills-1'].data.items;

      expect(skills).not.toContain('React Native');
      expect(skills).toEqual(expect.arrayContaining(['React', 'JavaScript', 'HTML5']));
    });

    it('drops empty change items instead of inventing text, and adds no "+10 pts" claim', async () => {
      mockLlmInvoke.mockResolvedValue({
        tailoredJobTitle: 'Frontend Engineer',
        experienceBullets: [],
        tailoredSkills: ['React'],
        changes: {
          summary: [{ title: 'Empty item' }],
          experience: ['Reworded the Acme bullet to mention React'],
          projects: [],
          keywords: [],
          skills: [],
        },
        suggestedSkills: [],
      });

      const result = await agent.tailorResume(resumeWithSameRoles, 'Frontend job', {});
      const allChangeText = JSON.stringify(result.changes);

      expect(result.changes.summary.some((c) => c.title === 'Empty item')).toBe(false);
      expect(result.changes.experience[0].description).toBe(
        'Reworded the Acme bullet to mention React',
      );
      expect(allChangeText).not.toContain('+10');
      expect(allChangeText).not.toContain('Aligned keyword');
    });
  });
});
