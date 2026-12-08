import { LlmService } from '../../../shared/ai/llm.service';
import { JobRequirements } from '../models/job-requirements.interface';
import { computeExperienceFacts } from '../utils/experience-calculator';
import { serializeResume } from '../utils/resume-serializer';
import { AtsCheckAgent } from './ats-check.agent';
import { AtsAnalyzerTool } from './tools/ats-analyzer.tool';

const resumeData = {
  sectionOrder: ['basic', 'skills', 'exp'],
  sections: {
    basic: { type: 'basic', data: { name: 'Asha', jobTitle: 'Staff Nurse', email: 'a@x.com' } },
    skills: { type: 'skills', data: { items: ['Basic Life Support', 'Patient Care'] } },
    exp: {
      type: 'experience',
      data: {
        entries: [
          {
            id: 'e1',
            company: 'City Hospital',
            role: 'Staff Nurse',
            start: 'Jan 2020',
            end: '',
            current: true,
            bullets: ['Monitored vital signs for 20 ICU patients per shift.'],
          },
        ],
      },
    },
  },
};

const jobRequirements: JobRequirements = {
  companyName: null,
  isTruncated: false,
  jdHash: 'hash',
  minYearsExperience: 2,
  promptVersion: 'jd-parser@1.1.0',
  roleTitle: 'ICU Nurse',
  seniority: 'mid',
  requirementList: [
    { id: 'R1', name: 'BLS', category: 'certification_license', importance: 'must_have', evidenceQuote: 'BLS', aliasList: ['Basic Life Support'] },
    { id: 'R2', name: 'Vital Signs Monitoring', category: 'responsibility', importance: 'must_have', evidenceQuote: 'monitor vitals', aliasList: [] },
    { id: 'R3', name: 'IV Cannulation', category: 'hard_skill', importance: 'must_have', evidenceQuote: 'IV', aliasList: [] },
    { id: 'R4', name: 'Ventilator Care', category: 'hard_skill', importance: 'nice_to_have', evidenceQuote: 'vent', aliasList: [] },
  ],
};

function buildLlmOutput(resultList: unknown[]): unknown {
  return {
    results: resultList,
    seniorityFit: 'match',
    seniorityReason: 'Same level.',
    summary: 'Good fit.',
    strengths: [{ requirementIds: ['R2'], text: 'You show R2 in your ICU work.' }],
    improvements: [],
    recommendations: [],
  };
}

describe('AtsCheckAgent', () => {
  let agent: AtsCheckAgent;
  let llmService: { invokeStructured: jest.Mock };
  const serialized = serializeResume(resumeData);
  const facts = computeExperienceFacts(serialized.experienceEntryList, new Date(2024, 0, 1));

  beforeEach(() => {
    llmService = { invokeStructured: jest.fn() };
    agent = new AtsCheckAgent(new AtsAnalyzerTool(), llmService as unknown as LlmService);
  });

  it('keeps verified evidence and corrects a wrong line id when the quote is on another line', async () => {
    llmService.invokeStructured.mockResolvedValue({
      data: buildLlmOutput([
        { requirementId: 'R2', status: 'met', evidence: [{ lineId: 'SK1', quote: 'Monitored vital signs' }], note: 'Shown.' },
      ]),
      model: 'm',
    });

    const result = await agent.assessRequirements(jobRequirements, serialized, facts);
    const r2 = result.resultList.find((r) => r.requirementId === 'R2')!;

    expect(r2.status).toBe('met');
    expect(r2.evidenceList).toEqual([{ lineId: 'EXP1.B1', quote: 'Monitored vital signs' }]);
  });

  it('downgrades "met" to "not_met" when the quote is not in the resume', async () => {
    llmService.invokeStructured.mockResolvedValue({
      data: buildLlmOutput([
        { requirementId: 'R3', status: 'met', evidence: [{ lineId: 'EXP1.B1', quote: 'Inserted IV lines daily' }], note: 'x' },
      ]),
      model: 'm',
    });

    const result = await agent.assessRequirements(jobRequirements, serialized, facts);
    const r3 = result.resultList.find((r) => r.requirementId === 'R3')!;

    expect(r3.status).toBe('not_met');
    expect(r3.evidenceList).toEqual([]);
  });

  it('marks a certification as met in code when an alias is listed, even if the AI missed it', async () => {
    llmService.invokeStructured.mockResolvedValue({
      data: buildLlmOutput([{ requirementId: 'R1', status: 'not_met', evidence: [], note: 'Not found.' }]),
      model: 'm',
    });

    const result = await agent.assessRequirements(jobRequirements, serialized, facts);
    const r1 = result.resultList.find((r) => r.requirementId === 'R1')!;

    expect(r1.status).toBe('met');
    expect(r1.source).toBe('skill_match');
    expect(r1.evidenceList[0]).toEqual({ lineId: 'SK1', quote: 'Basic Life Support' });
  });

  it('returns every requirement, filling ones the AI skipped as not_met', async () => {
    llmService.invokeStructured.mockResolvedValue({ data: buildLlmOutput([]), model: 'm' });

    const result = await agent.assessRequirements(jobRequirements, serialized, facts);

    expect(result.resultList.map((r) => r.requirementId)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(result.resultList.find((r) => r.requirementId === 'R4')!.status).toBe('not_met');
  });

  it('replaces leaked requirement ids in feedback with names', async () => {
    llmService.invokeStructured.mockResolvedValue({ data: buildLlmOutput([]), model: 'm' });

    const result = await agent.assessRequirements(jobRequirements, serialized, facts);

    expect(result.strengthList[0]).toBe('You show Vital Signs Monitoring in your ICU work.');
  });

  it('never sends contact details to the AI', async () => {
    llmService.invokeStructured.mockResolvedValue({ data: buildLlmOutput([]), model: 'm' });

    await agent.assessRequirements(jobRequirements, serialized, facts);
    const userPrompt: string = llmService.invokeStructured.mock.calls[0][2];

    expect(userPrompt).not.toContain('Asha');
    expect(userPrompt).not.toContain('a@x.com');
    expect(userPrompt).toContain('[EXP1.B1] Monitored vital signs');
  });

  it('heuristic analysis still works and is flagged as heuristic', () => {
    const result = agent.analyzeWithHeuristic(
      'Skills: TypeScript, React, NestJS',
      'We need TypeScript, React, NestJS and Docker.',
    );

    expect(result.engine).toBe('heuristic');
    expect(result.matchedSkills).toContain('TypeScript');
    expect(result.missingSkills).toContain('Docker');
  });
});
