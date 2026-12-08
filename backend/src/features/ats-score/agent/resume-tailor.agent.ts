import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { LlmService } from '../../../shared/ai/llm.service';
import {
  JobRequirement,
  JobRequirements,
  RequirementResult,
} from '../models/job-requirements.interface';
import {
  TailorChangeItem,
  TailoredChangesGroupDto,
} from '../models/resume-tailor.dto';
import {
  TAILOR_PROMPT_VERSION,
  TAILOR_SYSTEM_PROMPT,
  buildTailorUserPrompt,
} from '../prompt/resume-tailor.prompt';
import { ExperienceFacts } from '../utils/experience-calculator';
import { ResumeLine, SerializedResume } from '../utils/resume-serializer';
import { areSkillsEquivalent, isSkillCoveredByCandidate } from '../utils/skill-aliases';
import {
  GuardContext,
  GuardRule,
  checkTailorEdit,
  isSkillRenameAllowed,
} from '../utils/tailor-fact-guard';
import { normalizeForMatch } from '../utils/text-match.util';
import { DeterministicTailorResult, ResumeTailorTool } from './tools/resume-tailor.tool';

/** Strict-mode output schema: edits by item id, plus skill renames. */
export const tailorOutputSchema = z.object({
  edits: z.array(
    z.object({
      itemId: z.string().describe('Editable item id, e.g. TITLE, SUM or EXP1.B2'),
      newText: z.string().describe('The full new text for this item'),
      requirementIds: z.array(z.string()).describe('Requirement ids this edit helps; may be empty'),
      reason: z.string().describe('Max 20 words, plain English, for the candidate'),
    }),
  ),
  skillRenames: z.array(
    z.object({
      from: z.string().describe('Existing skill name, exactly as in the resume'),
      to: z.string().describe("The job's name for exactly the same skill"),
      requirementId: z.string().nullable().describe('Requirement id this rename matches, or null'),
    }),
  ),
});

type TailorOutput = z.infer<typeof tailorOutputSchema>;

export interface TailorInput {
  confirmedSkillList: string[];
  facts: ExperienceFacts;
  jobRequirements: JobRequirements;
  rejectedSkillList: string[];
  /** Requirement results of the ORIGINAL resume (the baseline). */
  resultList: RequirementResult[];
  resumeData: Record<string, any>;
  /** Serialized ORIGINAL resume (same as serializeResume(resumeData)). */
  serialized: SerializedResume;
}

export interface AppliedEdit {
  after: string;
  before: string;
  itemId: string;
  line: ResumeLine;
  reason: string;
  /** Valid requirement ids this edit is meant to help. */
  requirementIdList: string[];
}

export interface AiTailorResult {
  appliedEditList: AppliedEdit[];
  changes: TailoredChangesGroupDto;
  promptVersion: string;
  /** Count of AI edits dropped by the fact guard, per rule (for logs and tests). */
  rejectedCountByRule: Partial<Record<GuardRule, number>>;
  tailoredResumeData: Record<string, any>;
  warnings: string[];
}

interface SkillPlanResult {
  addedList: string[];
  isReordered: boolean;
  renameList: Array<{ from: string; to: string }>;
  hasSkillsSection: boolean;
}

const MAX_CHANGE_TEXT_CHARS = 140;

/** Guard rules that mean "this edit added a fact"; these are counted in the user warning. */
const FACT_GUARD_RULE_LIST: GuardRule[] = [
  'company',
  'level',
  'new_term',
  'numbers',
  'rejected_skill',
  'unmet_requirement',
];

/**
 * Tailors a resume for one job with checked edits.
 *
 * The AI proposes new text for existing items (headline, summary, bullets) by id.
 * Code then checks every edit with the fact guard (G1-G8), applies accepted edits by
 * id to a copy of the resume (names, dates and companies are never touched), orders
 * skills and adds confirmed skills itself, and builds the change list from the real
 * differences. The AI never returns a full resume.
 */
@Injectable()
export class ResumeTailorAgent {
  private readonly logger = new Logger(ResumeTailorAgent.name);

  constructor(
    private readonly tailorTool: ResumeTailorTool,
    private readonly llmService: LlmService,
  ) {}

