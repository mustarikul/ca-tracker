import {ICABGrade, PaperDef} from '../types/icab';

export const ANDROID_VERIFICATION_ARTICLE_URL =
  'https://www.heise.de/en/news/Starting-January-2027-Google-expands-Android-developer-verification-worldwide-11534186.html';

export const APP_ICON_ASSET = '/assets/ca-monogram-transparent.png';

export interface GradeMeta {
  code: ICABGrade;
  label: string;
  meaning: string;
  countsAsPassed: boolean;
  countsAsAttempt: boolean;
  goesToHallOfShame: boolean;
  tone: 'success' | 'warning' | 'danger' | 'neutral';
}

export const GRADE_DEFS: Record<ICABGrade, GradeMeta> = {
  A: {
    code: 'A',
    label: 'A',
    meaning: 'Passed with distinction',
    countsAsPassed: true,
    countsAsAttempt: true,
    goesToHallOfShame: false,
    tone: 'success',
  },
  B: {
    code: 'B',
    label: 'B',
    meaning: 'Passed',
    countsAsPassed: true,
    countsAsAttempt: true,
    goesToHallOfShame: false,
    tone: 'success',
  },
  C: {
    code: 'C',
    label: 'C',
    meaning: 'Not quite up to pass standard',
    countsAsPassed: false,
    countsAsAttempt: true,
    goesToHallOfShame: true,
    tone: 'danger',
  },
  D: {
    code: 'D',
    label: 'D',
    meaning: 'Considerably below pass standard',
    countsAsPassed: false,
    countsAsAttempt: true,
    goesToHallOfShame: true,
    tone: 'danger',
  },
  E: {
    code: 'E',
    label: 'E',
    meaning: 'Very poor',
    countsAsPassed: false,
    countsAsAttempt: true,
    goesToHallOfShame: true,
    tone: 'danger',
  },
  F: {
    code: 'F',
    label: 'F',
    meaning: 'Not appeared',
    countsAsPassed: false,
    countsAsAttempt: false,
    goesToHallOfShame: false,
    tone: 'neutral',
  },
  ex: {
    code: 'ex',
    label: 'ex',
    meaning: 'Exempted',
    countsAsPassed: true,
    countsAsAttempt: false,
    goesToHallOfShame: false,
    tone: 'success',
  },
  ep: {
    code: 'ep',
    label: 'ep',
    meaning: 'Earlier passed',
    countsAsPassed: true,
    countsAsAttempt: false,
    goesToHallOfShame: false,
    tone: 'success',
  },
  cn: {
    code: 'cn',
    label: 'cn',
    meaning: 'Conversion course pending',
    countsAsPassed: false, // becomes true only when user confirms conversionCompleted
    countsAsAttempt: false,
    goesToHallOfShame: false,
    tone: 'warning',
  },
};

export const GRADE_ORDER: ICABGrade[] = ['A', 'B', 'C', 'D', 'E', 'F', 'ex', 'ep', 'cn'];

/** Formats an ICAB result as "Full meaning (code)", e.g. "Passed with distinction (A)" */
export function formatGradeFull(code: ICABGrade): string {
  const meta = GRADE_DEFS[code];
  return `${meta.meaning} (${meta.code})`;
}

export const INITIAL_PAST_PAPER_SESSIONS: string[] = [
  'November 2026',
  'May 2026',
  'November–December 2025',
  'July–August 2025',
  'March–April 2025',
  'November–December 2024',
  'July–August 2024',
  'March–April 2024',
  'November–December 2023',
  'July 2023',
  'March–April 2023',
  'November–December 2022',
  'July–August 2022',
  'March–April 2022',
];

/**
 * Exact 17 ICAB papers with chapter titles & weightages parsed directly from
 * /public/assets/aistudio/icab_professional_advanced_tracker_08c0bb0c.csv
 */
