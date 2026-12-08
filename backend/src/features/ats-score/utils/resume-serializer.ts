import { ExperienceEntryInput } from './experience-calculator';

/**
 * Turns resume JSON into numbered lines that the AI can cite by id, plus a map from
 * each id back to its place in the resume JSON (used to apply edits by id later).
 *
 * Line ids:
 *   TITLE            headline (basic.jobTitle)
 *   SUM, SUM2        summary sections
 *   SK1, SK2         one line per skills section
 *   EXP1             job header: role · company · dates      EXP1.B2  job 1, bullet 2
 *   PRJ1             project header: name · tools            PRJ1.B1  project bullet
 *   CUS1             custom entry header                     CUS1.B1  custom bullet
 *   EDU1, CERT1, LANG1
 *
 * Contact details (name, email, phone, address, links) are NOT included: the
 * assessor does not need them, so less personal data is sent to the AI.
 * Hidden sections (visible === false) are skipped, like in the preview.
 */

export type ResumeLineKind =
  | 'bullet'
  | 'certification'
  | 'custom_header'
  | 'education'
  | 'experience_header'
  | 'language'
  | 'project_header'
  | 'skills'
  | 'summary'
  | 'title';

export interface ResumeLineLocation {
  bulletIndex?: number;
  entryId?: string;
  /** Position of the entry in section.data.entries (used with entryId to apply edits safely). */
  entryIndex?: number;
  sectionId: string;
}

export interface ResumeLine {
  id: string;
  /** True for lines the tailor may rewrite (TITLE, SUM, bullets). */
  isEditable: boolean;
  kind: ResumeLineKind;
  location: ResumeLineLocation;
  text: string;
}

/** A skill-like term (skill item, project tool, certificate, language) and its line. */
export interface ResumeTerm {
  kind: 'certification' | 'language' | 'project_tool' | 'skill';
  lineId: string;
  term: string;
}

export interface SerializedResume {
  experienceEntryList: ExperienceEntryInput[];
  hasEmail: boolean;
  hasPhone: boolean;
  lineById: Map<string, ResumeLine>;
  lineList: ResumeLine[];
  termList: ResumeTerm[];
}

