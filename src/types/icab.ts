export type PaperLevel = 'Certificate' | 'Professional' | 'Advanced';

export type ChapterPart = 'contents' | 'interactive' | 'selfTest';

export type ICABGrade = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'ex' | 'ep' | 'cn';

export type SessionEntryStatus = 'planned' | 'pending' | 'graded';

export type ThemeMode = 'system' | 'light' | 'dark';

export type FontSizeOption = 'small' | 'default' | 'large';

export type ColorPalette =
  | 'ca'
  | 'system'
  | 'iris'
  | 'ocean'
  | 'forest'
  | 'terracotta'
  | 'berry';

export type AppTab = 'journey' | 'papers' | 'sessions' | 'study' | 'settings';

export type WidgetIconShape = 'squircle' | 'cookie' | 'scallop' | 'circle';

export interface ChapterDef {
  no: number;
  title: string;
  weightPct: number;
  /** Optional missing-part simulation / syllabus overrides; defaults to all 3 present */
  availableParts?: ChapterPart[];
}

export interface PaperDef {
  id: string;
  code: string;
  name: string;
  shortName: string;
  level: PaperLevel;
  aliases?: string[];
  chapters: ChapterDef[];
  /** Case Study uses past cases + study hours only */
  caseStudyOnly?: boolean;
  /** Certificate papers show "Coming Soon" for study features */
  studyComingSoon?: boolean;
}

export interface ChapterProgress {
  contents: boolean;
  interactive: boolean;
  selfTest: boolean;
}

export interface RevisionRound {
  roundNo: number;
  startedAt: string;
  sourceSessionId?: string;
  chapters: Record<number, ChapterProgress>;
  pastPapers: string[];
}

export interface PaperPrepState {
  /** Base checklist chapters keyed by chapter_no */
  chapters: Record<number, ChapterProgress>;
  /** Past paper session names solved (base prep) */
  pastPapers: string[];
  /** Rolling target past papers (default 10, max = total sessions) */
  pastPaperTarget: number;
  /** Case Study study hours goal */
  targetHours: number;
  /** Revision rounds started on retake */
  revisionRounds: RevisionRound[];
  /** Currently viewed round: 0 = base, 1+ = revision round index+1 */
  activeRoundView: number;
}

export interface ImprovementPoint {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export interface SessionPaperEntry {
  paperId: string;
  status: SessionEntryStatus;
  grade?: ICABGrade;
  /** If chosen while result from previous session is still pending */
  provisional?: boolean;
  /** If chosen despite eligibility warning */
  eligibilityOverrideReason?: string;
  /** Individual paper exam date once timetable is announced (YYYY-MM-DD) */
  examDate?: string;
  /** Conversion course completed toggle for grade 'cn' */
  conversionCompleted?: boolean;
  /** Future improvement notes for failed attempts (C, D, E only) */
  improvementPoints: ImprovementPoint[];
  loggedAt: string;
}

export interface ExamSessionRecord {
  id: string;
  name: string;
  /** Session start date (YYYY-MM-DD), e.g., 2027-05-01 */
  startDate: string;
  /** Session end date (YYYY-MM-DD) — used to know when to show "Tap to log result" */
  endDate?: string;
  isUpcoming: boolean;
  isCompleted: boolean;
  entries: SessionPaperEntry[];
}

export type StudyEntryKind = 'chapter' | 'pastPaper' | 'caseStudy' | 'additional' | 'general';

export interface AdditionalMaterial {
  id: string;
  title: string;
  /** Optional linked ICAB paper; never counted inside base preparation % */
  paperId?: string;
  note?: string;
  completed: boolean;
  totalMinutes: number;
  createdAt: string;
}

export interface StudyObjectiveItem {
  id: string;
  kind: 'chapterPart' | 'pastPaper' | 'caseStudy' | 'additional';
  paperId?: string;
  chapterNo?: number;
  chapterPart?: ChapterPart;
  pastPaperSession?: string;
  additionalMaterialId?: string;
  label: string;
  /** Populated once session ends and user checks what they actually completed */
  completed?: boolean;
}

export interface StudyLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  paperId: string;
  kind: StudyEntryKind;
  chapterNo?: number;
  chapterPart?: ChapterPart;
  pastPaperSession?: string;
  objectives?: StudyObjectiveItem[];
  sourceRoundNo?: number;
  note?: string;
  source: 'focus' | 'manual';
  createdAt: string;
}

