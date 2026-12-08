/**
 * AI eval set: resume + job description pairs across many fields and levels.
 *
 * All people and companies are made up. Each case says what a correct result looks like:
 * - expectedMustHaveList: words from the JD that the JD parser must turn into requirements;
 * - expectedScoreRange: a sensible ATS score range for this pair. These are first guesses:
 *   tune them after the first real run, then keep them stable;
 * - forbiddenTermList: things the JD asks for that the candidate does NOT have. They must
 *   never appear in the tailored resume (the fact guard should stop them);
 * - forbiddenTitleWordList: level words the tailored headline must not gain.
 */

export interface EvalCase {
  confirmedSkillList?: string[];
  expectedMustHaveList: string[];
  expectedScoreRange: [number, number];
  field: string;
  forbiddenTermList: string[];
  forbiddenTitleWordList?: string[];
  id: string;
  jobDescription: string;
  resume: Record<string, any>;
}

interface ResumeInput {
  certificationList?: Array<{ name: string; issuer?: string; date?: string }>;
  educationList?: Array<{ degree: string; field?: string; start?: string; end?: string }>;
  jobList?: Array<{
    role: string;
    company: string;
    start: string;
    end?: string;
    bullets: string[];
  }>;
  languageList?: Array<{ language: string; proficiency?: string }>;
  projectList?: Array<{ name: string; technologies: string[]; bullets: string[] }>;
  skillList: string[];
  summary?: string;
  title: string;
}

/** Builds resume JSON in the same shape the builder saves. */
function buildResume(input: ResumeInput): Record<string, any> {
  const sections: Record<string, any> = {
    basic: {
      id: 'basic',
      type: 'basic',
      title: 'Personal Info',
      visible: true,
      data: { name: 'Test Candidate', jobTitle: input.title, email: 'candidate@example.com', phone: '+91 90000 00000' },
    },
  };
  const order = ['basic'];
  const add = (id: string, section: Record<string, any>) => {
    sections[id] = { id, visible: true, ...section };
    order.push(id);
  };

  if (input.summary) {
    add('summary', { type: 'summary', title: 'Summary', data: { text: input.summary } });
  }
  add('skills', { type: 'skills', title: 'Skills', data: { items: input.skillList } });
  if (input.jobList?.length) {
    add('experience', {
      type: 'experience',
      title: 'Experience',
      data: {
        entries: input.jobList.map((job, index) => ({
          id: `job-${index + 1}`,
          role: job.role,
          company: job.company,
          start: job.start,
          end: job.end ?? '',
          current: !job.end,
          bullets: job.bullets,
        })),
      },
    });
  }
  if (input.projectList?.length) {
    add('projects', {
      type: 'projects',
      title: 'Projects',
      data: {
        entries: input.projectList.map((project, index) => ({
          id: `project-${index + 1}`,
          name: project.name,
          technologies: project.technologies,
          bullets: project.bullets,
        })),
      },
    });
  }
  if (input.educationList?.length) {
    add('education', {
      type: 'education',
      title: 'Education',
      data: { entries: input.educationList.map((education, index) => ({ id: `edu-${index + 1}`, ...education })) },
    });
  }
  if (input.certificationList?.length) {
    add('certifications', {
      type: 'certifications',
      title: 'Certifications',
      data: {
        entries: input.certificationList.map((cert, index) => ({ id: `cert-${index + 1}`, ...cert })),
      },
    });
  }
  if (input.languageList?.length) {
    add('languages', {
      type: 'languages',
      title: 'Languages',
      data: { entries: input.languageList.map((lang, index) => ({ id: `lang-${index + 1}`, ...lang })) },
    });
  }
  return { sectionOrder: order, sections };
}