export function serializeResume(data: Record<string, any> | null | undefined): SerializedResume {
  const result: SerializedResume = {
    experienceEntryList: [],
    hasEmail: false,
    hasPhone: false,
    lineById: new Map(),
    lineList: [],
    termList: [],
  };
  if (!data || typeof data !== 'object') {
    return result;
  }

  const sections: Record<string, any> = data.sections || {};
  const sectionOrder: string[] = Array.isArray(data.sectionOrder)
    ? data.sectionOrder
    : Object.keys(sections);
  const counter: Record<string, number> = {};
  const nextNumber = (prefix: string): number => {
    counter[prefix] = (counter[prefix] ?? 0) + 1;
    return counter[prefix];
  };

  const addLine = (line: ResumeLine): void => {
    const text = cleanText(line.text);
    if (!text) {
      return;
    }
    const stored = { ...line, text };
    result.lineList.push(stored);
    result.lineById.set(stored.id, stored);
  };

  const addBullets = (
    prefixId: string,
    sectionId: string,
    entryId: string,
    entryIndex: number,
    bulletList: unknown,
  ): void => {
    toStringList(bulletList).forEach((bullet, index) => {
      if (!cleanText(bullet)) {
        return;
      }
      addLine({
        id: `${prefixId}.B${index + 1}`,
        isEditable: true,
        kind: 'bullet',
        location: { bulletIndex: index, entryId, entryIndex, sectionId },
        text: bullet,
      });
    });
  };

  sectionOrder.forEach((sectionId) => {
    const section = sections[sectionId];
    if (!section || section.visible === false) {
      return;
    }
    const sectionData = section.data || {};
    const entryList: any[] = Array.isArray(sectionData.entries) ? sectionData.entries : [];

    switch (section.type) {
      case 'basic': {
        result.hasEmail = result.hasEmail || Boolean(cleanText(sectionData.email));
        result.hasPhone = result.hasPhone || Boolean(cleanText(sectionData.phone));
        if (!result.lineById.has('TITLE')) {
          addLine({
            id: 'TITLE',
            isEditable: true,
            kind: 'title',
            location: { sectionId },
            text: sectionData.jobTitle,
          });
        }
        break;
      }

      case 'summary': {
        const number = nextNumber('SUM');
        addLine({
          id: number === 1 ? 'SUM' : `SUM${number}`,
          isEditable: true,
          kind: 'summary',
          location: { sectionId },
          text: sectionData.text,
        });
        break;
      }

      case 'skills': {
        const itemList = toStringList(sectionData.items).map(cleanText).filter(Boolean);
        if (itemList.length === 0) {
          break;
        }
        const lineId = `SK${nextNumber('SK')}`;
        const label = cleanText(sectionData.categoryLabel) || cleanText(section.title) || 'Skills';
        addLine({
          id: lineId,
          isEditable: false,
          kind: 'skills',
          location: { sectionId },
          text: `${label}: ${itemList.join(', ')}`,
        });
        itemList.forEach((term) => result.termList.push({ kind: 'skill', lineId, term }));
        break;
      }

      case 'experience': {
        entryList.forEach((entry, entryIndex) => {
          const prefixId = `EXP${nextNumber('EXP')}`;
          const dates = formatDates(entry.start, entry.end, entry.current);
          addLine({
            id: prefixId,
            isEditable: false,
            kind: 'experience_header',
            location: { entryId: entry.id, entryIndex, sectionId },
            text: joinParts([entry.role, entry.company, dates]),
          });
          addBullets(prefixId, sectionId, entry.id, entryIndex, entry.bullets);
          result.experienceEntryList.push({
            current: Boolean(entry.current),
            end: entry.end,
            role: entry.role,
            start: entry.start,
          });
        });
        break;
      }

      case 'projects': {
        entryList.forEach((entry, entryIndex) => {
          const prefixId = `PRJ${nextNumber('PRJ')}`;
          const toolList = toStringList(entry.technologies).map(cleanText).filter(Boolean);
          addLine({
            id: prefixId,
            isEditable: false,
            kind: 'project_header',
            location: { entryId: entry.id, sectionId },
            text: joinParts([
              entry.name ? `Project: ${entry.name}` : 'Project',
              toolList.length > 0 ? `Tools: ${toolList.join(', ')}` : '',
            ]),
          });
          toolList.forEach((term) =>
            result.termList.push({ kind: 'project_tool', lineId: prefixId, term }),
          );
          addBullets(prefixId, sectionId, entry.id, entryIndex, entry.bullets);
        });
        break;
      }

      case 'education': {
        entryList.forEach((entry) => {
          const degree = [cleanText(entry.degree), cleanText(entry.field)].filter(Boolean).join(' in ');
          addLine({
            id: `EDU${nextNumber('EDU')}`,
            isEditable: false,
            kind: 'education',
            location: { entryId: entry.id, sectionId },
            text: joinParts([degree, formatDates(entry.start, entry.end, false)]),
          });
        });
        break;
      }

      case 'certifications': {
        entryList.forEach((entry) => {
          const lineId = `CERT${nextNumber('CERT')}`;
          addLine({
            id: lineId,
            isEditable: false,
            kind: 'certification',
            location: { entryId: entry.id, sectionId },
            text: joinParts([entry.name, entry.issuer, entry.date]),
          });
          const name = cleanText(entry.name);
          if (name) {
            result.termList.push({ kind: 'certification', lineId, term: name });
          }
        });
        break;
      }

      case 'languages': {
        const partList = entryList
          .map((entry) => {
            const language = cleanText(entry.language);
            const proficiency = cleanText(entry.proficiency);
            return language ? (proficiency ? `${language} (${proficiency})` : language) : '';
          })
          .filter(Boolean);
        if (partList.length === 0) {
          break;
        }
        const lineId = `LANG${nextNumber('LANG')}`;
        addLine({
          id: lineId,
          isEditable: false,
          kind: 'language',
          location: { sectionId },
          text: `Languages: ${partList.join(', ')}`,
        });
        entryList.forEach((entry) => {
          const language = cleanText(entry.language);
          if (language) {
            result.termList.push({ kind: 'language', lineId, term: language });
          }
        });
        break;
      }

      case 'custom': {
        const sectionTitle = cleanText(section.title);
        entryList.forEach((entry, entryIndex) => {
          const prefixId = `CUS${nextNumber('CUS')}`;
          addLine({
            id: prefixId,
            isEditable: false,
            kind: 'custom_header',
            location: { entryId: entry.id, sectionId },
            text: joinParts([
              sectionTitle && entry.heading ? `${sectionTitle}: ${entry.heading}` : entry.heading || sectionTitle,
              entry.subheading,
              formatDates(entry.start, entry.end, false),
            ]),
          });
          addBullets(prefixId, sectionId, entry.id, entryIndex, entry.bullets);
        });
        break;
      }

      default:
        break;
    }
  });

  return result;
}

/**
 * Prompt text: one "[ID] text" line per resume line.
 */
export function formatResumeLinesForPrompt(serialized: SerializedResume): string {
  return serialized.lineList.map((line) => `[${line.id}] ${line.text}`).join('\n');
}

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function joinParts(partList: unknown[]): string {
  return partList.map(cleanText).filter(Boolean).join(' · ');
}

function formatDates(start: unknown, end: unknown, isCurrent: unknown): string {
  const startText = cleanText(start);
  const endText = isCurrent ? 'Present' : cleanText(end);
  if (startText && endText) {
    return `${startText} – ${endText}`;
  }
  return startText || endText;
}
