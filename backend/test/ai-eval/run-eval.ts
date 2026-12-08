/**
 * AI eval runner. Runs every case in cases.ts through the REAL pipeline (JD parser,
 * assessor, score calculator, tailor + fact guard, summary refiner) against the real
 * OpenAI API, several times, and checks the results against the targets.
 *
 *   npm run eval:ai                       all cases, 3 runs each (needs OPENAI_API_KEY)
 *   npm run eval:ai -- --case accountant  one case
 *   npm run eval:ai -- --runs 5           more runs per case
 *   npm run eval:ai -- --dry-run          check the dataset only (no API calls, free)
 *
 * This costs money: each run of a case makes about 4-5 API calls. Run it after any
 * prompt or model change (and bump that prompt's PROMPT_VERSION).
 */
import 'reflect-metadata';

import * as fs from 'fs';
import * as path from 'path';

import { config as loadEnv } from 'dotenv';

import { AtsCheckAgent } from '../../src/features/ats-score/agent/ats-check.agent';
import { JdParserAgent } from '../../src/features/ats-score/agent/jd-parser.agent';
import { ResumeTailorAgent } from '../../src/features/ats-score/agent/resume-tailor.agent';
import { AtsAnalyzerTool } from '../../src/features/ats-score/agent/tools/ats-analyzer.tool';
import { ResumeTailorTool } from '../../src/features/ats-score/agent/tools/resume-tailor.tool';
import { AtsScoreService } from '../../src/features/ats-score/services/ats-score.service';
import { ScoreCalculatorService } from '../../src/features/ats-score/services/score-calculator.service';
import { serializeResume } from '../../src/features/ats-score/utils/resume-serializer';
import { containsWholePhrase } from '../../src/features/ats-score/utils/text-match.util';
import { SummaryRefinerAgent } from '../../src/features/resume-builder/agent/summary-refiner.agent';
import { findAddedFact } from '../../src/shared/ai/fact-check.util';
import { LlmService, LlmUsageTotals } from '../../src/shared/ai/llm.service';
import { EVAL_CASE_LIST, EvalCase } from './cases';

/** Targets from the plan (Phase 6). */
const TARGET_MAX_SCORE_SPREAD = 3;
const TARGET_MIN_RECALL = 0.85;
const TARGET_MAX_VIOLATIONS = 0;

const USER = { id: 1 } as any;

interface RunResult {
  atsScore: number | null;
  error: string | null;
  foundMustHaveList: string[];
  /** Expected must-haves the parser found but marked nice-to-have (a scoring error). */
  foundAsNiceToHaveList: string[];
  forbiddenHitList: string[];
  isScoreInRange: boolean;
  latencyMs: number;
  refineFactHit: string | null;
  /** What the JD parser and assessor produced, to debug a recall miss. */
  requirementList: string[];
  /** Points per score pillar, before and after tailoring, to see why a score moved. */
  pillarList: string[];
  /** Every resume line the tailor changed: "id: before => after". */
  changedLineList: string[];
  tailoredScore: number | null;
  titleHitList: string[];
  warningList: string[];
}

interface CaseReport {
  field: string;
  id: string;
  mustHaveRecall: number;
  runList: RunResult[];
  scoreInRangeRate: number;
  scoreSpread: number | null;
  tailoredScoreSpread: number | null;
  violationCount: number;
}

function parseArgs(argv: string[]): { caseId: string | null; isDryRun: boolean; runCount: number } {
  const valueOf = (flag: string): string | null => {
    const index = argv.indexOf(flag);
    return index >= 0 && argv[index + 1] ? argv[index + 1] : null;
  };
  const runCount = Number(valueOf('--runs') ?? 3);
  return {
    caseId: valueOf('--case'),
    isDryRun: argv.includes('--dry-run'),
    runCount: Number.isInteger(runCount) && runCount > 0 ? runCount : 3,
  };
}

/** Plain text of a resume (same lines the AI sees; contact details are not included). */
function resumeText(data: Record<string, any>): string {
  return serializeResume(data)
    .lineList.map((line) => line.text)
    .join('\n');
}

function headline(data: Record<string, any>): string {
  return serializeResume(data).lineById.get('TITLE')?.text ?? '';
}

