import { Injectable } from '@nestjs/common';
import { AtsAnalyzerTool } from './ats-analyzer.tool';
import {
  SuggestedSkillItem,
  TailorChangeItem,
  TailoredChangesGroupDto,
} from '../../models/resume-tailor.dto';
import {
  areSkillsEquivalent,
  isSkillCoveredByCandidate,
} from '../../utils/skill-aliases';

export interface DeterministicTailorResult {
  tailoredResumeData: Record<string, any>;
  changes: TailoredChangesGroupDto;
  suggestedSkills: SuggestedSkillItem[];
}

@Injectable()
export class ResumeTailorTool {
  constructor(private readonly analyzerTool: AtsAnalyzerTool) {}

  /**
   * Deep clone helper to ensure the original resume data is completely immutable.
   */
  deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Applies user-confirmed skills, harmonizes equivalent synonyms to job phrasing,
   * and reorders skills to prioritize job description skills.
   */
  applySkillsEnhancement(
    skillsSection: any,
    jobSkills: string[],
    confirmedSkills: string[] = [],
  ): {
    items: string[];
    added: string[];
    reordered: boolean;
    harmonized: Array<{ from: string; to: string }>;
  } {
    const rawItems: string[] = Array.isArray(skillsSection?.data?.items)
      ? [...skillsSection.data.items]
      : [];

    const jobSkillsLower = new Set(jobSkills.map((s) => s.toLowerCase()));

    // 1. Harmonize existing skills to job's preferred phrasing if equivalent (e.g. React -> React.js)
    const harmonized: Array<{ from: string; to: string }> = [];
    const harmonizedItems = rawItems.map((skill) => {
      if (jobSkillsLower.has(skill.toLowerCase())) return skill;
      const aliasInJob = jobSkills.find((js) => areSkillsEquivalent(skill, js));
      if (aliasInJob) {
        harmonized.push({ from: skill, to: aliasInJob });
        return aliasInJob;
      }
      return skill;
    });

    const existingLower = new Set(harmonizedItems.map((s) => s.toLowerCase()));
    const added: string[] = [];

    // 2. Add confirmed skills that are not already present
    confirmedSkills.forEach((skill) => {
      if (skill && !existingLower.has(skill.toLowerCase())) {
        harmonizedItems.push(skill);
        existingLower.add(skill.toLowerCase());
        added.push(skill);
      }
    });

    // 3. Separate into matched and other
    const highPriority: string[] = [];
    const regularPriority: string[] = [];

    harmonizedItems.forEach((skill) => {
      if (
        jobSkillsLower.has(skill.toLowerCase()) ||
        jobSkills.some((js) => areSkillsEquivalent(skill, js))
      ) {
        highPriority.push(skill);
      } else {
        regularPriority.push(skill);
      }
    });

    const sortedItems = [...highPriority, ...regularPriority];
    return {
      items: sortedItems,
      added,
      reordered: highPriority.length > 0,
      harmonized,
    };
  }

  /**
   * Identifies suggested missing skills from the job description that do not exist
   * in the candidate's resume or confirmed list, strictly excluding synonyms of existing skills.
   */
  identifySuggestedSkills(
    resumeText: string,
    jobDescription: string,
    confirmedSkills: string[] = [],
    rejectedSkills: string[] = [],
  ): SuggestedSkillItem[] {
    const jobSkills = this.analyzerTool.extractSkillsFromJobDescription(jobDescription);
    const resumeSkills = this.analyzerTool.extractSkillsFromResume(resumeText);
    const allKnownSkills = [...resumeSkills, ...confirmedSkills];
    const rejectedLower = new Set(rejectedSkills.map((s) => s.toLowerCase()));

    // Filter out any job skill already covered by candidate skills or their synonyms
    const missing = jobSkills.filter(
      (skill) => !isSkillCoveredByCandidate(skill, allKnownSkills),
    );

    const jdLower = jobDescription.toLowerCase();

    return missing.map((skill) => {
      const lower = skill.toLowerCase();
      // Determine relevance based on frequency or prominence in JD
      const occurrences = (jdLower.match(new RegExp(lower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      let relevance: 'high' | 'medium' | 'low' = 'medium';
      if (occurrences >= 3 || jdLower.includes(`required: ${lower}`) || jdLower.includes(`must have ${lower}`)) {
        relevance = 'high';
      } else if (occurrences === 1) {
        relevance = 'low';
      }

      let status: 'pending' | 'confirmed' | 'rejected' = 'pending';
      if (rejectedLower.has(lower)) {
        status = 'rejected';
      }

      const scoreImpact = this.analyzerTool.calculateSkillMarginalImpact(
        skill,
        jobSkills.length,
        jobDescription,
      );

      return {
        name: skill,
        reason: `Explicitly mentioned in the job description (${occurrences} time${occurrences > 1 ? 's' : ''}) as a desired capability.`,
        relevance,
        scoreImpact,
        status,
      };
    });
  }

  /**
   * Rule-based tailoring used when the AI is not available. It changes ONLY the skills
   * list (job skills first, equivalent names matched to the job, confirmed skills added).
   * It never rewrites the summary or bullets: text rules without an AI produced
   * awkward, untrue-sounding text. The change list holds only real changes.
   */
  tailorDeterministically(
    originalResumeData: Record<string, any>,
    jobDescription: string,
    confirmedSkills: string[] = [],
    rejectedSkills: string[] = [],
  ): DeterministicTailorResult {
    const tailored = this.deepClone(originalResumeData);
    const sections = tailored.sections || {};
    const sectionOrder: string[] = Array.isArray(tailored.sectionOrder)
      ? tailored.sectionOrder
      : Object.keys(sections);

    const skillChanges: TailorChangeItem[] = [];
    const jobSkills = this.analyzerTool.extractSkillsFromJobDescription(jobDescription);

    const addedList: string[] = [];
    let isFirstSkillsSection = true;
    for (const secId of sectionOrder) {
      const section = sections[secId];
      if (section?.type !== 'skills' || !section.data) {
        continue;
      }
      // Confirmed skills go into the first skills section only.
      const { items, added, reordered, harmonized } = this.applySkillsEnhancement(
        section,
        jobSkills,
        isFirstSkillsSection ? confirmedSkills : [],
      );
      isFirstSkillsSection = false;
      section.data.items = items;
      addedList.push(...added);

      if (harmonized.length > 0) {
        skillChanges.push({
          title: 'Skill names matched to the job',
          description: harmonized.map((h) => `"${h.from}" → "${h.to}"`).join(', '),
          impact: 'Uses the same name as the job description.',
        });
      }
      if (reordered) {
        skillChanges.push({
          title: 'Skills reordered',
          description: 'Skills this job asks for are now listed first.',
          impact: '',
        });
      }
    }

    if (confirmedSkills.length > 0 && !isFirstSkillsSection) {
      // The frontend relies on the word "confirmed" in this title.
      skillChanges.unshift({
        title: 'User-confirmed skills added',
        description:
          addedList.length > 0
            ? `Added the skills you confirmed: ${addedList.join(', ')}.`
            : 'The skills you confirmed were already in your skills list.',
        impact: 'These job requirements now appear in your skills section.',
      });
    }

    // Identify suggested skills
    const originalText = JSON.stringify(originalResumeData);
    const suggestedSkills = this.identifySuggestedSkills(
      originalText,
      jobDescription,
      confirmedSkills,
      rejectedSkills,
    );

    return {
      tailoredResumeData: tailored,
      changes: {
        summary: [],
        experience: [],
        projects: [],
        keywords: [],
        skills: skillChanges,
      },
      suggestedSkills,
    };
  }
}
