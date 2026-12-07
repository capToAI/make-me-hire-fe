"use client";

import type { ChangeEvent } from "react";

import {
  Award,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Globe,
  GraduationCap,
  Lightbulb,
  Trash2,
  User,
  Wrench,
  FolderGit2,
} from "lucide-react";

import { BasicFields } from "@/components/fields/BasicFields";
import { CertificationsFields } from "@/components/fields/CertificationsFields";
import { CustomFields } from "@/components/fields/CustomFields";
import { EducationFields } from "@/components/fields/EducationFields";
import { ExperienceFields } from "@/components/fields/ExperienceFields";
import { ProjectsFields } from "@/components/fields/ProjectsFields";
import { LanguagesFields } from "@/components/fields/LanguagesFields";
import { SkillsFields } from "@/components/fields/SkillsFields";
import { SummaryFields } from "@/components/fields/SummaryFields";
import type { ResumeAction } from "@/lib/resumeReducer";
import type {
  BasicData,
  CertificationsData,
  CustomData,
  EducationData,
  ExperienceData,
  ProjectsData,
  LanguagesData,
  Section,
  SectionType,
  SkillsData,
  SummaryData,
} from "@/lib/types";

interface SectionCardProps {
  section: Section;
  dispatch: (action: ResumeAction) => void;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  stepNumber?: number;
  totalSteps?: number;
}

const SECTION_HINTS: Record<SectionType, string> = {
  basic: "How recruiters reach you. Keep it short and current.",
  summary: "Two to four lines on who you are and what you do best.",
  experience:
    "List roles from newest to oldest. Start bullets with a strong verb.",
  education: "Degrees and schools. Add dates if they help.",
  skills: "Add skills that match the jobs you apply for.",
  languages: "Languages you can work in.",
  projects: "Pick projects that show the skills the job asks for.",
  certifications: "Courses and certificates you have earned.",
  custom: "Add anything else, like awards or volunteering.",
};

const SECTION_TIPS: Record<SectionType, string> = {
  basic:
    "Use a professional email and only your city. Skip your full home address.",
  summary:
    "Mention your years of experience and 2 or 3 key skills from the job post.",
  experience:
    'Start each bullet with a verb and add a number when you can, like "cut load time by 40%".',
  education: "Put the degree name first. Many ATS tools look for it.",
  skills:
    "Use the same skill names as the job post so ATS tools can match them.",
  languages: "List only languages you can use at work.",
  projects: "Keep 3 to 5 projects. Show the tech stack and what you built.",
  certifications: "Add the issuer and year so the line is easy to check.",
  custom: "Keep it short. Awards and volunteering work best.",
};

const iconButtonBase =
  "inline-flex size-11 items-center justify-center rounded-full border border-mh-line bg-white text-mh-muted transition-colors duration-200 hover:bg-mh-soft hover:text-mh-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white cursor-pointer";