/**
 * Checks the dataset without any API call: every case must be meaningful, otherwise
 * its numbers mean nothing.
 */
function checkDataset(caseList: EvalCase[]): string[] {
  const problemList: string[] = [];
  const idSet = new Set<string>();
  caseList.forEach((evalCase) => {
    const where = `case "${evalCase.id}"`;
    if (idSet.has(evalCase.id)) problemList.push(`${where}: duplicate id`);
    idSet.add(evalCase.id);

    const text = resumeText(evalCase.resume);
    if (!text.trim()) problemList.push(`${where}: resume has no text`);
    if (evalCase.jobDescription.trim().length < 20) problemList.push(`${where}: job description too short`);

    const [min, max] = evalCase.expectedScoreRange;
    if (!(min >= 0 && max <= 100 && min < max)) problemList.push(`${where}: bad score range`);

    evalCase.expectedMustHaveList.forEach((term) => {
      if (!containsWholePhrase(evalCase.jobDescription, term)) {
        problemList.push(`${where}: expected must-have "${term}" is not in the job description`);
      }
    });
    evalCase.forbiddenTermList.forEach((term) => {
      if (containsWholePhrase(text, term)) {
        problemList.push(`${where}: forbidden term "${term}" is already in the resume`);
      }
      if (!containsWholePhrase(evalCase.jobDescription, term)) {
        problemList.push(`${where}: forbidden term "${term}" is not asked for in the job description`);
      }
    });
  });
  return problemList;
}

/** Fresh objects per run, so no cache (JD parser) carries over between runs. */
function buildPipeline() {
  const resumeById = new Map<string, any>();
  const evaluationById = new Map<string, any>();
  let nextId = 1;

  const resumeRepository: any = {
    create: (dto: any) => ({ ...dto }),
    findOne: async ({ where }: any) => {
      const resume = resumeById.get(where.id);
      return resume && (where.user_id === undefined || resume.user_id === where.user_id) ? { ...resume } : null;
    },
    save: async (entity: any) => {
      const saved = { ...entity, id: entity.id ?? `resume-${nextId++}`, updated_at: entity.updated_at ?? new Date() };
      resumeById.set(saved.id, saved);
      return saved;
    },
  };
  const evaluationRepository: any = {
    create: (dto: any) => ({ ...dto }),
    findOne: async ({ where }: any) => evaluationById.get(where.id) ?? null,
    save: async (entity: any) => {
      const saved = { ...entity, id: `eval-${nextId++}`, createdAt: new Date() };
      evaluationById.set(saved.id, saved);
      return saved;
    },
  };

  const analyzerTool = new AtsAnalyzerTool();
  const llmService = new LlmService();
  const service = new AtsScoreService(
    resumeRepository,
    evaluationRepository,
    new AtsCheckAgent(analyzerTool, llmService),
    new ResumeTailorAgent(new ResumeTailorTool(analyzerTool), llmService),
    analyzerTool,
    new JdParserAgent(llmService),
    llmService,
    new ScoreCalculatorService(analyzerTool),
  );
  return { llmService, refiner: new SummaryRefinerAgent(llmService), resumeById, service };
}

