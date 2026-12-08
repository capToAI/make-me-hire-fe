import { formatResumeLinesForPrompt, serializeResume } from './resume-serializer';

const resumeData = {
  sectionOrder: ['basic', 'sum', 'skills', 'exp', 'proj', 'hidden', 'edu', 'cert', 'lang', 'custom'],
  sections: {
    basic: {
      type: 'basic',
      data: { name: 'Ravi', jobTitle: 'Sales Executive', email: 'r@x.com', phone: '999', location: 'Kochi' },
    },
    sum: { type: 'summary', data: { text: 'Sales executive with 4 years in FMCG.' } },
    skills: { type: 'skills', data: { categoryLabel: 'Skills', items: ['CRM', 'Negotiation', ''] } },
    exp: {
      type: 'experience',
      data: {
        entries: [
          { id: 'a', company: 'Acme', role: 'Sales Executive', start: 'Jan 2021', end: '', current: true, bullets: ['Grew sales by 20%.', '', 'Opened 15 new outlets.'] },
          { id: 'b', company: 'Beta', role: 'Sales Executive', start: '2019', end: '2020', bullets: ['Handled retail accounts.'] },
        ],
      },
    },
    proj: { type: 'projects', data: { entries: [{ id: 'p', name: 'Dealer App', technologies: ['Salesforce'], bullets: ['Built dealer list.'] }] } },
    hidden: { type: 'summary', visible: false, data: { text: 'Hidden text' } },
    edu: { type: 'education', data: { entries: [{ id: 'd', degree: 'MBA', field: 'Marketing', start: '2017', end: '2019' }] } },
    cert: { type: 'certifications', data: { entries: [{ id: 'c', name: 'Certified Sales Professional', issuer: 'NASP', date: '2022' }] } },
    lang: { type: 'languages', data: { entries: [{ id: 'l', language: 'Malayalam', proficiency: 'Native' }, { id: 'l2', language: 'English', proficiency: '' }] } },
    custom: { type: 'custom', title: 'Awards', data: { entries: [{ id: 'x', heading: 'Top Seller 2022', bullets: ['Ranked first in region.'] }] } },
  },
};

describe('serializeResume', () => {
  const serialized = serializeResume(resumeData);

  it('gives stable ids and keeps the real bullet index when an empty bullet is skipped', () => {
    expect(serialized.lineList.map((line) => line.id)).toEqual([
      'TITLE', 'SUM', 'SK1', 'EXP1', 'EXP1.B1', 'EXP1.B3', 'EXP2', 'EXP2.B1',
      'PRJ1', 'PRJ1.B1', 'EDU1', 'CERT1', 'LANG1', 'CUS1', 'CUS1.B1',
    ]);
    expect(serialized.lineById.get('EXP1.B3')!.location).toEqual({ bulletIndex: 2, entryId: 'a', entryIndex: 0, sectionId: 'exp' });
  });

  it('keeps two jobs with the same role apart', () => {
    expect(serialized.lineById.get('EXP1')!.text).toBe('Sales Executive · Acme · Jan 2021 – Present');
    expect(serialized.lineById.get('EXP2')!.text).toBe('Sales Executive · Beta · 2019 – 2020');
  });

  it('marks only headline, summary and bullets as editable', () => {
    const editableIdList = serialized.lineList.filter((l) => l.isEditable).map((l) => l.id);
    expect(editableIdList).toEqual(['TITLE', 'SUM', 'EXP1.B1', 'EXP1.B3', 'EXP2.B1', 'PRJ1.B1', 'CUS1.B1']);
  });

  it('leaves out contact details and hidden sections', () => {
    const promptText = formatResumeLinesForPrompt(serialized);
    expect(promptText).not.toContain('Ravi');
    expect(promptText).not.toContain('r@x.com');
    expect(promptText).not.toContain('Kochi');
    expect(promptText).not.toContain('Hidden text');
    expect(serialized.hasEmail).toBe(true);
    expect(serialized.hasPhone).toBe(true);
  });

  it('collects skill-like terms with their line ids', () => {
    expect(serialized.termList).toEqual([
      { kind: 'skill', lineId: 'SK1', term: 'CRM' },
      { kind: 'skill', lineId: 'SK1', term: 'Negotiation' },
      { kind: 'project_tool', lineId: 'PRJ1', term: 'Salesforce' },
      { kind: 'certification', lineId: 'CERT1', term: 'Certified Sales Professional' },
      { kind: 'language', lineId: 'LANG1', term: 'Malayalam' },
      { kind: 'language', lineId: 'LANG1', term: 'English' },
    ]);
  });

  it('collects experience entries for the experience calculator', () => {
    expect(serialized.experienceEntryList).toEqual([
      { current: true, end: '', role: 'Sales Executive', start: 'Jan 2021' },
      { current: false, end: '2020', role: 'Sales Executive', start: '2019' },
    ]);
  });

  it('handles empty or invalid data', () => {
    expect(serializeResume(null).lineList).toEqual([]);
    expect(serializeResume({}).lineList).toEqual([]);
  });
});
