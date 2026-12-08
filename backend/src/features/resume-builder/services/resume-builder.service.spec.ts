import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { ResumeExtractorAgent } from '../agent/resume-extractor.agent';
import { SummaryRefinerAgent } from '../agent/summary-refiner.agent';
import { PdfExtractorService } from './pdf-extractor.service';
import { ResumeBuilderService } from './resume-builder.service';

describe('ResumeBuilderService', () => {
  let service: ResumeBuilderService;
  let summaryRefinerAgent: SummaryRefinerAgent;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResumeBuilderService,
        {
          provide: PdfExtractorService,
          useValue: {
            extractTextFromPdf: jest.fn(),
          },
        },
        {
          provide: ResumeExtractorAgent,
          useValue: {
            extractResume: jest.fn(),
          },
        },
        {
          provide: SummaryRefinerAgent,
          useValue: {
            refineSummary: jest.fn(),
            refineProjectBullets: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ResumeBuilderService>(ResumeBuilderService);
    summaryRefinerAgent = module.get<SummaryRefinerAgent>(SummaryRefinerAgent);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('refineSummary', () => {
    it('should throw BadRequestException if summary is empty or only whitespace', async () => {
      await expect(service.refineSummary({ summary: '' })).rejects.toThrow(BadRequestException);
      await expect(service.refineSummary({ summary: '    ' })).rejects.toThrow(BadRequestException);
    });

    it('should call summaryRefinerAgent and return oldSummary and newSummary', async () => {
      const originalText = 'Passionate developer with 3 years experience building web apps.';
      const refinedText = 'Developer with 3 years of experience building web apps.';

      jest
        .spyOn(summaryRefinerAgent, 'refineSummary')
        .mockResolvedValue({ notice: null, text: refinedText });

      const response = await service.refineSummary({ summary: originalText });

      expect(summaryRefinerAgent.refineSummary).toHaveBeenCalledWith(originalText);
      expect(response).toEqual({
        oldSummary: originalText,
        newSummary: refinedText,
        notice: undefined,
      });
    });

    it('passes the notice on when the original text was kept', async () => {
      jest.spyOn(summaryRefinerAgent, 'refineSummary').mockResolvedValue({
        notice: 'No safe improvement was found.',
        text: 'Nurse with 4 years in ICU care.',
      });

      const response = await service.refineSummary({ summary: 'Nurse with 4 years in ICU care.' });
      expect(response.notice).toBe('No safe improvement was found.');
    });
  });

  describe('refineProjectBullets', () => {
    it('returns original and refined bullets of the same length, plus the notice', async () => {
      jest.spyOn(summaryRefinerAgent, 'refineProjectBullets').mockResolvedValue({
        bulletList: ['Built a map view with Leaflet for live asset tracking.', 'Kept as is.'],
        notice: '1 bullet kept its original text because no safe improvement was found.',
      });

      const response = await service.refineProjectBullets({
        bullets: ['built   map view with Leaflet', '', 'Kept as is.'],
        technologies: ['Leaflet'],
      });

      expect(response.originalBullets).toEqual(['built map view with Leaflet', 'Kept as is.']);
      expect(response.refinedBullets).toHaveLength(2);
      expect(response.notice).toContain('1 bullet');
    });
  });
});
