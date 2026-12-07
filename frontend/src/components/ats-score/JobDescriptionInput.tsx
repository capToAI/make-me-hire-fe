"use client";

import { Clipboard, FileCode2, Trash2 } from "lucide-react";
import {
  mhSmallButtonClass,
  mhTextareaClass,
} from "@/components/ui/themeClasses";

interface JobDescriptionInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

const SAMPLE_JOB_DESCRIPTION = `Role: Senior Full Stack Engineer (React & Node.js / NestJS)

Responsibilities:
- Architect and develop performant, scalable web applications using TypeScript, Next.js, and React.
- Design resilient REST APIs and backend microservices with NestJS, Node.js, and PostgreSQL.
- Build reliable database schemas, indexes, and write optimized SQL queries using TypeORM.
- Implement CI/CD deployment pipelines, automated tests with Jest, and containerize services with Docker.
- Collaborate with cross-functional product teams using Agile methodologies and deliver clean, well-tested code.

Requirements & Qualifications:
- 4+ years of professional full-stack software development experience.
- Strong proficiency in TypeScript, React, Next.js, HTML5, and Tailwind CSS.
- Solid backend experience with Node.js, NestJS, Express, and PostgreSQL/MongoDB.
- Working knowledge of cloud infrastructure (AWS, Docker, Kubernetes) and CI/CD workflows.
- Experience writing comprehensive unit and integration tests (Jest, Cypress).
- Excellent communication skills, system design fundamentals, and team leadership.`;

const MIN_LENGTH = 20;

export function JobDescriptionInput({
  value,
  onChange,
  disabled = false,
}: JobDescriptionInputProps) {
  const chars = value.length;

  const onClickPaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChange(text);
      }
    } catch {
      // Clipboard permissions may not be granted
    }
  };

  const onClickLoadSample = () => {
    onChange(SAMPLE_JOB_DESCRIPTION);
  };

  const onClickClear = () => {
    onChange("");
  };

  const isTooShort = value.trim().length < MIN_LENGTH;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor="job-description-textarea"
          className="text-[15px] font-bold text-mh-ink"
        >
          Job Description
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClickLoadSample}
            disabled={disabled}
            className={mhSmallButtonClass}
            title="Load a sample job description"
          >
            <FileCode2 className="h-3.5 w-3.5 text-mh-accent" aria-hidden="true" />
            <span>Sample</span>
          </button>

          <button
            type="button"
            onClick={onClickPaste}
            disabled={disabled}
            className={mhSmallButtonClass}
            title="Paste from clipboard"
          >
            <Clipboard className="h-3.5 w-3.5 text-mh-accent" aria-hidden="true" />
            <span>Paste</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={onClickClear}
              disabled={disabled}
              aria-label="Clear job description"
              className={`${mhSmallButtonClass} hover:border-mh-danger hover:bg-mh-danger-tint hover:text-mh-danger-ink`}
              title="Clear text"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      <textarea
        id="job-description-textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        maxLength={20000}
        aria-describedby="job-description-hint"
        placeholder="Paste the full job description from LinkedIn, Indeed, or any job portal..."
        rows={12}
        className={mhTextareaClass}
      />

      <div
        id="job-description-hint"
        className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-sm"
      >
        <span className={isTooShort && value ? "font-semibold text-mh-accent-ink" : "text-mh-muted"}>
          {isTooShort && value
            ? `Add at least ${MIN_LENGTH} characters to check your score.`
            : "Paste the complete posting. Exact keywords matter for ATS matching."}
        </span>
        <span className="font-mono text-mh-muted">
          {chars.toLocaleString()} / 20,000
        </span>
      </div>
    </div>
  );
}