export const ICAB_PAPERS: PaperDef[] = [
  // Certificate Level (7 papers — study features show "Coming Soon", grades & passes count)
  {
    id: 'cert-assurance',
    code: 'CL1',
    name: 'Assurance',
    shortName: 'Assurance',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-accounting',
    code: 'CL2',
    name: 'Accounting',
    shortName: 'Accounting',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-btf',
    code: 'CL3',
    name: 'Business, Technology and Finance',
    shortName: 'BTF',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-mi',
    code: 'CL4',
    name: 'Management Information',
    shortName: 'MI',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-ptax',
    code: 'CL5',
    name: 'Principles of Taxation',
    shortName: 'Prin. of Tax',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-blaw',
    code: 'CL6',
    name: 'Business Laws',
    shortName: 'Bus. Laws',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },
  {
    id: 'cert-it',
    code: 'CL7',
    name: 'Information Technology',
    shortName: 'IT',
    level: 'Certificate',
    studyComingSoon: true,
    chapters: [],
  },

  // Professional Level (7 papers)
  {
    id: 'prof-aa',
    code: 'PL1',
    name: 'Audit and Assurance',
    shortName: 'AA',
    level: 'Professional',
    chapters: [
      {no: 1, title: 'Reintroduction to audit and assurance', weightPct: 4},
      {no: 2, title: 'Responsibilities', weightPct: 4},
      {no: 3, title: 'Professional standards', weightPct: 4},
      {no: 4, title: 'Professional ethics', weightPct: 4},
      {no: 5, title: 'Quality management', weightPct: 4},
      {no: 6, title: 'Accepting engagements', weightPct: 3},
      {no: 7, title: 'Planning', weightPct: 10},
      {no: 8, title: 'Understanding the entity and its environment', weightPct: 9},
      {no: 9, title: 'Risk assessment', weightPct: 9},
      {no: 10, title: 'Audit approach', weightPct: 9},
      {no: 11, title: 'Performing an audit engagement', weightPct: 9},
      {no: 12, title: 'Audit completion', weightPct: 11},
      {no: 13, title: 'Reporting', weightPct: 11},
      {no: 14, title: 'Other assurance engagements', weightPct: 9},
    ],
  },
  {
    id: 'prof-far',
    code: 'PL2',
    name: 'Financial Accounting and Reporting',
    shortName: 'FAR',
    level: 'Professional',
    chapters: [
      {no: 1, title: 'Reporting framework', weightPct: 4},
      {no: 2, title: 'Ethics and sustainability', weightPct: 3},
      {no: 3, title: 'Format of financial statements', weightPct: 5},
      {no: 4, title: 'Reporting financial performance', weightPct: 5},
      {no: 5, title: 'Property, plant and equipment', weightPct: 5},
      {no: 6, title: 'Intangible assets', weightPct: 5},
      {no: 7, title: 'Revenue and inventories', weightPct: 5},
      {no: 8, title: 'Leases', weightPct: 5},
      {no: 9, title: 'Financial instruments', weightPct: 5},
      {no: 10, title: 'Other standards', weightPct: 4},
      {no: 11, title: 'Analysis and interpretation of financial and non-financial information', weightPct: 4},
      {no: 12, title: 'Group accounts: basic principles', weightPct: 5},
      {no: 13, title: 'Consolidated statement of financial position', weightPct: 5},
      {no: 14, title: 'Consolidated statements of financial performance', weightPct: 4},
      {no: 15, title: 'Associates and joint ventures', weightPct: 4},
      {no: 16, title: 'Group accounts: disposals', weightPct: 4},
      {no: 17, title: 'Group statement of cash flows', weightPct: 4},
      {no: 18, title: 'Islamic Financial Accounting and Reporting', weightPct: 12},
      {no: 19, title: 'Accounting and reporting standards practices', weightPct: 12},
    ],
  },
  {
    id: 'prof-bst',
    code: 'PL3',
    name: 'Business Strategy and Technology',
    shortName: 'BST',
    level: 'Professional',
    aliases: ['Business Strategy', 'BST'],
    chapters: [
      {no: 1, title: 'Introduction to the Business Strategy and Technology exam', weightPct: 1},
      {no: 2, title: 'Strategy and organisations', weightPct: 7},
      {no: 3, title: 'The purpose of an organisation', weightPct: 7},
      {no: 4, title: 'The macro environment', weightPct: 7},
      {no: 5, title: 'The industry and market environment', weightPct: 7},
      {no: 6, title: 'Strategic capability', weightPct: 6},
      {no: 7, title: 'Strategic options', weightPct: 9},
      {no: 8, title: 'Strategies for products and markets', weightPct: 9},
      {no: 9, title: 'Strategy and structure', weightPct: 5},
      {no: 10, title: 'Risk management', weightPct: 8},
      {no: 11, title: 'Methods of development', weightPct: 8},
      {no: 12, title: 'Evaluating and analysing performance and strategies', weightPct: 5},
      {no: 13, title: 'Business planning and functional strategies', weightPct: 5},
      {no: 14, title: 'Strategies for information', weightPct: 5},
      {no: 15, title: 'Strategies for change', weightPct: 4},
      {no: 16, title: 'Ethics, sustainability and ESG', weightPct: 7},
      {no: 17, title: 'Spreadsheet functionality for Business Strategy and Technology', weightPct: 0},
    ],
  },
  {
    id: 'prof-fm',
    code: 'PL4',
    name: 'Financial Management',
    shortName: 'FM',
    level: 'Professional',
    chapters: [
      {no: 1, title: 'Objectives', weightPct: 7},
      {no: 2, title: 'Investment appraisal', weightPct: 11},
      {no: 3, title: 'Risk and decision-making', weightPct: 10},
      {no: 4, title: 'Sources of finance', weightPct: 7},
      {no: 5, title: 'Cost of capital', weightPct: 7},
      {no: 6, title: 'Capital structure and assessing financing options', weightPct: 6},
      {no: 7, title: 'Equity sources and dividend policy', weightPct: 6},
      {no: 8, title: 'Business valuation', weightPct: 10},
      {no: 9, title: 'Managing financial risk: interest rate and other risks', weightPct: 18},
      {no: 10, title: 'Managing financial risk: overseas trade', weightPct: 18},
      {no: 11, title: 'Spreadsheet Formulae for Financial Management', weightPct: 0},
    ],
  },
  {
    id: 'prof-bptc',
    code: 'PL5',
    name: 'Business Planning: Taxation and Compliance',
    shortName: 'Tax (BPTC)',
    level: 'Professional',
    aliases: ['Tax Planning & Compliance', 'Tax Planning and Compliance', 'BPTC'],
    chapters: [
      {no: 1, title: 'Sources and structure of Bangladesh income tax law', weightPct: 2},
      {no: 2, title: 'Tax Administration and Taxes Appellate Tribunal', weightPct: 2},
      {no: 3, title: 'Charge of income tax', weightPct: 2},
      {no: 4, title: 'Income from employment', weightPct: 2},
      {no: 5, title: 'Income from rent', weightPct: 2},
      {no: 6, title: 'Income from agriculture', weightPct: 2},
      {no: 7, title: 'Income from business of profession', weightPct: 2},
      {no: 8, title: 'Capital gain', weightPct: 1},
      {no: 9, title: 'Income from financial Asset', weightPct: 1},
      {no: 10, title: 'Income from other sources', weightPct: 1},
      {no: 11, title: 'Depreciation and amortization', weightPct: 1},
      {no: 12, title: 'Set off and carry forward of losses', weightPct: 1},
      {no: 13, title: 'Exemption and allowances', weightPct: 1},
      {no: 14, title: 'Deduction or collection of tax at source', weightPct: 1},
      {no: 15, title: 'Advance payment of tax', weightPct: 1},
      {no: 16, title: 'Return of income', weightPct: 2},
      {no: 17, title: 'Assessment', weightPct: 2},
      {no: 18, title: 'Assessment of individuals', weightPct: 1},
      {no: 19, title: 'Assessment of partnership firms', weightPct: 1},
      {no: 20, title: 'Assessment of companies', weightPct: 1},
      {no: 21, title: 'Liability in special cases and assessment of non-residents', weightPct: 1},
      {no: 22, title: 'Special provisions relating to avoidance of tax', weightPct: 1},
      {no: 23, title: 'Powers of income tax authorities including search and seizure', weightPct: 1},
      {no: 24, title: 'Penalty', weightPct: 1},
      {no: 25, title: 'Recovery of tax', weightPct: 1},
      {no: 26, title: 'Double taxation relief', weightPct: 6},
      {no: 27, title: 'Transfer pricing', weightPct: 6},
      {no: 28, title: 'Refunds', weightPct: 1},
      {no: 29, title: 'Appeal, Tribunal, Reference, Revision and ADR', weightPct: 1},
      {no: 30, title: 'Ethics', weightPct: 1},
      {no: 31, title: 'Tax planning', weightPct: 1},
      {no: 32, title: 'Gift tax', weightPct: 1},
      {no: 33, title: 'Value Added Tax', weightPct: 32},
      {no: 34, title: 'Customs', weightPct: 17},
    ],
  },
  {
    id: 'prof-clp',
    code: 'PL6',
    name: 'Corporate Laws and Practices',
    shortName: 'CLP',
    level: 'Professional',
    chapters: [
      {no: 1, title: 'The Companies Act, 1994 and secretarial practices', weightPct: 30},
      {no: 2, title: 'Laws Relating to the Securities and Exchange', weightPct: 20},
      {no: 3, title: 'The Bank Companies Act, 1991', weightPct: 15},
      {no: 4, title: 'The Finance Company Act, 2023', weightPct: 5},
      {no: 5, title: 'The Bangladesh Labour Act, 2006 and Bangladesh Labour Rules, 2015', weightPct: 10},
      {no: 6, title: 'The Insurance Act, 2010', weightPct: 10},
      {no: 7, title: 'Financial Reporting Act, 2015', weightPct: 5},
      {no: 8, title: 'Financial Reporting Council (Audit & Audit Firm Enlistment) Rules, 2022', weightPct: 5},
    ],
  },
  {
    id: 'prof-itg',
    code: 'PL7',
    name: 'IT Governance',
    shortName: 'ITG',
    level: 'Professional',
    chapters: [
      {no: 1, title: 'Information Technology Policies and Laws', weightPct: 15},
      {no: 2, title: 'Management Information Systems and Developments in Technology', weightPct: 15},
      {no: 3, title: 'IT Governance, Organization and Strategy', weightPct: 20},
      {no: 4, title: 'Information Systems Security', weightPct: 25},
      {no: 5, title: 'Information Systems Auditing', weightPct: 25},
    ],
  },

  // Advanced Level (3 papers)
  {
    id: 'adv-cr',
    code: 'AL1',
    name: 'Corporate Reporting',
    shortName: 'CR',
    level: 'Advanced',
    chapters: [
      {no: 1, title: 'Introduction', weightPct: 1},
      {no: 2, title: 'Principles of corporate reporting', weightPct: 3},
      {no: 3, title: 'Ethics', weightPct: 7},
      {no: 4, title: 'Corporate governance', weightPct: 4},
      {no: 5, title: 'The statutory audit: planning and risk assessment', weightPct: 4},
      {no: 6, title: 'The statutory audit: audit evidence', weightPct: 4},
      {no: 7, title: 'The statutory audit: evaluating and testing internal controls', weightPct: 4},
      {no: 8, title: 'The statutory audit: finalisation, review and reporting', weightPct: 4},
      {no: 9, title: 'Reporting financial performance', weightPct: 3},
      {no: 10, title: 'Reporting revenue', weightPct: 3},
      {no: 11, title: 'Earnings per share', weightPct: 3},
      {no: 12, title: 'Reporting of assets', weightPct: 3},
      {no: 13, title: 'Reporting of non-financial liabilities', weightPct: 3},
      {no: 14, title: 'Leases, government grants and borrowing costs', weightPct: 3},
      {no: 15, title: 'Financial instruments: presentation and disclosure', weightPct: 3},
      {no: 16, title: 'Financial instruments: recognition and measurement', weightPct: 3},
      {no: 17, title: 'Financial instruments: hedge accounting', weightPct: 3},
      {no: 18, title: 'Employee benefits', weightPct: 3},
      {no: 19, title: 'Share-based payment', weightPct: 2},
      {no: 20, title: 'Groups: types of investment and business combination', weightPct: 2},
      {no: 21, title: 'Foreign currency translation and hyperinflation', weightPct: 2},
      {no: 22, title: 'Income taxes', weightPct: 2},
      {no: 23, title: 'Financial statement analysis 1', weightPct: 6},
      {no: 24, title: 'Financial statement analysis 2', weightPct: 6},
      {no: 25, title: 'Assurance and related services', weightPct: 4},
      {no: 26, title: 'Environmental and social considerations', weightPct: 4},
      {no: 27, title: 'Internal auditing', weightPct: 4},
      {no: 28, title: 'Audit Standards and Practices in the Public Sector', weightPct: 7},
    ],
  },
  {
    id: 'adv-sbml',
    code: 'AL2',
    name: 'Strategic Business Management and Leadership',
    shortName: 'SBM&L',
    level: 'Advanced',
    aliases: ['SBM', 'SBML', 'Strategic Business Management'],
    chapters: [
      {no: 1, title: 'Strategic analysis', weightPct: 5},
      {no: 2, title: 'Strategic choice', weightPct: 5},
      {no: 3, title: 'Strategic implementation', weightPct: 5},
      {no: 4, title: 'Strategic performance management', weightPct: 5},
      {no: 5, title: 'Strategic marketing and brand management', weightPct: 5},
      {no: 6, title: 'Corporate governance', weightPct: 5},
      {no: 7, title: 'Business risk management', weightPct: 5},
      {no: 8, title: 'Data analysis', weightPct: 5},
      {no: 9, title: 'Information strategy', weightPct: 4},
      {no: 10, title: 'Human resource management', weightPct: 4},
      {no: 11, title: 'Finance awareness', weightPct: 6},
      {no: 12, title: 'Business and securities valuation', weightPct: 6},
      {no: 13, title: 'Financial instruments and financial markets', weightPct: 6},
      {no: 14, title: 'Financial structure and financial reconstruction', weightPct: 6},
      {no: 15, title: 'Financial risk management', weightPct: 5},
      {no: 16, title: 'International financial management', weightPct: 5},
      {no: 17, title: 'Investment appraisal', weightPct: 5},
      {no: 18, title: 'Treasury and working capital management', weightPct: 5},
      {no: 19, title: 'Ethics', weightPct: 4},
      {no: 20, title: 'Leadership', weightPct: 4},
      {no: 21, title: 'Spreadsheet Formulae for Strategic Business Management & Leadership', weightPct: 0},
    ],
  },
  {
    id: 'adv-cs',
    code: 'AL3',
    name: 'Case Study',
    shortName: 'Case Study',
    level: 'Advanced',
    caseStudyOnly: true,
    chapters: [
      {no: 1, title: 'Introduction to the Case Study Learning Materials', weightPct: 1},
      {no: 2, title: 'Financial statement analysis', weightPct: 25},
      {no: 3, title: 'Financial data analysis', weightPct: 25},
      {no: 4, title: 'Commercial analysis including business trust and ethical awareness', weightPct: 25},
      {no: 5, title: 'Executive Summary', weightPct: 24},
    ],
  },
];