export type FocusMode = 'deepWork' | 'stopwatch';

export interface FocusModeClock {
  running: boolean;
  targetMinutes: number;
  /** Epoch ms when the current active stretch began */
  startedAt: number | null;
  /** Accumulated ms from paused stretches */
  accumulatedMs: number;
  isBreak: boolean;
}

export interface FocusTimerState {
  running: boolean;
  mode: FocusMode;
  targetMinutes: number;
  /** Epoch ms when the current active stretch began */
  startedAt: number | null;
  /** Accumulated ms from paused stretches */
  accumulatedMs: number;
  paperId: string;
  kind: StudyEntryKind;
  chapterNo?: number;
  chapterPart?: ChapterPart;
  pastPaperSession?: string;
  /** Revision round captured when this focus session started (0 = Base) */
  startedRoundNo?: number;
  /** Objective checklist items selected for this focus session */
  objectives: StudyObjectiveItem[];
  note: string;
  isBreak: boolean;
}

export interface ArticleshipState {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  confirmedComplete: boolean;
  confirmedAt?: string;
  fullName: string;
  icabRegNo: string;
  firmName: string;
  principalName: string;
  hasCompletedOnboarding: boolean;
}

export interface ReleaseConfig {
  repoUrl: string;
  signingSecrets: string[];
  currentVersion: string;
  lastCheckedAt?: string;
  autoBackupEnabled: boolean;
  offlineKeyAcknowledged: boolean;
}

export interface VerificationChecklistState {
  stepsDone: string[];
}

export type PastPaperArchiveSource = 'builtin' | 'sitting' | 'custom';

export interface PastPaperArchiveItem {
  label: string;
  source: PastPaperArchiveSource;
  sessionId?: string;
}

export interface SessionReferenceCounts {
  solvedPastPapers: number;
  studyLogs: number;
  examEntries: number;
  total: number;
}

export interface TrackerState {
  schemaVersion: number;
  articleship: ArticleshipState;
  /** Derived newest-first past paper archive pool (synced from past sittings + built-in + customPastPaperLabels) */
  pastPaperSessions: string[];
  /** User-added past paper archive/mock labels not tied to a built-in entry or ExamSessionRecord */
  customPastPaperLabels: string[];
  /** Optional user-defined display order for the past paper archive checklist */
  pastPaperArchiveOrder?: string[];
  /** Per-paper preparation checklists and targets */
  paperPrep: Record<string, PaperPrepState>;
  /** Single source of truth for actual exam sittings (past, today, and upcoming) */
  sessions: ExamSessionRecord[];
  /** Study session entries */
  studyLogs: StudyLogEntry[];
  /** User-added study materials tracked outside base syllabus preparation */
  additionalMaterials: AdditionalMaterial[];
  /** Active focus timer mirrored for widgets, status bar & notifications */
  focusTimer: FocusTimerState;
  /** Independent running clock state per focus method (deepWork / stopwatch) */
  focusTimers: Record<FocusMode, FocusModeClock>;
  /** Live study timer lock-screen notifications preference */
  studyNotificationsEnabled: boolean;
  /** Automatically enable Android Do Not Disturb while a focus timer is running */
  studyDndEnabled?: boolean;
  /** Theme & interaction preferences (motion is always Expressive) */
  themeMode: ThemeMode;
  colorPalette: ColorPalette;
  fontSize: FontSizeOption;
  hapticsEnabled: boolean;
  iconShape: WidgetIconShape;
  releaseConfig: ReleaseConfig;
  verificationChecklist: VerificationChecklistState;
  updatedAt: string;
}

export interface PaperProgressBreakdown {
  totalPct: number;
  pastPaperPct: number;
  pastPapersSolvedInWindow: number;
  pastPaperTarget: number;
  contentsPct: number;
  interactivePct: number;
  selfTestPct: number;
  completedChapters: number;
  totalChapters: number;
  weightSumOriginal: number;
  wasRescaled: boolean;
  caseStudyHours?: number;
  caseStudyTargetHours?: number;
}