  /**
   * AI tailoring with checked edits.
   *
   * @throws AiUnavailableException when the AI call fails (the caller decides about
   *   any fallback, so both scores and the edits always come from one engine).
   */
  async tailor(input: TailorInput): Promise<AiTailorResult> {
    const response = await this.llmService.invokeStructured(
      'tailor',
      TAILOR_SYSTEM_PROMPT,
      buildTailorUserPrompt(input),
      tailorOutputSchema,
      { promptVersion: TAILOR_PROMPT_VERSION, schemaName: 'resume_edits' },
    );

    const guardContext: GuardContext = {
      confirmedSkillList: input.confirmedSkillList,
      facts: input.facts,
      jobRequirements: input.jobRequirements,
      rejectedSkillList: input.rejectedSkillList,
      resultList: input.resultList,
      serialized: input.serialized,
    };

    const { acceptedList, rejectedCountByRule } = this.checkEdits(response.data, guardContext);
    const tailoredResumeData = this.tailorTool.deepClone(input.resumeData);
    const appliedEditList = acceptedList.filter((edit) => this.applyEdit(tailoredResumeData, edit));

    const skillPlan = this.applySkillPlan(
      tailoredResumeData,
      response.data.skillRenames ?? [],
      input,
    );

    // Only rules that stop added facts are reported to the user; a bad item id or a
    // length problem is not "adding details", so it is only logged.
    const rejectedCount = Object.entries(rejectedCountByRule)
      .filter(([rule]) => FACT_GUARD_RULE_LIST.includes(rule as GuardRule))
      .reduce((sum, [, count]) => sum + (count ?? 0), 0);
    const notAppliedCount = acceptedList.length - appliedEditList.length;
    this.logger.log(
      `Tailor edits: ${appliedEditList.length} applied, rejected by guard ${JSON.stringify(rejectedCountByRule)}, ${notAppliedCount} not applied.`,
    );

    const warnings: string[] = [];
    if (rejectedCount > 0) {
      warnings.push(
        rejectedCount === 1
          ? '1 suggested edit was not used because it added details that are not in your resume (for example a new number, tool or job level). The original text was kept.'
          : `${rejectedCount} suggested edits were not used because they added details that are not in your resume (for example new numbers, tools or job levels). The original text was kept.`,
      );
    }
    if (input.confirmedSkillList.length > 0 && !skillPlan.hasSkillsSection) {
      warnings.push(
        'Your resume has no Skills section, so your confirmed skills could not be added. Add a Skills section in the builder.',
      );
    }

    return {
      appliedEditList,
      changes: this.buildChanges(appliedEditList, skillPlan, input),
      promptVersion: TAILOR_PROMPT_VERSION,
      rejectedCountByRule,
      tailoredResumeData,
      warnings,
    };
  }

  /**
   * Rule-based tailoring (no AI): only skills are changed (confirmed skills added, job
   * skills first). Used when no API key is set or the heuristic fallback is allowed.
   */
  tailorWithHeuristic(
    resumeData: Record<string, any>,
    jobDescription: string,
    confirmedSkillList: string[],
    rejectedSkillList: string[],
  ): DeterministicTailorResult {
    return this.tailorTool.tailorDeterministically(
      resumeData,
      jobDescription,
      confirmedSkillList,
      rejectedSkillList,
    );
  }

  private checkEdits(
    output: TailorOutput,
    context: GuardContext,
  ): { acceptedList: AppliedEdit[]; rejectedCountByRule: Partial<Record<GuardRule, number>> } {
    const validRequirementIdSet = new Set(context.jobRequirements.requirementList.map((r) => r.id));
    const seenItemIdSet = new Set<string>();
    const acceptedList: AppliedEdit[] = [];
    const rejectedCountByRule: Partial<Record<GuardRule, number>> = {};

    for (const edit of output.edits ?? []) {
      const itemId = (edit.itemId ?? '').trim();
      // One edit per item: the first one wins.
      if (seenItemIdSet.has(itemId)) {
        continue;
      }
      seenItemIdSet.add(itemId);

      const verdict = checkTailorEdit(
        {
          itemId,
          newText: edit.newText ?? '',
          reason: edit.reason ?? '',
          requirementIds: edit.requirementIds ?? [],
        },
        context,
      );
      if (!verdict.isAccepted || !verdict.line || !verdict.text) {
        const rule = verdict.rule ?? 'item';
        rejectedCountByRule[rule] = (rejectedCountByRule[rule] ?? 0) + 1;
        continue;
      }
      acceptedList.push({
        after: verdict.text,
        before: verdict.line.text,
        itemId,
        line: verdict.line,
        reason: (edit.reason ?? '').trim(),
        requirementIdList: Array.from(
          new Set((edit.requirementIds ?? []).map((id) => id.trim()).filter((id) => validRequirementIdSet.has(id))),
        ),
      });
    }
    return { acceptedList, rejectedCountByRule };
  }