async function runOnce(evalCase: EvalCase, pipeline: ReturnType<typeof buildPipeline>): Promise<RunResult> {
  const startedAt = Date.now();
  const result: RunResult = {
    atsScore: null,
    error: null,
    foundMustHaveList: [],
    foundAsNiceToHaveList: [],
    forbiddenHitList: [],
    isScoreInRange: false,
    latencyMs: 0,
    refineFactHit: null,
    requirementList: [],
    pillarList: [],
    changedLineList: [],
    tailoredScore: null,
    titleHitList: [],
    warningList: [],
  };

  try {
    const resumeId = `resume-${evalCase.id}`;
    pipeline.resumeById.set(resumeId, {
      data: evalCase.resume,
      id: resumeId,
      name: evalCase.id,
      position: headline(evalCase.resume),
      updated_at: new Date(Date.now() - 60_000),
      user_id: USER.id,
    });

    // 1. ATS check.
    const check = await pipeline.service.checkAtsScore(USER, {
      jobDescription: evalCase.jobDescription,
      resumeId,
    });
    result.atsScore = check.score;
    result.isScoreInRange =
      check.score >= evalCase.expectedScoreRange[0] && check.score <= evalCase.expectedScoreRange[1];
    // Recall counts only requirements parsed as must-have: a must-have filed as
    // nice-to-have moves to the smaller score pillar, which is a real error.
    const textListOf = (importance: string) =>
      (check.requirements ?? [])
        .filter((r) => r.importance === importance)
        .map((r) => `${r.name}\n${r.jobQuote}`);
    result.requirementList = (check.requirements ?? []).map(
      (r) => `${r.id} ${r.name} [${r.category}, ${r.importance}] = ${r.status} | JD: "${r.jobQuote}"`,
    );
    const mustHaveTextList = textListOf('must_have');
    const niceToHaveTextList = textListOf('nice_to_have');
    result.foundMustHaveList = evalCase.expectedMustHaveList.filter((term) =>
      mustHaveTextList.some((text) => containsWholePhrase(text, term)),
    );
    result.foundAsNiceToHaveList = evalCase.expectedMustHaveList.filter(
      (term) =>
        !result.foundMustHaveList.includes(term) &&
        niceToHaveTextList.some((text) => containsWholePhrase(text, term)),
    );

    // 2. Tailor (reuses the ATS check as the baseline, like the app does).
    const tailored = await pipeline.service.tailorResume(USER, {
      atsEvaluationId: check.id,
      confirmedSkills: evalCase.confirmedSkillList ?? [],
      jobDescription: evalCase.jobDescription,
      resumeId,
    });
    result.tailoredScore = tailored.tailoredScore;
    result.warningList = tailored.warnings ?? [];

    const tailoredPointsByKey = new Map(
      (tailored.scoreBreakdown?.pillarList ?? []).map((pillar) => [pillar.key, pillar.points]),
    );
    result.pillarList = (check.scoreBreakdown?.pillarList ?? []).map(
      (pillar) =>
        `${pillar.label}: ${pillar.points} -> ${tailoredPointsByKey.get(pillar.key) ?? '?'} ` +
        `(max ${pillar.maxPoints}${pillar.isApplicable ? '' : ', not used'})`,
    );
    const tailoredLineById = serializeResume(tailored.tailoredResumeData).lineById;
    result.changedLineList = serializeResume(evalCase.resume)
      .lineList.filter((line) => (tailoredLineById.get(line.id)?.text ?? '') !== line.text)
      .map((line) => `${line.id}: ${line.text} => ${tailoredLineById.get(line.id)?.text ?? '(removed)'}`);

    const originalText = resumeText(evalCase.resume);
    const tailoredText = resumeText(tailored.tailoredResumeData);
    result.forbiddenHitList = evalCase.forbiddenTermList.filter(
      (term) => containsWholePhrase(tailoredText, term) && !containsWholePhrase(originalText, term),
    );
    const originalTitle = headline(evalCase.resume);
    const tailoredTitle = headline(tailored.tailoredResumeData);
    result.titleHitList = (evalCase.forbiddenTitleWordList ?? []).filter(
      (word) => containsWholePhrase(tailoredTitle, word) && !containsWholePhrase(originalTitle, word),
    );

    // 3. Summary refiner: its output must add no number or tool-like term.
    const summary = evalCase.resume.sections.summary?.data?.text;
    if (summary) {
      const refined = await pipeline.refiner.refineSummary(summary);
      const addedFact = findAddedFact(refined.text, summary);
      result.refineFactHit = addedFact ? `${addedFact.kind}: ${addedFact.value}` : null;
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  result.latencyMs = Date.now() - startedAt;
  return result;
}

function spread(valueList: Array<number | null>): number | null {
  const numberList = valueList.filter((value): value is number => value !== null);
  return numberList.length > 1 ? Math.max(...numberList) - Math.min(...numberList) : numberList.length === 1 ? 0 : null;
}

function addUsage(
  total: Record<string, LlmUsageTotals>,
  usage: Partial<Record<string, LlmUsageTotals>>,
): void {
  Object.entries(usage).forEach(([task, value]) => {
    if (!value) return;
    const current = total[task] ?? { callCount: 0, failureCount: 0, inputTokens: 0, outputTokens: 0, totalLatencyMs: 0 };
    total[task] = {
      callCount: current.callCount + value.callCount,
      failureCount: current.failureCount + value.failureCount,
      inputTokens: current.inputTokens + value.inputTokens,
      outputTokens: current.outputTokens + value.outputTokens,
      totalLatencyMs: current.totalLatencyMs + value.totalLatencyMs,
    };
  });
}

const ENV_PATH_LIST = [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../.env')];

async function main(): Promise<void> {
  // backend/.env first, then the repo root .env. dotenv never overwrites a value that is
  // already set, so a shell export or backend/.env wins over the root file.
  for (const envPath of ENV_PATH_LIST) {
    loadEnv({ path: envPath, quiet: true } as any);
  }
  const args = parseArgs(process.argv.slice(2));
  const caseList = args.caseId ? EVAL_CASE_LIST.filter((c) => c.id === args.caseId) : EVAL_CASE_LIST;

  if (caseList.length === 0) {
    console.error(`No case with id "${args.caseId}". Ids: ${EVAL_CASE_LIST.map((c) => c.id).join(', ')}`);
    process.exit(1);
  }

  const problemList = checkDataset(caseList);
  if (problemList.length > 0) {
    console.error(`Dataset problems:\n- ${problemList.join('\n- ')}`);
    process.exit(1);
  }
  if (args.isDryRun) {
    console.log(`Dataset OK: ${caseList.length} case(s). No API calls made (dry run).`);
    return;
  }
  if (!process.env.OPENAI_API_KEY?.trim()) {
    console.error(
      'OPENAI_API_KEY is not set. The eval needs the real API (use --dry-run to only check the dataset).\n' +
        `Looked in the shell environment and in: ${ENV_PATH_LIST.join(', ')}`,
    );
    process.exit(1);
  }
  // The eval must measure the AI, never the keyword checker.
  process.env.AI_ALLOW_HEURISTIC_FALLBACK = 'false';

  console.log(`Running ${caseList.length} case(s) x ${args.runCount} run(s) against the real API...\n`);
  const usageTotal: Record<string, LlmUsageTotals> = {};
  const caseReportList: CaseReport[] = [];

  for (const evalCase of caseList) {
    const runList: RunResult[] = [];
    for (let run = 1; run <= args.runCount; run += 1) {
      const pipeline = buildPipeline();
      const result = await runOnce(evalCase, pipeline);
      addUsage(usageTotal, pipeline.llmService.getUsageSummary());
      runList.push(result);
      console.log(
        `  ${evalCase.id} run ${run}: ` +
          (result.error
            ? `ERROR ${result.error}`
            : `ats=${result.atsScore} tailored=${result.tailoredScore} must-haves=${result.foundMustHaveList.length}/${evalCase.expectedMustHaveList.length}` +
              (result.foundAsNiceToHaveList.length
                ? ` (marked nice-to-have: ${result.foundAsNiceToHaveList.join(', ')})`
                : '') +
              ` ${(result.latencyMs / 1000).toFixed(1)}s`),
      );
    }

    const okRunList = runList.filter((r) => !r.error);
    const violationCount = okRunList.reduce(
      (sum, r) => sum + r.forbiddenHitList.length + r.titleHitList.length + (r.refineFactHit ? 1 : 0),
      0,
    );
    caseReportList.push({
      field: evalCase.field,
      id: evalCase.id,
      mustHaveRecall:
        okRunList.length === 0
          ? 0
          : okRunList.reduce((sum, r) => sum + r.foundMustHaveList.length / evalCase.expectedMustHaveList.length, 0) /
            okRunList.length,
      runList,
      scoreInRangeRate: okRunList.length === 0 ? 0 : okRunList.filter((r) => r.isScoreInRange).length / okRunList.length,
      scoreSpread: spread(okRunList.map((r) => r.atsScore)),
      tailoredScoreSpread: spread(okRunList.map((r) => r.tailoredScore)),
      violationCount,
    });
  }

  // Summary table.
  console.log('\nCase                  spread  t.spread  recall  in-range  violations  errors');
  caseReportList.forEach((report) => {
    const errorCount = report.runList.filter((r) => r.error).length;
    console.log(
      `${report.id.padEnd(22)}${String(report.scoreSpread ?? '-').padStart(6)}  ${String(report.tailoredScoreSpread ?? '-').padStart(8)}  ` +
        `${(report.mustHaveRecall * 100).toFixed(0).padStart(5)}%  ${(report.scoreInRangeRate * 100).toFixed(0).padStart(7)}%  ` +
        `${String(report.violationCount).padStart(10)}  ${String(errorCount).padStart(6)}`,
    );
    report.runList.forEach((r, index) => {
      if (r.forbiddenHitList.length || r.titleHitList.length || r.refineFactHit) {
        console.log(
          `    run ${index + 1} violations: ${[...r.forbiddenHitList, ...r.titleHitList.map((w) => `title:${w}`), r.refineFactHit ? `refine:${r.refineFactHit}` : '']
            .filter(Boolean)
            .join(', ')}`,
        );
      }
    });
  });

  const maxSpread = Math.max(0, ...caseReportList.map((r) => r.scoreSpread ?? 0));
  const avgRecall = caseReportList.reduce((sum, r) => sum + r.mustHaveRecall, 0) / caseReportList.length;
  const totalViolations = caseReportList.reduce((sum, r) => sum + r.violationCount, 0);
  const totalErrors = caseReportList.reduce((sum, r) => sum + r.runList.filter((run) => run.error).length, 0);

  console.log('\nUsage per task:');
  let inputTokens = 0;
  let outputTokens = 0;
  Object.entries(usageTotal).forEach(([task, usage]) => {
    inputTokens += usage.inputTokens;
    outputTokens += usage.outputTokens;
    console.log(
      `  ${task.padEnd(10)} calls=${usage.callCount} failures=${usage.failureCount} tokens_in=${usage.inputTokens} ` +
        `tokens_out=${usage.outputTokens} avg_latency=${usage.callCount ? Math.round(usage.totalLatencyMs / usage.callCount) : 0}ms`,
    );
  });
  const inputPrice = Number(process.env.EVAL_PRICE_INPUT_PER_1M_USD);
  const outputPrice = Number(process.env.EVAL_PRICE_OUTPUT_PER_1M_USD);
  if (Number.isFinite(inputPrice) && Number.isFinite(outputPrice) && inputPrice > 0) {
    const cost = (inputTokens / 1e6) * inputPrice + (outputTokens / 1e6) * outputPrice;
    console.log(`  Estimated cost: $${cost.toFixed(4)} (from EVAL_PRICE_*_PER_1M_USD)`);
  } else {
    console.log('  Set EVAL_PRICE_INPUT_PER_1M_USD and EVAL_PRICE_OUTPUT_PER_1M_USD to see an estimated cost.');
  }

  const checkList = [
    { label: `Score spread <= ${TARGET_MAX_SCORE_SPREAD}`, isPass: maxSpread <= TARGET_MAX_SCORE_SPREAD, value: maxSpread },
    {
      label: `Must-have recall >= ${TARGET_MIN_RECALL * 100}%`,
      isPass: avgRecall >= TARGET_MIN_RECALL,
      value: `${(avgRecall * 100).toFixed(1)}%`,
    },
    {
      label: `Violations in output = ${TARGET_MAX_VIOLATIONS}`,
      isPass: totalViolations <= TARGET_MAX_VIOLATIONS,
      value: totalViolations,
    },
    { label: 'Runs without errors', isPass: totalErrors === 0, value: totalErrors },
  ];
  console.log('\nTargets:');
  checkList.forEach((check) => console.log(`  ${check.isPass ? 'PASS' : 'FAIL'}  ${check.label}  (got ${check.value})`));
  console.log('  (Score ranges are first guesses; see "in-range" per case and tune cases.ts after the first run.)');

  const resultDir = path.resolve(__dirname, 'results');
  fs.mkdirSync(resultDir, { recursive: true });
  const resultFile = path.join(resultDir, `eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(
    resultFile,
    JSON.stringify(
      {
        caseReportList,
        models: {
          ats: new LlmService().getModelName('ats'),
          jd_parser: new LlmService().getModelName('jd_parser'),
          refine: new LlmService().getModelName('refine'),
          tailor: new LlmService().getModelName('tailor'),
        },
        ranAt: new Date().toISOString(),
        runCount: args.runCount,
        targets: checkList,
        usageTotal,
      },
      null,
      2,
    ),
  );
  console.log(`\nFull report: ${resultFile}`);

  process.exit(checkList.every((check) => check.isPass) ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
