import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Repository } from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { Resume } from '../../resumes/entities/resume.entity';
import { AtsEvaluation } from '../entities/ats-evaluation.entity';
import { AtsCheckAgent } from '../agent/ats-check.agent';
import { ResumeTailorAgent } from '../agent/resume-tailor.agent';
import { AtsAnalyzerTool } from '../agent/tools/ats-analyzer.tool';
import { ResumeTailorTool } from '../agent/tools/resume-tailor.tool';
import { JdParserAgent } from '../agent/jd-parser.agent';
import { LlmService } from '../../../shared/ai/llm.service';
import { AiUnavailableException } from '../../../shared/ai/ai-unavailable.exception';
import { AtsScoreService } from './ats-score.service';
import { ScoreCalculatorService } from './score-calculator.service';

describe('AtsScoreService', () => {
  let service: AtsScoreService;
  let analyzerTool: AtsAnalyzerTool;
  let llmService: LlmService;
  const originalApiKey = process.env.OPENAI_API_KEY;
  const originalFallback = process.env.AI_ALLOW_HEURISTIC_FALLBACK;
  let mockResumeRepo: Partial<Record<keyof Repository<Resume>, jest.Mock>>;
  let mockAtsEvaluationRepo: Partial<Record<keyof Repository<AtsEvaluation>, jest.Mock>>;

  const mockUser: User = {
    id: 1,
    email: 'test@example.com',
    name: 'Test User',
    image: null,
    created_at: new Date(),
    updated_at: new Date(),
    resumes: [],
    accounts: [],
  };

  const mockResume: Resume = {
    id: 'resume-uuid-1',
    user_id: 1,
    name: 'Aswani Resume',
    position: 'Senior Software Engineer',
    data: {
      sectionOrder: ['sec-basic-1', 'sec-skills-1'],
      sections: {
        'sec-basic-1': {
          id: 'sec-basic-1',
          type: 'basic',
          title: 'Personal Info',
          visible: true,
          data: {
            name: 'Aswani Kumar',
            jobTitle: 'Senior Software Engineer',
            email: 'aswani@example.com',
          },
        },
        'sec-skills-1': {
          id: 'sec-skills-1',
          type: 'skills',
          title: 'Skills',
          visible: true,
          data: {
            items: ['TypeScript', 'NestJS', 'React', 'PostgreSQL'],
          },
        },
      },
    },
    created_at: new Date(),
    updated_at: new Date(),
    user: mockUser,
    resume_type: 'base',
    parent_resume_id: null,
    ats_evaluation_id: null,
  };

  /** Assigning undefined to process.env stores the string "undefined", so delete instead. */
  function restoreEnv(key: string, value: string | undefined) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  afterEach(() => {
    restoreEnv('OPENAI_API_KEY', originalApiKey);
    restoreEnv('AI_ALLOW_HEURISTIC_FALLBACK', originalFallback);
    jest.restoreAllMocks();
  });

  /** TypeScript is shown only in the summary (an editable line), NestJS in skills. */
  const RESUME_WITH_SUMMARY_DATA = {
    sectionOrder: ['b', 's', 'k'],
    sections: {
      b: { id: 'b', type: 'basic', visible: true, data: { name: 'Aswani Kumar', jobTitle: 'Software Engineer' } },
      s: {
        id: 's',
        type: 'summary',
        visible: true,
        data: { text: 'Software engineer building TypeScript APIs and leading code reviews for the team.' },
      },
      k: { id: 'k', type: 'skills', visible: true, data: { items: ['NestJS'] } },
    },
  };

  beforeEach(async () => {
    // Default: no API key, so the heuristic engine runs and no real AI call is made.
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_ALLOW_HEURISTIC_FALLBACK;

    mockResumeRepo = {
      findOne: jest.fn().mockImplementation(async ({ where }: any) => {
        if (where.id === 'resume-uuid-1') {
          return { ...mockResume };
        }
        if (where.id === 'resume-other-user') {
          return { ...mockResume, id: 'resume-other-user', user_id: 99 };
        }
        if (where.id === 'resume-with-summary') {
          return { ...mockResume, id: 'resume-with-summary', data: RESUME_WITH_SUMMARY_DATA };
        }
        return null;
      }),
      create: jest.fn().mockImplementation((dto) => ({ id: 'tailored-resume-uuid-1', ...dto })),
      save: jest.fn().mockImplementation(async (entity) => ({
        updated_at: new Date(),
        ...entity,
      })),
    };

    mockAtsEvaluationRepo = {
      create: jest.fn().mockImplementation((dto) => ({ id: 'eval-uuid-1', ...dto })),
      save: jest.fn().mockImplementation(async (entity) => ({ id: 'eval-uuid-1', ...entity })),
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AtsScoreService,
        AtsCheckAgent,
        AtsAnalyzerTool,
        ResumeTailorAgent,
        ResumeTailorTool,
        JdParserAgent,
        LlmService,
        ScoreCalculatorService,
        {
          provide: getRepositoryToken(Resume),
          useValue: mockResumeRepo,
        },
        {
          provide: getRepositoryToken(AtsEvaluation),
          useValue: mockAtsEvaluationRepo,
        },
      ],
    }).compile();

    service = module.get<AtsScoreService>(AtsScoreService);
    analyzerTool = module.get<AtsAnalyzerTool>(AtsAnalyzerTool);
    llmService = module.get<LlmService>(LlmService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkAtsScore', () => {
    it('should throw NotFoundException if resume does not exist', async () => {
      await expect(
        service.checkAtsScore(mockUser, {
          resumeId: 'non-existent-uuid',
          jobDescription: 'Software Engineer with TypeScript and React experience.',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if resume belongs to a different user', async () => {
      await expect(
        service.checkAtsScore(mockUser, {
          resumeId: 'resume-other-user',
          jobDescription: 'Software Engineer with TypeScript and React experience.',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should successfully evaluate ATS score for user owned resume', async () => {
      const result = await service.checkAtsScore(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription: 'We are looking for a Senior Software Engineer with TypeScript, NestJS, and AWS experience.',
      });

      expect(result).toBeDefined();
      expect(result.resumeId).toBe('resume-uuid-1');
      expect(result.resumeName).toBe('Aswani Resume');
      expect(result.position).toBe('Senior Software Engineer');
      expect(result.score).toBeGreaterThan(0);
      expect(result.rank).toBeDefined();
      expect(result.matchedSkills).toContain('TypeScript');
      expect(result.matchedSkills).toContain('NestJS');
      expect(result.analyzedAt).toBeTruthy();
    });
  });

  describe('checkAtsScore with the AI engine (LLM mocked)', () => {
    const JD =
      'Senior Software Engineer. You must have strong TypeScript skills. Experience with NestJS is required. AWS experience is a plus.';

    const EMPTY_TAILOR_OUTPUT = { edits: [], skillRenames: [] };

    function mockLlm(isJobDescription = true, tailorOutput: any = EMPTY_TAILOR_OUTPUT) {
      process.env.OPENAI_API_KEY = 'test-key';
      return jest.spyOn(llmService, 'invokeStructured').mockImplementation(async (task: string) => {
        const base = { latencyMs: 1, model: 'test-model', promptVersion: 'test', usage: null };
        if (task === 'tailor') {
          return { ...base, data: tailorOutput } as any;
        }
        if (task === 'jd_parser') {
          return {
            ...base,
            data: {
              isJobDescription,
              roleTitle: 'Senior Software Engineer',
              seniority: 'senior',
              minYearsExperience: null,
              companyName: null,
              requirements: isJobDescription
                ? [
                    { name: 'TypeScript', category: 'hard_skill', importance: 'must_have', evidenceQuote: 'You must have strong TypeScript skills', aliases: [] },
                    { name: 'NestJS', category: 'tool', importance: 'must_have', evidenceQuote: 'Experience with NestJS is required', aliases: [] },
                    { name: 'AWS', category: 'tool', importance: 'nice_to_have', evidenceQuote: 'AWS experience is a plus', aliases: ['Amazon Web Services'] },
                  ]
                : [],
            },
          } as any;
        }
        return {
          ...base,
          data: {
            // The AI wrongly misses NestJS; the code skill match must fix it.
            results: [
              { requirementId: 'R1', status: 'met', evidence: [{ lineId: 'SK1', quote: 'TypeScript' }], note: 'Listed.' },
              { requirementId: 'R2', status: 'not_met', evidence: [], note: 'Not found.' },
              { requirementId: 'R3', status: 'not_met', evidence: [], note: 'Not found.' },
            ],
            seniorityFit: 'match',
            seniorityReason: 'Same title.',
            summary: 'Good fit. The biggest gap is R3.',
            strengths: [{ requirementIds: ['R1'], text: 'You list TypeScript.' }],
            improvements: [{ requirementIds: ['R3'], text: 'R3 is missing.' }],
            recommendations: [{ requirementIds: ['R3'], text: 'If you have used AWS, add it to Skills.' }],
          },
        } as any;
      });
    }

    it('scores with requirements, saves the new columns and returns requirement details', async () => {
      const spy = mockLlm();

      const result = await service.checkAtsScore(mockUser, { resumeId: 'resume-uuid-1', jobDescription: JD });

      expect(spy).toHaveBeenCalledTimes(2);
      expect(result.engine).toBe('ai');
      expect(result.score).toBeGreaterThan(0);
      expect(result.rank).toBe(analyzerTool.getRankFromScore(result.score));
      expect(result.matchedSkills).toEqual(expect.arrayContaining(['TypeScript', 'NestJS']));
      expect(result.missingSkills).toEqual(['AWS']);
      expect(result.requirements?.map((r) => [r.id, r.status])).toEqual([
        ['R1', 'met'],
        ['R2', 'met'],
        ['R3', 'not_met'],
      ]);
      expect(result.scoreBreakdown?.pillarList.length).toBeGreaterThan(0);
      // Requirement ids never leak into user-facing text.
      expect(result.summary).not.toMatch(/\bR\d+\b/);

      expect(mockAtsEvaluationRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          engine: 'ai',
          jdHash: expect.any(String),
          scoringVersion: '2',
          jobRequirements: expect.objectContaining({ roleTitle: 'Senior Software Engineer' }),
        }),
      );
    });

    it('rejects text that is not a job description with 400', async () => {
      mockLlm(false);

      await expect(
        service.checkAtsScore(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: 'Mix two cups of flour with one egg and bake for twenty minutes at 180 degrees.',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns 503 when the AI fails and fallback is not allowed', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      jest.spyOn(llmService, 'invokeStructured').mockRejectedValue(new AiUnavailableException());

      await expect(
        service.checkAtsScore(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: 'Backend Developer role. Requires Go and Kubernetes experience for our platform team.',
        }),
      ).rejects.toThrow(AiUnavailableException);
      expect(mockAtsEvaluationRepo.save).not.toHaveBeenCalled();
    });

    const tasksOf = (spy: jest.SpyInstance) => spy.mock.calls.map((call) => call[0]);

    it('tailorResume with no edits keeps the score: nothing is re-assessed', async () => {
      const spy = mockLlm();

      const result = await service.tailorResume(mockUser, { resumeId: 'resume-uuid-1', jobDescription: JD });

      // parse + assess (baseline) + tailor. No second assess: nothing changed.
      expect(tasksOf(spy)).toEqual(['jd_parser', 'ats', 'tailor']);
      expect(result.engine).toBe('ai');
      expect(result.scoreDifference).toBe(0);
      expect(result.requirements?.length).toBe(3);
      expect(result.scoreBreakdown?.total).toBe(result.tailoredScore);
      const warningList = result.warnings ?? [];
      expect(new Set(warningList).size).toBe(warningList.length);
    });

    it('keeps a met requirement without a new AI call when its evidence is still there', async () => {
      const spy = mockLlm(true, {
        edits: [
          {
            itemId: 'SUM',
            newText: 'Software engineer building TypeScript APIs, leading code reviews and mentoring the team on clean code.',
            requirementIds: ['R1'],
            reason: 'Clearer.',
          },
        ],
        skillRenames: [],
      });

      const result = await service.tailorResume(mockUser, { resumeId: 'resume-with-summary', jobDescription: JD });

      expect(tasksOf(spy)).toEqual(['jd_parser', 'ats', 'tailor']);
      expect(result.requirements?.find((r) => r.id === 'R1')?.status).toBe('met');
      expect(result.changes.summary[0].title).toBe('Summary rewritten');
    });

    it('re-assesses only a requirement whose evidence an edit removed, and warns', async () => {
      const spy = mockLlm(true, {
        edits: [
          {
            itemId: 'SUM',
            newText: 'Software engineer building backend APIs and leading code reviews for the whole team.',
            requirementIds: [],
            reason: 'Shorter.',
          },
        ],
        skillRenames: [],
      });

      const result = await service.tailorResume(mockUser, { resumeId: 'resume-with-summary', jobDescription: JD });

      expect(tasksOf(spy)).toEqual(['jd_parser', 'ats', 'tailor', 'ats']);
      // The re-assessment is asked about R1 only.
      const reassessPrompt: string = spy.mock.calls[3][2];
      expect(reassessPrompt).toContain('"id": "R1"');
      expect(reassessPrompt).not.toContain('"id": "R3"');
      expect(result.requirements?.find((r) => r.id === 'R1')?.status).toBe('not_met');
      expect(result.scoreDifference).toBeLessThan(0);
      expect(result.warnings?.join(' ')).toContain('less clear in the tailored version: TypeScript');
    });

    it('suggests unmet skills with a real what-if score impact', async () => {
      mockLlm();

      const result = await service.tailorResume(mockUser, { resumeId: 'resume-uuid-1', jobDescription: JD });

      expect(result.suggestedSkills).toEqual([
        expect.objectContaining({
          name: 'AWS',
          reason: 'Job asks: "AWS experience is a plus"',
          relevance: 'medium',
          status: 'pending',
        }),
      ]);
      expect(result.suggestedSkills[0].scoreImpact).toBeGreaterThan(0);
    });

    it('marks a confirmed skill as met in code and stops suggesting it', async () => {
      const spy = mockLlm();

      const result = await service.tailorResume(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription: JD,
        confirmedSkills: ['AWS'],
      });

      expect(tasksOf(spy)).toEqual(['jd_parser', 'ats', 'tailor']);
      expect(result.requirements?.find((r) => r.id === 'R3')?.status).toBe('met');
      expect(result.suggestedSkills).toEqual([]);
      expect(result.scoreDifference).toBeGreaterThan(0);
    });

    describe('baseline reuse', () => {
      async function runAtsCheck() {
        const check = await service.checkAtsScore(mockUser, { resumeId: 'resume-uuid-1', jobDescription: JD });
        const savedEntity = mockAtsEvaluationRepo.create!.mock.results[0].value;
        return { check, savedEntity };
      }

      it('reuses the linked ATS check, so the "before" score is the one the user saw', async () => {
        const spy = mockLlm();
        const { check, savedEntity } = await runAtsCheck();
        mockAtsEvaluationRepo.findOne!.mockResolvedValueOnce({
          ...savedEntity,
          createdAt: new Date(Date.now() + 1000),
        });
        spy.mockClear();

        const result = await service.tailorResume(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: JD,
          atsEvaluationId: 'eval-uuid-1',
        });

        expect(tasksOf(spy)).toEqual(['tailor']);
        expect(result.originalScore).toBe(check.score);
        expect(result.atsEvaluationId).toBe('eval-uuid-1');
      });

      it('does not reuse an evaluation of a different resume', async () => {
        const spy = mockLlm();
        const { savedEntity } = await runAtsCheck();
        mockAtsEvaluationRepo.findOne!.mockResolvedValueOnce({
          ...savedEntity,
          resumeId: 'some-other-resume',
          createdAt: new Date(Date.now() + 1000),
        });
        spy.mockClear();

        await service.tailorResume(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: JD,
          atsEvaluationId: 'eval-uuid-1',
        });

        // The JD parse is cached, but the resume is assessed again.
        expect(tasksOf(spy)).toEqual(['ats', 'tailor']);
      });

      it('does not reuse it when the resume changed after the check', async () => {
        const spy = mockLlm();
        const { savedEntity } = await runAtsCheck();
        mockAtsEvaluationRepo.findOne!.mockResolvedValueOnce({
          ...savedEntity,
          createdAt: new Date(Date.now() - 60_000),
        });
        spy.mockClear();

        await service.tailorResume(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: JD,
          atsEvaluationId: 'eval-uuid-1',
        });

        expect(tasksOf(spy)).toEqual(['ats', 'tailor']);
      });

      it('does not reuse it for a different job description', async () => {
        const spy = mockLlm();
        const { savedEntity } = await runAtsCheck();
        mockAtsEvaluationRepo.findOne!.mockResolvedValueOnce({
          ...savedEntity,
          createdAt: new Date(Date.now() + 1000),
        });
        spy.mockClear();

        await service.tailorResume(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: `${JD} Docker is a plus.`,
          atsEvaluationId: 'eval-uuid-1',
        });

        expect(tasksOf(spy)).toEqual(['jd_parser', 'ats', 'tailor']);
      });
    });

    it('returns 503 from tailoring when the AI fails and fallback is not allowed', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      jest.spyOn(llmService, 'invokeStructured').mockRejectedValue(new AiUnavailableException());

      await expect(
        service.tailorResume(mockUser, { resumeId: 'resume-uuid-1', jobDescription: JD }),
      ).rejects.toThrow(AiUnavailableException);
      expect(mockResumeRepo.save).not.toHaveBeenCalled();
    });

    it('uses the heuristic when the AI fails and fallback is allowed', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      process.env.AI_ALLOW_HEURISTIC_FALLBACK = 'true';
      jest.spyOn(llmService, 'invokeStructured').mockRejectedValue(new AiUnavailableException());

      const result = await service.checkAtsScore(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription: 'Frontend Developer role. Requires Vue and Tailwind experience for our product team.',
      });

      expect(result.engine).toBe('heuristic');
      expect(result.warnings?.length).toBeGreaterThan(0);
    });
  });

  describe('tailorResume', () => {
    it('should throw NotFoundException if resume does not exist', async () => {
      await expect(
        service.tailorResume(mockUser, {
          resumeId: 'non-existent-uuid',
          jobDescription: 'Software Engineer with TypeScript and React experience.',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if resume belongs to a different user', async () => {
      await expect(
        service.tailorResume(mockUser, {
          resumeId: 'resume-other-user',
          jobDescription: 'Software Engineer with TypeScript and React experience.',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return a tailoredScore whose rank is derived from that same score, not from a separate heuristic blend', async () => {
      const result = await service.tailorResume(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription:
          'We are looking for a Senior Software Engineer with TypeScript, NestJS, React, and AWS experience. AWS is required.',
        confirmedSkills: ['AWS'],
      });

      expect(result).toBeDefined();
      expect(result.tailoredScore).toBeGreaterThanOrEqual(0);
      expect(result.tailoredScore).toBeLessThanOrEqual(100);
      // The rank must always be exactly what getRankFromScore derives from the
      // reported score — no independently-computed score/rank pair.
      expect(result.tailoredRank).toBe(analyzerTool.getRankFromScore(result.tailoredScore));
      expect(result.originalRank).toBe(analyzerTool.getRankFromScore(result.originalScore));
      expect(result.scoreDifference).toBe(result.tailoredScore - result.originalScore);
    });

    it('reports which engine scored the resume and warns when it was the heuristic', async () => {
      const result = await service.tailorResume(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription:
          'We are looking for a Senior Software Engineer with TypeScript, NestJS, React, and AWS experience.',
      });

      expect(result.engine).toBe('heuristic');
      expect(result.warnings?.some((w) => w.includes('basic keyword checker'))).toBe(true);
    });

    it('rejects an atsEvaluationId that belongs to another user', async () => {
      mockAtsEvaluationRepo.findOne!.mockResolvedValueOnce({ id: 'eval-other', userId: 99 });

      await expect(
        service.tailorResume(mockUser, {
          resumeId: 'resume-uuid-1',
          jobDescription: 'Software Engineer with TypeScript and React experience.',
          atsEvaluationId: 'eval-other',
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockResumeRepo.save).not.toHaveBeenCalled();
    });

    it('still tailors when the atsEvaluationId no longer exists, but does not link it', async () => {
      const result = await service.tailorResume(mockUser, {
        resumeId: 'resume-uuid-1',
        jobDescription: 'Software Engineer with TypeScript and React experience.',
        atsEvaluationId: 'eval-missing',
      });

      expect(result.atsEvaluationId).toBeUndefined();
      expect(mockResumeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ ats_evaluation_id: null }),
      );
    });
  });

  describe('applyTailoredResume', () => {
    it('should throw BadRequestException (not NotFoundException) for invalid tailored resume data', async () => {
      await expect(
        service.applyTailoredResume(mockUser, {
          resumeId: 'resume-uuid-1',
          tailoredData: null as any,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if resume does not exist', async () => {
      await expect(
        service.applyTailoredResume(mockUser, {
          resumeId: 'non-existent-uuid',
          tailoredData: { sections: {} },
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