  /**
   * Writes one edit into the resume copy, using the line's location. For bullets the
   * entry is found by its index AND checked by its id, so an edit can never land on
   * another job. Returns false when the place no longer exists.
   */
  private applyEdit(resumeData: Record<string, any>, edit: AppliedEdit): boolean {
    const { location, kind } = edit.line;
    const section = resumeData.sections?.[location.sectionId];
    if (!section?.data) {
      return false;
    }

    if (kind === 'title') {
      section.data.jobTitle = edit.after;
      return true;
    }
    if (kind === 'summary') {
      section.data.text = edit.after;
      return true;
    }

    const entryList: any[] = Array.isArray(section.data.entries) ? section.data.entries : [];
    const entry = location.entryIndex !== undefined ? entryList[location.entryIndex] : undefined;
    const bulletIndex = location.bulletIndex;
    if (
      !entry ||
      entry.id !== location.entryId ||
      bulletIndex === undefined ||
      !Array.isArray(entry.bullets) ||
      typeof entry.bullets[bulletIndex] !== 'string'
    ) {
      return false;
    }
    entry.bullets[bulletIndex] = edit.after;
    return true;
  }

  /**
   * Skills, done in code:
   * 1. apply allowed renames (strict equivalent, or names of the same requirement);
   * 2. add confirmed skills that are not already covered to the first skills section;
   * 3. order each section: must-have matches first, then nice-to-have, then the rest
   *    (stable; items never move between sections).
   */
  private applySkillPlan(
    resumeData: Record<string, any>,
    renameList: TailorOutput['skillRenames'],
    input: TailorInput,
  ): SkillPlanResult {
    const sections: Record<string, any> = resumeData.sections || {};
    const sectionOrder: string[] = Array.isArray(resumeData.sectionOrder)
      ? resumeData.sectionOrder
      : Object.keys(sections);
    const skillSectionList = sectionOrder
      .map((id) => sections[id])
      .filter((section) => section?.type === 'skills' && section.visible !== false && section.data);

    const result: SkillPlanResult = {
      addedList: [],
      hasSkillsSection: skillSectionList.length > 0,
      isReordered: false,
      renameList: [],
    };
    if (skillSectionList.length === 0) {
      return result;
    }
    skillSectionList.forEach((section) => {
      section.data.items = Array.isArray(section.data.items)
        ? section.data.items.filter((item: unknown) => typeof item === 'string' && item.trim())
        : [];
    });

    // 1. Renames.
    for (const rename of renameList ?? []) {
      const from = (rename.from ?? '').trim();
      const to = (rename.to ?? '').trim();
      if (!isSkillRenameAllowed(from, to, rename.requirementId ?? null, input)) {
        continue;
      }
      for (const section of skillSectionList) {
        const itemList: string[] = section.data.items;
        const index = itemList.findIndex((item) => normalizeForMatch(item) === normalizeForMatch(from));
        const isDuplicate = itemList.some((item) => normalizeForMatch(item) === normalizeForMatch(to));
        if (index >= 0 && !isDuplicate) {
          result.renameList.push({ from: itemList[index], to });
          itemList[index] = to;
          break;
        }
      }
    }

    // 2. Confirmed skills.
    const allItemList = (): string[] => skillSectionList.flatMap((section) => section.data.items as string[]);
    input.confirmedSkillList.forEach((skill) => {
      if (!isSkillCoveredByCandidate(skill, allItemList())) {
        skillSectionList[0].data.items.push(skill);
        result.addedList.push(skill);
      }
    });

    // 3. Order by requirement importance.
    const rankOf = (item: string): number => {
      const requirement = input.jobRequirements.requirementList.find((r) =>
        [r.name, ...r.aliasList].some(
          (name) => areSkillsEquivalent(name, item) || isSkillCoveredByCandidate(name, [item]),
        ),
      );
      if (!requirement) {
        return 2;
      }
      return requirement.importance === 'must_have' ? 0 : 1;
    };
    skillSectionList.forEach((section) => {
      const itemList: string[] = section.data.items;
      const sorted = itemList
        .map((item, index) => ({ index, item, rank: rankOf(item) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map((entry) => entry.item);
      if (sorted.some((item, index) => item !== itemList[index])) {
        result.isReordered = true;
      }
      section.data.items = sorted;
    });

    return result;
  }

  /**
   * Change list built from what really changed, never from AI-written summaries.
   */
  private buildChanges(
    appliedEditList: AppliedEdit[],
    skillPlan: SkillPlanResult,
    input: TailorInput,
  ): TailoredChangesGroupDto {
    const requirementById = new Map<string, JobRequirement>(
      input.jobRequirements.requirementList.map((r) => [r.id, r]),
    );
    const changes: TailoredChangesGroupDto = {
      experience: [],
      keywords: [],
      projects: [],
      skills: [],
      summary: [],
    };

    appliedEditList.forEach((edit) => {
      const helpedNameList = edit.requirementIdList
        .map((id) => requirementById.get(id)?.name)
        .filter((name): name is string => Boolean(name));
      const item: TailorChangeItem = {
        description: `"${shorten(edit.before)}" → "${shorten(edit.after)}"`,
        impact: helpedNameList.length > 0 ? `Helps: ${helpedNameList.join(', ')}` : edit.reason,
        title: this.changeTitle(edit, input.resumeData),
      };
      if (edit.line.kind === 'title' || edit.line.kind === 'summary') {
        changes.summary.push(item);
      } else if (edit.itemId.startsWith('EXP')) {
        changes.experience.push(item);
      } else {
        changes.projects!.push(item);
      }
    });

    if (skillPlan.renameList.length > 0) {
      changes.skills.push({
        description: skillPlan.renameList.map((r) => `"${r.from}" → "${r.to}"`).join(', '),
        impact: 'Uses the same name as the job description.',
        title: 'Skill names matched to the job',
      });
    }
    if (skillPlan.isReordered) {
      changes.skills.push({
        description: 'Skills this job asks for are now listed first.',
        impact: '',
        title: 'Skills reordered',
      });
    }
    if (input.confirmedSkillList.length > 0 && skillPlan.hasSkillsSection) {
      // The frontend relies on the word "confirmed" in this title to know that the
      // user's confirmed skills have already been added.
      changes.skills.unshift({
        description:
          skillPlan.addedList.length > 0
            ? `Added the skills you confirmed: ${skillPlan.addedList.join(', ')}.`
            : 'The skills you confirmed were already in your skills list.',
        impact: 'These job requirements now appear in your skills section.',
        title: 'User-confirmed skills added',
      });
    }

    return changes;
  }

  /** "Professional headline", "Summary", or "Bullet 2 · Acme Corp". */
  private changeTitle(edit: AppliedEdit, resumeData: Record<string, any>): string {
    if (edit.line.kind === 'title') {
      return 'Professional headline updated';
    }
    if (edit.line.kind === 'summary') {
      return 'Summary rewritten';
    }
    const { entryIndex, sectionId, bulletIndex } = edit.line.location;
    const section = resumeData.sections?.[sectionId];
    const entry = entryIndex !== undefined ? section?.data?.entries?.[entryIndex] : undefined;
    const label = [entry?.company, entry?.role, entry?.name, entry?.heading, section?.title]
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .find(Boolean);
    const bulletLabel = `Bullet ${(bulletIndex ?? 0) + 1}`;
    return label ? `${bulletLabel} · ${label}` : bulletLabel;
  }
}

function shorten(text: string): string {
  return text.length > MAX_CHANGE_TEXT_CHARS ? `${text.slice(0, MAX_CHANGE_TEXT_CHARS - 1).trimEnd()}…` : text;
}