export function SectionCard({
  section,
  dispatch,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  stepNumber,
  totalSteps,
}: SectionCardProps) {
  // Helpers
  const getSectionIcon = (type: string) => {
    const cls = "h-5 w-5 shrink-0";
    switch (type) {
      case "basic":
        return <User className={cls} aria-hidden="true" />;
      case "summary":
        return <FileText className={cls} aria-hidden="true" />;
      case "experience":
        return <Briefcase className={cls} aria-hidden="true" />;
      case "projects":
        return <FolderGit2 className={cls} aria-hidden="true" />;
      case "education":
        return <GraduationCap className={cls} aria-hidden="true" />;
      case "skills":
        return <Wrench className={cls} aria-hidden="true" />;
      case "certifications":
        return <Award className={cls} aria-hidden="true" />;
      case "languages":
        return <Globe className={cls} aria-hidden="true" />;
      default:
        return <FolderPlus className={cls} aria-hidden="true" />;
    }
  };

  // Event Handlers
  const onChangeTitle = (e: ChangeEvent<HTMLInputElement>) => {
    dispatch({
      type: "UPDATE_SECTION_TITLE",
      sectionId: section.id,
      title: e.target.value,
    });
  };

  const onClickToggleVisibility = () => {
    dispatch({
      type: "TOGGLE_SECTION_VISIBILITY",
      sectionId: section.id,
    });
  };

  const onClickRemoveSection = () => {
    dispatch({ type: "REMOVE_SECTION", sectionId: section.id });
  };

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div>
        {stepNumber !== undefined && totalSteps !== undefined && (
          <p className="mb-2 inline-flex items-center gap-2 text-sm font-bold text-mh-accent">
            <span
              className="h-2 w-2 rounded-full bg-mh-accent"
              aria-hidden="true"
            />
            Step {stepNumber} of {totalSteps}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 basis-40 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent">
              {getSectionIcon(section.type)}
            </div>

            {section.type === "custom" ? (
              <input
                className="min-h-11 min-w-0 flex-1 truncate rounded-full border border-mh-field bg-white px-4 font-display text-xl font-semibold text-mh-ink placeholder:text-mh-muted transition-[border-color,box-shadow] duration-200 focus:border-mh-accent focus:outline-none focus:ring-3 focus:ring-mh-accent-tint"
                value={section.title}
                onChange={onChangeTitle}
                placeholder="Custom Section Title"
                aria-label="Custom section title"
              />
            ) : (
              <h2 className="truncate font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-mh-ink">
                {section.title}
              </h2>
            )}
          </div>

          {/* Header Action Controls */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={isFirst}
              className={iconButtonBase}
              aria-label="Move section up"
              title="Move section earlier"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={isLast}
              className={iconButtonBase}
              aria-label="Move section down"
              title="Move section later"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onClickToggleVisibility}
              aria-pressed={!section.visible}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition-colors duration-200 cursor-pointer ${
                section.visible
                  ? "border-mh-line bg-white text-mh-ink hover:bg-mh-soft"
                  : "border-mh-warn-line bg-mh-warn-tint text-mh-warn-ink hover:brightness-95"
              }`}
              title={
                section.visible
                  ? "Hide section in preview"
                  : "Show section in preview"
              }
            >
              {section.visible ? (
                <>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Visible</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                  <span>Hidden</span>
                </>
              )}
            </button>

            {section.type === "custom" && (
              <button
                type="button"
                onClick={onClickRemoveSection}
                className="inline-flex size-11 items-center justify-center rounded-full text-mh-muted transition-colors duration-200 hover:bg-mh-danger-tint hover:text-mh-danger cursor-pointer"
                aria-label="Delete custom section"
                title="Delete custom section"
              >
                <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <p className="mt-3 text-[15px] leading-relaxed text-mh-muted">
          {SECTION_HINTS[section.type]}
        </p>
      </div>

      {/* Card Content Body */}
      <div>
        {section.type === "basic" && (
          <BasicFields
            sectionId={section.id}
            data={section.data as BasicData}
            dispatch={dispatch}
          />
        )}
        {section.type === "summary" && (
          <SummaryFields
            sectionId={section.id}
            data={section.data as SummaryData}
            dispatch={dispatch}
          />
        )}
        {section.type === "skills" && (
          <SkillsFields
            sectionId={section.id}
            data={section.data as SkillsData}
            dispatch={dispatch}
          />
        )}
        {section.type === "experience" && (
          <ExperienceFields
            sectionId={section.id}
            data={section.data as ExperienceData}
            dispatch={dispatch}
          />
        )}
        {section.type === "projects" && (
          <ProjectsFields
            sectionId={section.id}
            data={section.data as ProjectsData}
            dispatch={dispatch}
          />
        )}
        {section.type === "education" && (
          <EducationFields
            sectionId={section.id}
            data={section.data as EducationData}
            dispatch={dispatch}
          />
        )}
        {section.type === "certifications" && (
          <CertificationsFields
            sectionId={section.id}
            data={section.data as CertificationsData}
            dispatch={dispatch}
          />
        )}
        {section.type === "languages" && (
          <LanguagesFields
            sectionId={section.id}
            data={section.data as LanguagesData}
            dispatch={dispatch}
          />
        )}
        {section.type === "custom" && (
          <CustomFields
            sectionId={section.id}
            data={section.data as CustomData}
            dispatch={dispatch}
          />
        )}
      </div>

      {/* Tip */}
      <div className="flex items-start gap-3 rounded-[18px] border border-mh-line-soft bg-mh-accent-tint/40 px-4 py-3.5">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-mh-accent-tint text-mh-accent"
          aria-hidden="true"
        >
          <Lightbulb className="h-4 w-4" />
        </span>
        <p className="text-sm leading-relaxed text-mh-ink">
          <b className="font-display font-semibold">Tip.</b>{" "}
          {SECTION_TIPS[section.type]}
        </p>
      </div>
    </div>
  );
}