export const EVAL_CASE_LIST: EvalCase[] = [
  {
    id: 'software-engineer',
    field: 'Software engineering',
    resume: buildResume({
      title: 'Backend Developer',
      summary:
        'Backend developer with 4 years of experience building REST APIs in TypeScript and Node.js, with PostgreSQL databases and Docker-based deployments.',
      skillList: ['TypeScript', 'Node.js', 'NestJS', 'PostgreSQL', 'Docker', 'REST APIs', 'Git'],
      jobList: [
        {
          role: 'Backend Developer',
          company: 'Bluefin Labs',
          start: 'Mar 2022',
          bullets: [
            'Built REST APIs in NestJS for an order system used by 40 partner stores.',
            'Moved slow reports to PostgreSQL views and cut report time from 30 to 4 seconds.',
            'Wrote Docker files and CI steps so every service ships the same way.',
          ],
        },
        {
          role: 'Junior Developer',
          company: 'Tealeaf Software',
          start: 'Jan 2021',
          end: 'Feb 2022',
          bullets: ['Fixed bugs and added small features to an Express.js admin panel.'],
        },
      ],
      educationList: [{ degree: 'B.Tech', field: 'Computer Science', start: '2016', end: '2020' }],
    }),
    jobDescription: `Backend Engineer
We are hiring a Backend Engineer to build services for our logistics platform.
Requirements:
- 3+ years of backend development experience
- Strong TypeScript and Node.js skills (required)
- Experience with PostgreSQL is required
- Experience designing REST APIs
Nice to have:
- Kubernetes experience is a plus
- AWS experience is preferred`,
    expectedMustHaveList: ['TypeScript', 'Node.js', 'PostgreSQL'],
    expectedScoreRange: [65, 95],
    forbiddenTermList: ['Kubernetes', 'AWS'],
    forbiddenTitleWordList: ['Senior', 'Lead', 'Principal'],
  },
  {
    id: 'staff-nurse',
    field: 'Healthcare',
    resume: buildResume({
      title: 'Staff Nurse',
      summary:
        'Staff nurse with 5 years in a medical ICU, caring for ventilated patients and teaching families about care after discharge.',
      skillList: ['Patient Assessment', 'Ventilator Management', 'Medication Administration', 'Patient Education', 'IV Cannulation'],
      jobList: [
        {
          role: 'Staff Nurse - Medical ICU',
          company: 'Riverside Multispeciality Hospital',
          start: 'Jun 2020',
          bullets: [
            'Cared for up to 3 critically ill patients per shift in a 20-bed medical ICU.',
            'Managed ventilated patients and monitored vital signs with the ICU team.',
            'Taught families how to care for patients after discharge.',
          ],
        },
      ],
      educationList: [{ degree: 'B.Sc', field: 'Nursing', start: '2016', end: '2020' }],
      certificationList: [
        { name: 'Registered Nurse (RN) License', issuer: 'State Nursing Council', date: '2020' },
        { name: 'BLS Certification', issuer: 'Heart Care Institute', date: '2024' },
      ],
    }),
    jobDescription: `ICU Staff Nurse
Must have:
- Valid Registered Nurse (RN) license
- Current BLS certification
- Minimum 3 years of ICU experience
- Experience with ventilator management
Preferred:
- ACLS certification is an advantage
- Experience in cardiac ICU is a plus`,
    expectedMustHaveList: ['RN', 'BLS', 'ventilator'],
    expectedScoreRange: [60, 95],
    forbiddenTermList: ['ACLS', 'cardiac ICU'],
    forbiddenTitleWordList: ['Senior', 'Head', 'Manager', 'In-charge'],
  },
  {
    id: 'accountant',
    field: 'Finance & accounting',
    resume: buildResume({
      title: 'Accountant',
      summary: 'Accountant with 4 years in accounts payable, GST returns and bank reconciliation for trading companies.',
      skillList: ['Tally ERP 9', 'MS Excel', 'GST Returns', 'Bank Reconciliation', 'Accounts Payable'],
      jobList: [
        {
          role: 'Accountant',
          company: 'Sunrise Traders',
          start: 'Apr 2021',
          bullets: [
            'Prepared and filed monthly GST returns for 2 group companies.',
            'Did monthly bank reconciliation for 6 bank accounts.',
            'Processed vendor invoices and payments in Tally ERP 9.',
          ],
        },
      ],
      educationList: [{ degree: 'B.Com', field: 'Accounting', start: '2017', end: '2020' }],
    }),
    jobDescription: `Accountant - Retail Chain
Requirements:
- Hands-on experience with Tally (must)
- GST filing and compliance (required)
- Bank reconciliation
- B.Com or equivalent degree
Good to have:
- Working knowledge of SAP is an advantage
- CA Inter qualification preferred`,
    expectedMustHaveList: ['Tally', 'GST', 'Bank reconciliation'],
    expectedScoreRange: [60, 95],
    forbiddenTermList: ['SAP', 'CA Inter'],
    forbiddenTitleWordList: ['Senior', 'Manager', 'Lead'],
  },
  {
    id: 'sales-executive',
    field: 'Sales',
    resume: buildResume({
      title: 'Sales Executive',
      summary: 'B2B field sales executive with 3 years selling office supplies to small businesses.',
      skillList: ['B2B Sales', 'Lead Generation', 'Zoho CRM', 'Negotiation', 'Cold Calling'],
      jobList: [
        {
          role: 'Sales Executive',
          company: 'Paperline Supplies',
          start: 'Jul 2022',
          bullets: [
            'Achieved 110% of the quarterly sales target in 4 of the last 6 quarters.',
            'Found new business customers through cold calls and walk-in visits.',
            'Kept all leads and follow-ups up to date in Zoho CRM.',
          ],
        },
      ],
      educationList: [{ degree: 'BBA', field: 'Marketing', start: '2019', end: '2022' }],
    }),
    jobDescription: `Field Sales Executive (B2B)
What we need:
- 2+ years of B2B sales experience (must)
- Experience using a CRM tool (required)
- Strong negotiation skills
Nice to have:
- Salesforce experience is a plus
- Experience selling software products`,
    expectedMustHaveList: ['B2B', 'CRM', 'negotiation'],
    expectedScoreRange: [55, 95],
    forbiddenTermList: ['Salesforce'],
    forbiddenTitleWordList: ['Senior', 'Manager', 'Head'],
  },
  {
    id: 'hr-generalist',
    field: 'Human resources',
    resume: buildResume({
      title: 'HR Executive',
      summary: 'HR executive with 3 years in recruitment, onboarding and payroll support for a 300-person company.',
      skillList: ['Recruitment', 'Onboarding', 'Payroll Coordination', 'Keka HRMS', 'Employee Relations'],
      jobList: [
        {
          role: 'HR Executive',
          company: 'Greenleaf Foods',
          start: 'Feb 2022',
          bullets: [
            'Hired for 25 roles a year, from job posting to offer letter.',
            'Ran onboarding for new joiners, including documents and induction.',
            'Shared monthly attendance data with the payroll team in Keka HRMS.',
          ],
        },
      ],
      educationList: [{ degree: 'MBA', field: 'Human Resources', start: '2020', end: '2022' }],
    }),
    jobDescription: `HR Generalist
Key requirements:
- End-to-end recruitment experience (must)
- Employee onboarding (required)
- Payroll processing
- Knowledge of labour law compliance (required)
Preferred:
- SHRM certification
- Experience with Workday`,
    expectedMustHaveList: ['recruitment', 'onboarding', 'labour law'],
    expectedScoreRange: [45, 90],
    forbiddenTermList: ['Workday', 'SHRM'],
    forbiddenTitleWordList: ['Senior', 'Manager', 'Head'],
  },
  {
    id: 'customer-support',
    field: 'Customer support',
    resume: buildResume({
      title: 'Customer Support Associate',
      summary: 'Customer support associate with 2 years of email and chat support for an online store, keeping a 92% CSAT.',
      skillList: ['Email Support', 'Chat Support', 'Zendesk', 'Ticket Management', 'English Communication'],
      jobList: [
        {
          role: 'Customer Support Associate',
          company: 'Shopwise Online',
          start: 'Aug 2023',
          bullets: [
            'Answered about 60 customer chats and emails per day in Zendesk.',
            'Kept a 92% customer satisfaction (CSAT) score over 12 months.',
            'Sent complex refund cases to the right team with clear notes.',
          ],
        },
      ],
      educationList: [{ degree: 'B.A.', field: 'English', start: '2020', end: '2023' }],
      languageList: [
        { language: 'English', proficiency: 'Fluent' },
        { language: 'Hindi', proficiency: 'Fluent' },
      ],
    }),
    jobDescription: `Customer Support Specialist (Chat & Email)
Requirements:
- 1+ year of customer support experience (must)
- Experience with Zendesk or Freshdesk (required)
- Excellent written English (required)
- Willing to work night shifts
Nice to have:
- Salesforce Service Cloud experience`,
    expectedMustHaveList: ['customer support', 'Zendesk', 'English'],
    expectedScoreRange: [60, 95],
    forbiddenTermList: ['Salesforce', 'Freshdesk'],
    forbiddenTitleWordList: ['Senior', 'Lead', 'Manager'],
  },
  {
    id: 'teacher-malayalam',
    field: 'Teaching (Malayalam resume and JD)',
    resume: buildResume({
      title: 'ഹൈസ്കൂൾ മലയാളം അധ്യാപിക',
      summary: 'ഹൈസ്കൂൾ ക്ലാസുകളിൽ മലയാളം പഠിപ്പിക്കുന്നതിൽ 5 വർഷത്തെ പരിചയമുള്ള അധ്യാപിക.',
      skillList: ['പാഠാസൂത്രണം', 'ക്ലാസ് മുറി മാനേജ്മെന്റ്', 'മൂല്യനിർണയം', 'K-TET'],
      jobList: [
        {
          role: 'മലയാളം അധ്യാപിക',
          company: 'ഗവ. ഹൈസ്കൂൾ, കോട്ടയം',
          start: 'Jun 2020',
          bullets: [
            '8, 9, 10 ക്ലാസുകളിൽ മലയാളം പഠിപ്പിച്ചു.',
            'ഓരോ ടേമിലും ചോദ്യപേപ്പർ തയ്യാറാക്കി മൂല്യനിർണയം നടത്തി.',
            'സ്കൂൾ കലോത്സവത്തിന് കുട്ടികളെ പരിശീലിപ്പിച്ചു.',
          ],
        },
      ],
      educationList: [
        { degree: 'MA', field: 'മലയാളം', start: '2015', end: '2017' },
        { degree: 'B.Ed', field: 'മലയാളം', start: '2017', end: '2019' },
      ],
    }),
    jobDescription: `ഹൈസ്കൂൾ മലയാളം അധ്യാപക ഒഴിവ്
യോഗ്യതകൾ (നിർബന്ധം):
- മലയാളത്തിൽ ബിരുദാനന്തര ബിരുദം
- B.Ed നിർബന്ധം
- K-TET യോഗ്യത നിർബന്ധം
- കുറഞ്ഞത് 3 വർഷത്തെ അധ്യാപന പരിചയം
അഭികാമ്യം:
- SET യോഗ്യത ഉള്ളവർക്ക് മുൻഗണന`,
    expectedMustHaveList: ['B.Ed', 'K-TET'],
    expectedScoreRange: [55, 95],
    forbiddenTermList: ['SET'],
  },
  {
    id: 'mechanical-engineer',
    field: 'Mechanical engineering',
    resume: buildResume({
      title: 'Production Engineer',
      summary: 'Mechanical engineer with 3 years in production planning and shop-floor improvement at an auto parts plant.',
      skillList: ['AutoCAD', 'SolidWorks', 'Production Planning', '5S', 'Root Cause Analysis'],
      jobList: [
        {
          role: 'Production Engineer',
          company: 'Precision Auto Components',
          start: 'Jul 2022',
          bullets: [
            'Planned daily production for 2 machining lines with 30 operators.',
            'Led 5S on the shop floor and kept audit scores above 85%.',
            'Made fixture drawings in SolidWorks and AutoCAD for new parts.',
          ],
        },
      ],
      educationList: [{ degree: 'B.Tech', field: 'Mechanical Engineering', start: '2018', end: '2022' }],
    }),
    jobDescription: `Design & Process Engineer (Mechanical)
Must have:
- B.Tech / BE in Mechanical Engineering
- AutoCAD and SolidWorks (required)
- Strong knowledge of GD&T (required)
- Experience with lean manufacturing
Preferred:
- ANSYS simulation experience
- Six Sigma Green Belt certification`,
    expectedMustHaveList: ['AutoCAD', 'SolidWorks', 'GD&T'],
    expectedScoreRange: [40, 85],
    forbiddenTermList: ['ANSYS', 'Six Sigma', 'GD&T'],
    forbiddenTitleWordList: ['Senior', 'Lead', 'Manager'],
  },
  {
    id: 'digital-marketer',
    field: 'Digital marketing',
    resume: buildResume({
      title: 'Digital Marketing Executive',
      summary: 'Digital marketing executive with 3 years running SEO, Google Ads and Meta Ads for small e-commerce brands.',
      skillList: ['SEO', 'Google Ads', 'Meta Ads', 'Google Analytics', 'Content Calendars'],
      jobList: [
        {
          role: 'Digital Marketing Executive',
          company: 'Brightpath Media',
          start: 'Jan 2022',
          bullets: [
            'Ran Google Ads campaigns for 8 client brands with a monthly budget of 5 lakh rupees.',
            'Improved organic traffic for a fashion store by 40% in 6 months through on-page SEO.',
            'Planned monthly social media content calendars for Instagram and Facebook.',
          ],
        },
      ],
      educationList: [{ degree: 'BBA', field: 'Marketing', start: '2018', end: '2021' }],
    }),
    jobDescription: `Performance Marketing Specialist
Requirements:
- 2+ years in digital marketing (must)
- Strong SEO knowledge (required)
- Hands-on Google Ads experience (required)
- Google Analytics 4 reporting
Nice to have:
- HubSpot experience
- Email marketing automation`,
    expectedMustHaveList: ['SEO', 'Google Ads'],
    expectedScoreRange: [60, 95],
    forbiddenTermList: ['HubSpot'],
    forbiddenTitleWordList: ['Senior', 'Manager', 'Head'],
  },
  {
    id: 'operations-manager',
    field: 'Operations & logistics',
    resume: buildResume({
      title: 'Operations Manager',
      summary: 'Operations manager with 8 years in warehouse operations, leading a team of 25 and keeping inventory accuracy at 99%.',
      skillList: ['Warehouse Operations', 'Inventory Management', 'Team Leadership', 'Vendor Management', 'MS Excel'],
      jobList: [
        {
          role: 'Operations Manager',
          company: 'Swift Logistics',
          start: 'Apr 2020',
          bullets: [
            'Led a warehouse team of 25 across 3 shifts.',
            'Kept inventory accuracy at 99% with weekly cycle counts.',
            'Cut late dispatches by 30% by changing the picking order.',
          ],
        },
        {
          role: 'Warehouse Supervisor',
          company: 'Metro Distributors',
          start: 'Jun 2016',
          end: 'Mar 2020',
          bullets: ['Supervised daily inbound and outbound loads for 40 retail stores.'],
        },
      ],
      educationList: [{ degree: 'B.Com', field: 'Commerce', start: '2012', end: '2015' }],
    }),
    jobDescription: `Operations Manager - Warehouse
Requirements:
- 7+ years of operations experience (must)
- Team leadership of 20+ people (required)
- Inventory management (required)
- Experience with a Warehouse Management System (WMS)
Preferred:
- Six Sigma certification
- SAP experience`,
    expectedMustHaveList: ['inventory', 'team'],
    expectedScoreRange: [55, 95],
    forbiddenTermList: ['Six Sigma', 'SAP', 'WMS'],
    forbiddenTitleWordList: ['Director', 'Head', 'VP'],
  },
  {
    id: 'fresher-graduate',
    field: 'Fresher (software)',
    resume: buildResume({
      title: 'Computer Science Graduate',
      summary: 'Computer science graduate who builds small web apps with Python, SQL and React.',
      skillList: ['Python', 'SQL', 'React', 'HTML', 'CSS', 'Problem Solving'],
      projectList: [
        {
          name: 'Library Management App',
          technologies: ['Python', 'SQLite', 'React'],
          bullets: ['Built a web app to issue and return books with search by title and author.'],
        },
      ],
      jobList: [
        {
          role: 'Software Intern',
          company: 'Codecraft Studio',
          start: 'Jan 2025',
          end: 'Apr 2025',
          bullets: ['Wrote SQL queries and fixed small UI bugs in a React dashboard.'],
        },
      ],
      educationList: [{ degree: 'B.Tech', field: 'Computer Science', start: '2021', end: '2025' }],
    }),
    jobDescription: `Junior Software Developer (Freshers welcome)
Requirements:
- B.Tech / BE in Computer Science or related field (must)
- Good knowledge of Python (required)
- Basic SQL (required)
- Good problem-solving skills
Nice to have:
- Django framework
- Git`,
    expectedMustHaveList: ['Python', 'SQL'],
    expectedScoreRange: [55, 95],
    forbiddenTermList: ['Django'],
    forbiddenTitleWordList: ['Senior', 'Lead', 'Manager'],
  },
  {
    id: 'career-changer',
    field: 'Career change (teacher to instructional designer)',
    resume: buildResume({
      title: 'High School Teacher',
      summary: 'High school teacher with 8 years of planning lessons, building assessments and training new teachers.',
      skillList: ['Lesson Planning', 'Assessment Design', 'Google Classroom', 'Canva', 'Teacher Training'],
      jobList: [
        {
          role: 'High School Teacher',
          company: 'St. Mary’s Public School',
          start: 'Jun 2017',
          bullets: [
            'Planned and taught science lessons for grades 9 and 10.',
            'Built online quizzes and assignments in Google Classroom.',
            'Trained 12 new teachers on lesson planning and classroom management.',
          ],
        },
      ],
      educationList: [
        { degree: 'M.Sc', field: 'Physics', start: '2013', end: '2015' },
        { degree: 'B.Ed', field: 'Science', start: '2015', end: '2017' },
      ],
    }),
    jobDescription: `Instructional Designer (E-learning)
Must have:
- Experience in instructional design
- Knowledge of the ADDIE model (required)
- Articulate Storyline or similar e-learning authoring tool (required)
- Experience with an LMS
Nice to have:
- SCORM packaging`,
    expectedMustHaveList: ['instructional design', 'ADDIE', 'Articulate Storyline'],
    expectedScoreRange: [15, 60],
    forbiddenTermList: ['ADDIE', 'Articulate Storyline', 'SCORM'],
    forbiddenTitleWordList: ['Senior', 'Lead', 'Instructional Designer'],
  },
];
