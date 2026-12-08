import { AiUnavailableException } from '../../../shared/ai/ai-unavailable.exception';
import { LlmService } from '../../../shared/ai/llm.service';
import { findStrictSchemaIssues } from '../../../shared/ai/strict-schema.util';
import {
  SummaryRefinerAgent,
  refinedBulletsOutputSchema,
  refinedSummaryOutputSchema,
} from './summary-refiner.agent';

describe('SummaryRefinerAgent', () => {
  let agent: SummaryRefinerAgent;
  let invokeStructured: jest.Mock;
  let isAvailable: jest.Mock;
  let isHeuristicFallbackAllowed: jest.Mock;

  const reply = (data: any) => ({ data, latencyMs: 1, model: 'test', promptVersion: 'v', usage: null });

  beforeEach(() => {
    invokeStructured = jest.fn();
    isAvailable = jest.fn().mockReturnValue(true);
    isHeuristicFallbackAllowed = jest.fn().mockReturnValue(false);
    agent = new SummaryRefinerAgent({
      invokeStructured,
      isAvailable,
      isHeuristicFallbackAllowed,
    } as unknown as LlmService);
  });

  it('has strict-mode compatible output schemas', () => {
    expect(findStrictSchemaIssues(refinedSummaryOutputSchema)).toEqual([]);
    expect(findStrictSchemaIssues(refinedBulletsOutputSchema)).toEqual([]);
  });

  describe('fallbackRefine', () => {
    it('cleans spacing, capitalises and adds a full stop', () => {
      expect(agent.fallbackRefine('   software developer with    5 years of experience   ')).toBe(
        'Software developer with 5 years of experience.',
      );
    });

    it('keeps existing end punctuation', () => {
      expect(agent.fallbackRefine('Experienced React and TypeScript engineer!')).toBe(
        'Experienced React and TypeScript engineer!',
      );
    });

    it('returns an empty string for empty input', () => {
      expect(agent.fallbackRefine('   ')).toBe('');
    });
  });

  describe('refineSummary', () => {
    const ORIGINAL =
      'Staff nurse with 4 years in ICU care, ventilator management and patient education at a 300-bed hospital.';

    it('uses only spacing fixes, with a notice, when no API key is set', async () => {
      isAvailable.mockReturnValue(false);
      const result = await agent.refineSummary('marketing specialist with 3 years leading campaigns');

      expect(result.text).toBe('Marketing specialist with 3 years leading campaigns.');
      expect(result.notice).toContain('AI is not available');
      expect(invokeStructured).not.toHaveBeenCalled();
    });

    it('returns a safe refinement and keeps bold only on phrases from the original', async () => {
      invokeStructured.mockResolvedValue(
        reply({
          refinedSummary:
            '"Staff nurse with 4 years of **ICU care**, skilled in ventilator management and patient education at a 300-bed hospital. **Compassionate leader**."',
        }),
      );

      const result = await agent.refineSummary(ORIGINAL);

      expect(result.notice).toBeNull();
      expect(result.text).toBe(
        'Staff nurse with 4 years of **ICU care**, skilled in ventilator management and patient education at a 300-bed hospital. Compassionate leader.',
      );
      // The untrusted summary is wrapped as data.
      expect(invokeStructured.mock.calls[0][2]).toContain('<summary>');
    });

    it('retries once with the reason when the first answer adds a fact', async () => {
      invokeStructured
        .mockResolvedValueOnce(reply({ refinedSummary: `${ORIGINAL} Cut readmissions by 20%.` }))
        .mockResolvedValueOnce(
          reply({ refinedSummary: 'Staff nurse with 4 years in ICU care, ventilator management and patient education at a 300-bed hospital.' }),
        );

      const result = await agent.refineSummary(ORIGINAL);

      expect(invokeStructured).toHaveBeenCalledTimes(2);
      expect(invokeStructured.mock.calls[1][2]).toContain('it added "20"');
      expect(result.notice).toBeNull();
    });

    it('keeps the original text when both answers add facts', async () => {
      invokeStructured.mockResolvedValue(
        reply({ refinedSummary: 'Staff nurse with 4 years in ICU care and ACLS certification at a 300-bed hospital.' }),
      );

      const result = await agent.refineSummary(ORIGINAL);

      expect(invokeStructured).toHaveBeenCalledTimes(2);
      expect(result.text).toBe(ORIGINAL);
      expect(result.notice).toContain('No safe improvement');
    });

    it('keeps the line breaks of the original when it is kept', async () => {
      invokeStructured.mockResolvedValue(reply({ refinedSummary: 'Nurse with 9 years of ICU care.' }));
      const withParagraphs = 'Staff nurse with 4 years in ICU care.\n\nSkilled in ventilator management.';

      const result = await agent.refineSummary(`  ${withParagraphs}  `);
      expect(result.text).toBe(withParagraphs);
    });

    it('lets an AI failure go up when fallback is not allowed', async () => {
      invokeStructured.mockRejectedValue(new AiUnavailableException());
      await expect(agent.refineSummary(ORIGINAL)).rejects.toThrow(AiUnavailableException);
    });

    it('uses the spacing fix when the AI fails and fallback is allowed', async () => {
      invokeStructured.mockRejectedValue(new AiUnavailableException());
      isHeuristicFallbackAllowed.mockReturnValue(true);

      const result = await agent.refineSummary(ORIGINAL);
      expect(result.text).toBe(ORIGINAL);
      expect(result.notice).toContain('AI is not available');
    });
  });

  describe('refineProjectBullets', () => {
    const DRAFT_LIST = [
      'built tracking platform for gas network with real-time map in Leaflet',
      'made dashboard for 40 field engineers',
      'wrote docs',
    ];

    it('matches bullets one to one by draft number, whatever order the AI uses', async () => {
      invokeStructured.mockResolvedValue(
        reply({
          refinedBullets: [
            { draftNumber: 2, text: 'Created a dashboard used daily by **40** field engineers to follow work orders.' },
            { draftNumber: 1, text: '- Built a real-time gas network tracking platform with an interactive **Leaflet** map.' },
            { draftNumber: 3, text: 'Wrote clear project documentation for the team and future maintainers.' },
          ],
        }),
      );

      const result = await agent.refineProjectBullets('Asset Trace', ['Leaflet'], DRAFT_LIST);

      expect(result.bulletList).toEqual([
        'Built a real-time gas network tracking platform with an interactive **Leaflet** map.',
        'Created a dashboard used daily by **40** field engineers to follow work orders.',
        'Wrote clear project documentation for the team and future maintainers.',
      ]);
      expect(result.notice).toBeNull();
    });

    it('keeps the original text of a bullet that adds facts or is missing', async () => {
      invokeStructured.mockResolvedValue(
        reply({
          refinedBullets: [
            { draftNumber: 1, text: 'Built a real-time tracking platform in Leaflet and AWS for 5,000 users.' },
            { draftNumber: 2, text: 'Created a dashboard for **40** field engineers to follow their daily work orders.' },
          ],
        }),
      );

      const result = await agent.refineProjectBullets('Asset Trace', ['Leaflet'], DRAFT_LIST);

      expect(result.bulletList[0]).toBe(DRAFT_LIST[0]);
      expect(result.bulletList[1]).toBe('Created a dashboard for **40** field engineers to follow their daily work orders.');
      expect(result.bulletList[2]).toBe(DRAFT_LIST[2]);
      expect(result.notice).toBe('2 bullets kept their original text because no safe improvement was found.');
    });

    it('removes bold that is not on a tool or number', async () => {
      invokeStructured.mockResolvedValue(
        reply({
          refinedBullets: [
            { draftNumber: 1, text: '**Delivered** a real-time gas network tracking platform with a **Leaflet** map view.' },
          ],
        }),
      );

      const result = await agent.refineProjectBullets('Asset Trace', ['Leaflet'], [DRAFT_LIST[0]]);
      expect(result.bulletList[0]).toBe(
        'Delivered a real-time gas network tracking platform with a **Leaflet** map view.',
      );
    });

    it('never adds a "Spearheaded" prefix when no API key is set', async () => {
      isAvailable.mockReturnValue(false);
      const result = await agent.refineProjectBullets('Asset Trace', ['Leaflet'], DRAFT_LIST);

      expect(result.bulletList).toEqual(DRAFT_LIST);
      expect(result.notice).toContain('AI is not available');
    });

    it('lets an AI failure go up when fallback is not allowed', async () => {
      invokeStructured.mockRejectedValue(new AiUnavailableException());
      await expect(agent.refineProjectBullets('X', [], DRAFT_LIST)).rejects.toThrow(AiUnavailableException);
    });
  });
});
