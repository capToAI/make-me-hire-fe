import { BadRequestException } from '@nestjs/common';

import { LlmService } from '../../../shared/ai/llm.service';
import { JdParserAgent } from './jd-parser.agent';

const JOB_DESCRIPTION = `
Accounts Executive
Requirements:
- Must have 3+ years of experience in accounts payable.
- Proficiency in Tally ERP and GST filing is required.
- Knowledge of MS Excel.
Preferred: CA Inter qualification.
We offer free lunch and a fun, fast-paced culture.
`;

function buildRequirement(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    name: 'Tally ERP',
    category: 'tool',
    importance: 'must_have',
    evidenceQuote: 'Proficiency in Tally ERP and GST filing is required',
    aliases: [],
    sourceItemNumbers: [],
    ...overrides,
  };
}

describe('JdParserAgent', () => {
  let agent: JdParserAgent;
  let llmService: { invokeStructured: jest.Mock };

  beforeEach(() => {
    llmService = { invokeStructured: jest.fn() };
    agent = new JdParserAgent(llmService as unknown as LlmService);
  });

  function mockOutput(requirementList: unknown[], extra: Record<string, unknown> = {}): void {
    llmService.invokeStructured.mockResolvedValue({
      data: {
        isJobDescription: true,
        roleTitle: 'Accounts Executive',
        seniority: 'mid',
        minYearsExperience: 3,
        companyName: null,
        listedItems: [],
        requirements: requirementList,
        ...extra,
      },
    });
  }

  it('keeps requirements backed by the JD and assigns ids in order', async () => {
    mockOutput([
      buildRequirement({}),
      buildRequirement({ name: 'GST Filing', category: 'domain_knowledge', evidenceQuote: 'Tally ERP and GST filing is required' }),
    ]);

    const result = await agent.parse(JOB_DESCRIPTION);

    expect(result.requirementList.map((r) => `${r.id}:${r.name}`)).toEqual(['R1:Tally ERP', 'R2:GST Filing']);
    expect(result.minYearsExperience).toBe(3);
    expect(result.jdHash).toMatch(/^[0-9a-f]{64}$/);
  });

  describe('listed item coverage', () => {
    const listedItems = [
      { number: 1, text: 'Proficiency in Tally ERP and GST filing is required.', section: 'required' },
      { number: 2, text: 'Knowledge of MS Excel.', section: 'required' },
      { number: 3, text: 'CA Inter qualification.', section: 'preferred' },
    ];

    function warnSpy(): jest.SpyInstance {
      return jest.spyOn((agent as any).logger, 'warn').mockImplementation(() => undefined);
    }

    it('warns with counts only when a required item has no requirement', async () => {
      const warn = warnSpy();
      mockOutput(
        [
          buildRequirement({ sourceItemNumbers: [1] }),
          buildRequirement({
            name: 'CA Inter',
            category: 'certification_license',
            importance: 'nice_to_have',
            evidenceQuote: 'Preferred: CA Inter qualification.',
            sourceItemNumbers: [3],
          }),
        ],
        { listedItems },
      );

      await agent.parse(JOB_DESCRIPTION);

      expect(warn).toHaveBeenCalledTimes(1);
      const message = warn.mock.calls[0][0] as string;
      expect(message).toContain('1 of 3 listed item(s) have no requirement');
      expect(message).toContain('required=1, preferred=0');
      // Never logs JD text.
      expect(message).not.toContain('Excel');
    });

    it('does not warn when every required and preferred item is covered', async () => {
      const warn = warnSpy();
      mockOutput(
        [
          buildRequirement({ sourceItemNumbers: [1] }),
          buildRequirement({ name: 'MS Excel', evidenceQuote: 'Knowledge of MS Excel', sourceItemNumbers: [2] }),
          buildRequirement({
            name: 'CA Inter',
            category: 'certification_license',
            importance: 'nice_to_have',
            evidenceQuote: 'Preferred: CA Inter qualification.',
            sourceItemNumbers: [3],
          }),
        ],
        { listedItems: [...listedItems, { number: 4, text: 'We offer free lunch', section: 'other' }] },
      );

      await agent.parse(JOB_DESCRIPTION);

      expect(warn).not.toHaveBeenCalled();
    });

    it('ignores a listed item that is not in the JD (invented by the AI)', async () => {
      const warn = warnSpy();
      mockOutput([buildRequirement({ sourceItemNumbers: [1] })], {
        listedItems: [listedItems[0], { number: 2, text: 'Experience with SAP FICO is required', section: 'required' }],
      });

      await agent.parse(JOB_DESCRIPTION);

      expect(warn).not.toHaveBeenCalled();
    });
  });

  it('drops a requirement that is not in the JD (invented by the AI)', async () => {
    mockOutput([
      buildRequirement({}),
      buildRequirement({ name: 'SAP FICO', evidenceQuote: 'Experience with SAP FICO is required' }),
    ]);

    const result = await agent.parse(JOB_DESCRIPTION);

    expect(result.requirementList.map((r) => r.name)).toEqual(['Tally ERP']);
  });

  it('accepts a paraphrased quote when the requirement name itself is in the JD', async () => {
    mockOutput([buildRequirement({ name: 'MS Excel', evidenceQuote: 'Good knowledge of Excel spreadsheets' })]);

    const result = await agent.parse(JOB_DESCRIPTION);

    expect(result.requirementList[0].name).toBe('MS Excel');
    expect(result.requirementList[0].evidenceQuote).toBe('MS Excel');
  });

  it('merges duplicates, keeping must_have and combining aliases', async () => {
    mockOutput([
      buildRequirement({ importance: 'nice_to_have', aliases: ['Tally'] }),
      buildRequirement({ name: 'tally erp', aliases: ['Tally Prime', 'Tally ERP'] }),
    ]);

    const result = await agent.parse(JOB_DESCRIPTION);

    expect(result.requirementList).toHaveLength(1);
    expect(result.requirementList[0].importance).toBe('must_have');
    expect(result.requirementList[0].aliasList).toEqual(['Tally', 'Tally Prime']);
  });

  it('rejects text that is not a job description', async () => {
    mockOutput([], { isJobDescription: false });

    await expect(agent.parse('Mix flour and sugar, bake for 20 minutes.')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects a JD with no verifiable requirements', async () => {
    mockOutput([buildRequirement({ name: 'Kubernetes', evidenceQuote: 'Kubernetes required' })]);

    await expect(agent.parse(JOB_DESCRIPTION)).rejects.toThrow(BadRequestException);
  });

  it('caches by JD content: the same JD with different spacing calls the AI once', async () => {
    mockOutput([buildRequirement({})]);

    const first = await agent.parse(JOB_DESCRIPTION);
    const second = await agent.parse(`  ${JOB_DESCRIPTION.replace(/\n/g, '\n\n')}  `);

    expect(llmService.invokeStructured).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
  });

  it('ignores impossible minimum years', async () => {
    mockOutput([buildRequirement({})], { minYearsExperience: 300 });

    const result = await agent.parse(JOB_DESCRIPTION);

    expect(result.minYearsExperience).toBeNull();
  });
});