export const CERT_PAPER_IDS = ICAB_PAPERS.filter((p) => p.level === 'Certificate').map((p) => p.id);

export const PAPER_BY_ID: Record<string, PaperDef> = Object.fromEntries(
  ICAB_PAPERS.map((p) => [p.id, p])
);

/**
 * Resolve paper name including legacy ICAB result sheet aliases:
 * - "Business Strategy" -> Business Strategy and Technology
 * - "Tax Planning & Compliance" -> Business Planning: Taxation and Compliance
 */
export function resolvePaperByName(raw: string): PaperDef | undefined {
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return ICAB_PAPERS.find((p) => {
    if (p.name.toLowerCase() === normalized || p.shortName.toLowerCase() === normalized || p.code.toLowerCase() === normalized) {
      return true;
    }
    if (p.aliases?.some((a) => a.toLowerCase() === normalized)) {
      return true;
    }
    return false;
  });
}

/**
 * Prerequisite mapping per ICAB Notice of 22 July 2025.
 * Note: Case Study has a special rule ("all cert + no other Advanced paper left unattempted; can sit together").
 */
export const PREREQUISITES: Record<string, string[]> = {
  'prof-aa': ['cert-assurance'],
  'prof-far': ['cert-accounting'],
  'prof-bst': ['cert-btf'],
  'prof-fm': ['cert-btf'],
  'prof-bptc': ['cert-ptax'],
  'prof-clp': ['cert-blaw'],
  'prof-itg': ['cert-it'],
  'adv-cr': [...CERT_PAPER_IDS, 'prof-aa', 'prof-far'],
  'adv-sbml': [...CERT_PAPER_IDS, 'prof-bst', 'prof-fm'],
  'adv-cs': [...CERT_PAPER_IDS],
};
