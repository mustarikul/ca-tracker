import {useCallback, useEffect, useState} from 'react';
import {ICAB_PAPERS, INITIAL_PAST_PAPER_SESSIONS, PAPER_BY_ID} from '../data/icabCurriculum';
import {
  ChapterPart,
  ChapterProgress,
  ColorPalette,
  ExamSessionRecord,
  FocusMode,
  ICABGrade,
  PaperPrepState,
  SessionEntryStatus,
  SessionPaperEntry,
  StudyEntryKind,
  StudyLogEntry,
  ThemeMode,
  TrackerState,
  WidgetIconShape,
} from '../types/icab';
import {parseLocalDate} from '../utils/calculations';

function hasDateElapsed(endDateIso: string, now = new Date()): boolean {
  if (!endDateIso) return false;
  const end = parseLocalDate(endDateIso);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return today.getTime() > end.getTime();
}

export interface OnboardingPassedPaper {
  paperId: string;
  grade: ICABGrade;
  sessionName: string;
}

function sessionNameToIsoDate(name: string): string {
  const lower = name.toLowerCase();
  const yearMatch = name.match(/(20\d{2})/);
  const year = yearMatch ? yearMatch[1] : '2025';
  if (lower.includes('jan')) return `${year}-01-01`;
  if (lower.includes('feb')) return `${year}-02-01`;
  if (lower.includes('mar')) return `${year}-03-01`;
  if (lower.includes('apr')) return `${year}-04-01`;
  if (lower.includes('may')) return `${year}-05-01`;
  if (lower.includes('jun')) return `${year}-06-01`;
  if (lower.includes('jul')) return `${year}-07-01`;
  if (lower.includes('aug')) return `${year}-08-01`;
  if (lower.includes('sep')) return `${year}-09-01`;
  if (lower.includes('oct')) return `${year}-10-01`;
  if (lower.includes('nov')) return `${year}-11-01`;
  if (lower.includes('dec')) return `${year}-12-01`;
  return `${year}-06-01`;
}

const STORAGE_KEY = 'ca_tracker_icab_state_v1';
export const CURRENT_SCHEMA_VERSION = 1;

function makeEmptyChapters(paperId: string): Record<number, ChapterProgress> {
  const paper = PAPER_BY_ID[paperId];
  const map: Record<number, ChapterProgress> = {};
  if (!paper) return map;
  for (const ch of paper.chapters) {
    map[ch.no] = {contents: false, interactive: false, selfTest: false};
  }
  return map;
}

export function createInitialSeedState(): TrackerState {
  const paperPrep: Record<string, PaperPrepState> = {};

  for (const paper of ICAB_PAPERS) {
    paperPrep[paper.id] = {
      chapters: makeEmptyChapters(paper.id),
      pastPapers: [],
      pastPaperTarget: 10,
      targetHours: paper.caseStudyOnly ? 60 : 40,
      revisionRounds: [],
      activeRoundView: 0,
    };
  }

  // Seed realistic active prep progress for Audit and Assurance (Retake + Revision Round 1)
  const aaPrep = paperPrep['prof-aa'];
  for (let ch = 1; ch <= 11; ch++) {
    aaPrep.chapters[ch] = {contents: true, interactive: ch <= 9, selfTest: ch <= 7};
  }
  aaPrep.pastPapers = [
    'May 2026',
    'November–December 2025',
    'July–August 2025',
    'March–April 2025',
    'November–December 2024',
    'July–August 2024',
  ];
  // Start Revision Round 1 with carried-over base ticks
  const aaRevChapters = makeEmptyChapters('prof-aa');
  aaRevChapters[7] = {contents: true, interactive: true, selfTest: false};
  aaRevChapters[9] = {contents: true, interactive: false, selfTest: false};
  aaRevChapters[12] = {contents: true, interactive: false, selfTest: false};
  aaPrep.revisionRounds = [
    {
      roundNo: 1,
      startedAt: '2026-12-05',
      sourceSessionId: 'nov-2026',
      chapters: aaRevChapters,
      pastPapers: ['November 2026', 'May 2026'],
    },
  ];
  aaPrep.activeRoundView = 0;

  // Seed realistic progress for Financial Accounting and Reporting
  const farPrep = paperPrep['prof-far'];
  for (let ch = 1; ch <= 10; ch++) {
    farPrep.chapters[ch] = {contents: true, interactive: ch <= 8, selfTest: ch <= 5};
  }
  farPrep.chapters[18] = {contents: true, interactive: false, selfTest: false};
  farPrep.pastPapers = ['November 2026', 'May 2026', 'November–December 2025'];

  // Seed realistic progress for Business Strategy and Technology
  const bstPrep = paperPrep['prof-bst'];
  for (let ch = 1; ch <= 6; ch++) {
    bstPrep.chapters[ch] = {contents: true, interactive: ch <= 4, selfTest: ch <= 2};
  }
  bstPrep.pastPapers = ['November 2026', 'May 2026'];

  // Seed sessions (Certificate cleared/exempted, past Professional attempts, upcoming May 2027)
  const sessions: ExamSessionRecord[] = [
    {
      id: 'past-cert-2025',
      name: 'Earlier Sessions (Certificate)',
      startDate: '2025-11-01',
      isUpcoming: false,
      isCompleted: true,
      entries: [
        {paperId: 'cert-assurance', status: 'graded', grade: 'ex', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-accounting', status: 'graded', grade: 'ep', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-btf', status: 'graded', grade: 'B', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-mi', status: 'graded', grade: 'A', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-ptax', status: 'graded', grade: 'B', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-blaw', status: 'graded', grade: 'ex', improvementPoints: [], loggedAt: '2025-11-15'},
        {paperId: 'cert-it', status: 'graded', grade: 'B', improvementPoints: [], loggedAt: '2025-11-15'},
      ],
    },
    {
      id: 'may-2026',
      name: 'May 2026',
      startDate: '2026-05-01',
      isUpcoming: false,
      isCompleted: true,
      entries: [
        {
          paperId: 'prof-itg',
          status: 'graded',
          grade: 'B',
          improvementPoints: [],
          loggedAt: '2026-06-20',
        },
        {
          paperId: 'prof-clp',
          status: 'graded',
          grade: 'F', // Not appeared — must NEVER show in Hall of Shame
          improvementPoints: [],
          loggedAt: '2026-06-20',
        },
        {
          paperId: 'prof-aa',
          status: 'graded',
          grade: 'C',
          improvementPoints: [
            {
              id: 'imp-1',
              text: 'Tighten time management on ISA 315 risk-response matrix questions',
              done: true,
              createdAt: '2026-06-22',
            },
            {
              id: 'imp-2',
              text: 'Memorize exact audit report modification paragraphs (ISA 705)',
              done: false,
              createdAt: '2026-06-22',
            },
          ],
          loggedAt: '2026-06-20',
        },
      ],
    },
    {
      id: 'nov-2026',
      name: 'November 2026',
      startDate: '2026-11-01',
      isUpcoming: false,
      isCompleted: true,
      entries: [
        {
          paperId: 'prof-clp',
          status: 'graded',
          grade: 'A',
          improvementPoints: [],
          loggedAt: '2026-12-18',
        },
        {
          paperId: 'prof-bptc',
          status: 'pending',
          improvementPoints: [],
          loggedAt: '2026-11-12',
        },
        {
          paperId: 'prof-fm',
          status: 'graded',
          grade: 'D',
          improvementPoints: [
            {
              id: 'imp-3',
              text: 'Drill FX hedging forwards vs money-market hedges under 25 minutes',
              done: false,
              createdAt: '2026-12-19',
            },
          ],
          loggedAt: '2026-12-18',
        },
      ],
    },
    {
      id: 'may-2027',
      name: 'May 2027',
      startDate: '2027-05-01',
      isUpcoming: true,
      isCompleted: false,
      entries: [
        {
          paperId: 'prof-aa',
          status: 'planned',
          examDate: '2027-05-04',
          improvementPoints: [],
          loggedAt: '2026-12-20',
        },
        {
          paperId: 'prof-far',
          status: 'planned',
          examDate: '2027-05-07',
          improvementPoints: [],
          loggedAt: '2026-12-20',
        },
        {
          paperId: 'prof-bst',
          status: 'planned',
          examDate: '2027-05-11',
          improvementPoints: [],
          loggedAt: '2026-12-20',
        },
        {
          paperId: 'prof-bptc',
          status: 'planned',
          provisional: true,
          improvementPoints: [],
          loggedAt: '2026-12-20',
        },
      ],
    },
  ];

  const studyLogs: StudyLogEntry[] = [
    {
      id: 'log-1',
      date: '2026-12-27',
      startTime: '06:30',
      durationMinutes: 95,
      paperId: 'prof-aa',
      kind: 'chapter',
      chapterNo: 12,
      chapterPart: 'contents',
      note: 'Subsequent events and going concern audit procedures',
      source: 'focus',
      createdAt: '2026-12-27T08:05:00Z',
    },
    {
      id: 'log-2',
      date: '2026-12-26',
      startTime: '20:15',
      durationMinutes: 120,
      paperId: 'prof-far',
      kind: 'pastPaper',
      pastPaperSession: 'November 2026',
      note: 'Full consolidated SOFP timed attempt',
      source: 'focus',
      createdAt: '2026-12-26T22:15:00Z',
    },
    {
      id: 'log-3',
      date: '2026-12-25',
      startTime: '19:00',
      durationMinutes: 75,
      paperId: 'prof-bst',
      kind: 'chapter',
      chapterNo: 7,
      chapterPart: 'interactive',
      note: 'Ansoff & Porter strategy option evaluation cases',
      source: 'manual',
      createdAt: '2026-12-25T20:15:00Z',
    },
    {
      id: 'log-4',
      date: '2026-12-24',
      startTime: '07:00',
      durationMinutes: 60,
      paperId: 'prof-aa',
      kind: 'pastPaper',
      pastPaperSession: 'May 2026',
      note: 'Reviewed ISA 705 examiner comments',
      source: 'manual',
      createdAt: '2026-12-24T08:00:00Z',
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    articleship: {
      startDate: '2025-01-01',
      endDate: '2027-12-31',
      confirmedComplete: false,
      fullName: '',
      icabRegNo: '',
      firmName: '',
      principalName: '',
      hasCompletedOnboarding: false,
    },
    pastPaperSessions: [...INITIAL_PAST_PAPER_SESSIONS],
    paperPrep,
    sessions,
    studyLogs,
    focusTimer: {
      running: false,
      mode: 'pomodoro',
      targetMinutes: 45,
      startedAt: null,
      accumulatedMs: 0,
      paperId: 'prof-aa',
      kind: 'chapter',
      chapterNo: 13,
      chapterPart: 'selfTest',
      note: '',
      isBreak: false,
    },
    themeMode: 'system',
    colorPalette: 'ca',
    hapticsEnabled: true,
    iconShape: 'cookie',
    releaseConfig: {
      repoUrl: 'https://github.com/your-username/ca-tracker-android',
      signingSecrets: [
        'ANDROID_KEYSTORE_BASE64',
        'ANDROID_KEYSTORE_PASSWORD',
        'ANDROID_KEY_ALIAS',
        'ANDROID_KEY_PASSWORD',
      ],
      currentVersion: '1.0.0',
      autoBackupEnabled: true,
      offlineKeyAcknowledged: false,
    },
    verificationChecklist: {
      stepsDone: ['step-1'],
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Ensures imported / older-schema backups safely migrate without losing data */
export function migrateState(raw: unknown): TrackerState {
  const base = createInitialSeedState();
  if (!raw || typeof raw !== 'object') return base;
  const candidate = raw as Partial<TrackerState>;

  const mergedPrep: Record<string, PaperPrepState> = {...base.paperPrep};
  if (candidate.paperPrep && typeof candidate.paperPrep === 'object') {
    for (const paper of ICAB_PAPERS) {
      const incoming = candidate.paperPrep[paper.id];
      if (incoming) {
        mergedPrep[paper.id] = {
          chapters: {...makeEmptyChapters(paper.id), ...(incoming.chapters || {})},
          pastPapers: Array.isArray(incoming.pastPapers) ? incoming.pastPapers : [],
          pastPaperTarget: Number(incoming.pastPaperTarget) || 10,
          targetHours: Number(incoming.targetHours) || (paper.caseStudyOnly ? 60 : 40),
          revisionRounds: Array.isArray(incoming.revisionRounds) ? incoming.revisionRounds : [],
          activeRoundView: Number(incoming.activeRoundView) || 0,
        };
      }
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    articleship: {...base.articleship, ...(candidate.articleship || {})},
    pastPaperSessions:
      Array.isArray(candidate.pastPaperSessions) && candidate.pastPaperSessions.length > 0
        ? candidate.pastPaperSessions
        : base.pastPaperSessions,
    paperPrep: mergedPrep,
    sessions: Array.isArray(candidate.sessions) ? candidate.sessions : base.sessions,
    studyLogs: Array.isArray(candidate.studyLogs) ? candidate.studyLogs : base.studyLogs,
    focusTimer: {...base.focusTimer, ...(candidate.focusTimer || {})},
    themeMode: candidate.themeMode === 'light' || candidate.themeMode === 'dark' || candidate.themeMode === 'system'
      ? candidate.themeMode
      : 'system',
    colorPalette: candidate.colorPalette === 'system' ? 'system' : 'ca',
    hapticsEnabled: candidate.hapticsEnabled ?? true,
    iconShape: 'cookie',
    releaseConfig: {...base.releaseConfig, ...(candidate.releaseConfig || {})},
    verificationChecklist: {
      stepsDone: Array.isArray(candidate.verificationChecklist?.stepsDone)
        ? candidate.verificationChecklist!.stepsDone
        : [],
    },
    updatedAt: new Date().toISOString(),
  };
}

function loadState(): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    return migrateState(JSON.parse(raw));
  } catch {
    return createInitialSeedState();
  }
}

export function triggerHaptic(enabled: boolean, pattern: number | number[] = 14) {
  if (!enabled) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}

export function useTrackerStore() {
  const [state, setState] = useState<TrackerState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // storage quota guard
    }
  }, [state]);

  // Apply light/dark theme class to <html> + motion scheme
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = state.themeMode === 'dark' || (state.themeMode === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
      root.setAttribute('data-palette', state.colorPalette);
    };
    apply();

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => {
      if (state.themeMode === 'system') apply();
    };
    mq.addEventListener('change', listener);
    return () => mq.removeEventListener('change', listener);
  }, [state.themeMode, state.colorPalette]);

  const update = useCallback((fn: (prev: TrackerState) => TrackerState) => {
    setState((prev) => {
      const next = fn(prev);
      return {...next, updatedAt: new Date().toISOString()};
    });
  }, []);

  // Articleship actions
  const updateArticleshipDates = useCallback(
    (startDate: string, endDate: string, firmName?: string) => {
      update((prev) => {
        const stillElapsed = hasDateElapsed(endDate);
        return {
          ...prev,
          articleship: {
            ...prev.articleship,
            startDate,
            endDate,
            firmName: firmName !== undefined ? firmName : prev.articleship.firmName,
            confirmedComplete: stillElapsed ? prev.articleship.confirmedComplete : false,
            confirmedAt: stillElapsed ? prev.articleship.confirmedAt : undefined,
            hasCompletedOnboarding: true,
          },
        };
      });
    },
    [update]
  );

  const toggleArticleshipConfirm = useCallback(
    (confirmed: boolean) => {
      if (confirmed && !hasDateElapsed(state.articleship.endDate)) {
        triggerHaptic(state.hapticsEnabled, [20, 30, 20]);
        return;
      }
      triggerHaptic(state.hapticsEnabled, confirmed ? [16, 40, 24] : 12);
      update((prev) => {
        if (confirmed && !hasDateElapsed(prev.articleship.endDate)) {
          return prev;
        }
        return {
          ...prev,
          articleship: {
            ...prev.articleship,
            confirmedComplete: confirmed,
            confirmedAt: confirmed ? new Date().toISOString() : undefined,
          },
        };
      });
    },
    [state.articleship.endDate, state.hapticsEnabled, update]
  );

  const updatePersonalInfo = useCallback(
    (patch: Partial<Pick<TrackerState['articleship'], 'fullName' | 'icabRegNo' | 'firmName' | 'principalName'>>) => {
      update((prev) => ({
        ...prev,
        articleship: {
          ...prev.articleship,
          ...patch,
        },
      }));
    },
    [update]
  );

  const completeFirstTimeSetup = useCallback(
    (payload: {
      fullName: string;
      icabRegNo: string;
      firmName: string;
      principalName: string;
      startDate: string;
      endDate: string;
      confirmedComplete: boolean;
      passedPapers: OnboardingPassedPaper[];
    }) => {
      triggerHaptic(state.hapticsEnabled, [14, 32, 20]);
      update((prev) => {
        const canConfirm = payload.confirmedComplete && hasDateElapsed(payload.endDate);
        const bySession = new Map<string, SessionPaperEntry[]>();

        for (const item of payload.passedPapers) {
          const sName = item.sessionName.trim() || 'Earlier Sessions';
          const list = bySession.get(sName) || [];
          list.push({
            paperId: item.paperId,
            status: 'graded',
            grade: item.grade,
            improvementPoints: [],
            loggedAt: new Date().toISOString().slice(0, 10),
          });
          bySession.set(sName, list);
        }

        const historySessions: ExamSessionRecord[] = Array.from(bySession.entries())
          .map(([name, entries]) => ({
            id: `onb-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name,
            startDate: sessionNameToIsoDate(name),
            isUpcoming: false,
            isCompleted: true,
            entries,
          }))
          .sort((a, b) => a.startDate.localeCompare(b.startDate));

        const existingUpcoming = prev.sessions.find((s) => s.isUpcoming);
        const passedIds = new Set(payload.passedPapers.map((p) => p.paperId));
        const upcomingSession: ExamSessionRecord = existingUpcoming
          ? {
              ...existingUpcoming,
              entries: existingUpcoming.entries.filter((e) => !passedIds.has(e.paperId)),
            }
          : {
              id: 'may-2027',
              name: 'May 2027',
              startDate: '2027-05-01',
              isUpcoming: true,
              isCompleted: false,
              entries: [],
            };

        return {
          ...prev,
          articleship: {
            startDate: payload.startDate,
            endDate: payload.endDate,
            fullName: payload.fullName.trim() || 'CA Student',
            icabRegNo: payload.icabRegNo.trim(),
            firmName: payload.firmName.trim() || 'ICAB Articleship',
            principalName: payload.principalName.trim(),
            confirmedComplete: canConfirm,
            confirmedAt: canConfirm ? new Date().toISOString() : undefined,
            hasCompletedOnboarding: true,
          },
          sessions: [...historySessions, upcomingSession],
        };
      });
    },
    [state.hapticsEnabled, update]
  );

  const reopenFirstTimeSetup = useCallback(() => {
    update((prev) => ({
      ...prev,
      articleship: {...prev.articleship, hasCompletedOnboarding: false},
    }));
  }, [update]);

  // Prep checklist actions
  const toggleChapterPart = useCallback(
    (paperId: string, chapterNo: number, part: ChapterPart, roundNo = 0) => {
      triggerHaptic(state.hapticsEnabled, 10);
      update((prev) => {
        const prep = prev.paperPrep[paperId];
        if (!prep) return prev;
        if (roundNo === 0) {
          const cur = prep.chapters[chapterNo] || {contents: false, interactive: false, selfTest: false};
          return {
            ...prev,
            paperPrep: {
              ...prev.paperPrep,
              [paperId]: {
                ...prep,
                chapters: {
                  ...prep.chapters,
                  [chapterNo]: {...cur, [part]: !cur[part]},
                },
              },
            },
          };
        }
        const rounds = [...prep.revisionRounds];
        const idx = roundNo - 1;
        if (!rounds[idx]) return prev;
        const r = rounds[idx];
        const cur = r.chapters[chapterNo] || {contents: false, interactive: false, selfTest: false};
        rounds[idx] = {
          ...r,
          chapters: {...r.chapters, [chapterNo]: {...cur, [part]: !cur[part]}},
        };
        return {
          ...prev,
          paperPrep: {...prev.paperPrep, [paperId]: {...prep, revisionRounds: rounds}},
        };
      });
    },
    [state.hapticsEnabled, update]
  );

  const togglePastPaper = useCallback(
    (paperId: string, sessionName: string, roundNo = 0) => {
      triggerHaptic(state.hapticsEnabled, 12);
      update((prev) => {
        const prep = prev.paperPrep[paperId];
        if (!prep) return prev;
        if (roundNo === 0) {
          const has = prep.pastPapers.includes(sessionName);
          const nextPP = has
            ? prep.pastPapers.filter((s) => s !== sessionName)
            : [...prep.pastPapers, sessionName];
          return {
            ...prev,
            paperPrep: {...prev.paperPrep, [paperId]: {...prep, pastPapers: nextPP}},
          };
        }
        const rounds = [...prep.revisionRounds];
        const idx = roundNo - 1;
        if (!rounds[idx]) return prev;
        const r = rounds[idx];
        const has = r.pastPapers.includes(sessionName);
        rounds[idx] = {
          ...r,
          pastPapers: has ? r.pastPapers.filter((s) => s !== sessionName) : [...r.pastPapers, sessionName],
        };
        return {
          ...prev,
          paperPrep: {...prev.paperPrep, [paperId]: {...prep, revisionRounds: rounds}},
        };
      });
    },
    [state.hapticsEnabled, update]
  );

  const setPastPaperTarget = useCallback(
    (paperId: string, target: number) => {
      update((prev) => {
        const max = Math.max(1, prev.pastPaperSessions.length);
        const clamped = Math.min(Math.max(1, target), max);
        return {
          ...prev,
          paperPrep: {
            ...prev.paperPrep,
            [paperId]: {...prev.paperPrep[paperId], pastPaperTarget: clamped},
          },
        };
      });
    },
    [update]
  );

  const setPaperTargetHours = useCallback(
    (paperId: string, targetHours: number) => {
      update((prev) => ({
        ...prev,
        paperPrep: {
          ...prev.paperPrep,
          [paperId]: {...prev.paperPrep[paperId], targetHours: Math.max(1, targetHours)},
        },
      }));
    },
    [update]
  );

  const setActiveRoundView = useCallback(
    (paperId: string, roundNo: number) => {
      update((prev) => ({
        ...prev,
        paperPrep: {
          ...prev.paperPrep,
          [paperId]: {...prev.paperPrep[paperId], activeRoundView: roundNo},
        },
      }));
    },
    [update]
  );

  const startRevisionRound = useCallback(
    (paperId: string, sourceSessionId?: string) => {
      triggerHaptic(state.hapticsEnabled, [14, 30, 14]);
      update((prev) => {
        const prep = prev.paperPrep[paperId];
        if (!prep) return prev;
        const roundNo = prep.revisionRounds.length + 1;
        const newRound = {
          roundNo,
          startedAt: new Date().toISOString().slice(0, 10),
          sourceSessionId,
          chapters: makeEmptyChapters(paperId),
          pastPapers: [],
        };
        return {
          ...prev,
          paperPrep: {
            ...prev.paperPrep,
            [paperId]: {
              ...prep,
              revisionRounds: [...prep.revisionRounds, newRound],
              activeRoundView: roundNo,
            },
          },
        };
      });
    },
    [state.hapticsEnabled, update]
  );

  const addPastPaperSession = useCallback(
    (label: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      update((prev) => {
        if (prev.pastPaperSessions.includes(trimmed)) return prev;
        return {
          ...prev,
          pastPaperSessions: [trimmed, ...prev.pastPaperSessions],
        };
      });
    },
    [update]
  );

  const removePastPaperSession = useCallback(
    (label: string) => {
      update((prev) => {
        const nextList = prev.pastPaperSessions.filter((s) => s !== label);
        if (nextList.length === 0) return prev;
        const nextPrep: Record<string, PaperPrepState> = {};
        for (const [k, p] of Object.entries(prev.paperPrep)) {
          nextPrep[k] = {
            ...p,
            pastPaperTarget: Math.min(p.pastPaperTarget, nextList.length),
          };
        }
        return {...prev, pastPaperSessions: nextList, paperPrep: nextPrep};
      });
    },
    [update]
  );

  // Session & Grade actions
  const updateUpcomingSessionDate = useCallback(
    (sessionId: string, startDate: string) => {
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === sessionId ? {...s, startDate} : s)),
      }));
    },
    [update]
  );

  const upsertSessionEntry = useCallback(
    (
      sessionId: string,
      paperId: string,
      patch: {
        status?: SessionEntryStatus;
        grade?: ICABGrade;
        provisional?: boolean;
        eligibilityOverrideReason?: string;
        examDate?: string;
        conversionCompleted?: boolean;
      }
    ) => {
      triggerHaptic(state.hapticsEnabled, 12);
      update((prev) => {
        const nextSessions = prev.sessions.map((session) => {
          if (session.id !== sessionId) return session;
          const idx = session.entries.findIndex((e) => e.paperId === paperId);
          if (idx === -1) {
            return {
              ...session,
              entries: [
                ...session.entries,
                {
                  paperId,
                  status: patch.status || (patch.grade ? 'graded' : 'planned'),
                  grade: patch.grade,
                  provisional: patch.provisional,
                  eligibilityOverrideReason: patch.eligibilityOverrideReason,
                  examDate: patch.examDate,
                  conversionCompleted: patch.conversionCompleted,
                  improvementPoints: [],
                  loggedAt: new Date().toISOString().slice(0, 10),
                },
              ],
            };
          }
          const updatedEntries = [...session.entries];
          updatedEntries[idx] = {
            ...updatedEntries[idx],
            ...patch,
            status: patch.status || (patch.grade ? 'graded' : updatedEntries[idx].status),
          };
          return {...session, entries: updatedEntries};
        });

        // If graded C, D, or E, auto-start a fresh revision round if none was started for this session
        let nextPrep = prev.paperPrep;
        if (patch.grade && ['C', 'D', 'E'].includes(patch.grade)) {
          const prep = prev.paperPrep[paperId];
          const alreadyHasRoundForSession = prep?.revisionRounds.some((r) => r.sourceSessionId === sessionId);
          if (prep && !alreadyHasRoundForSession) {
            const roundNo = prep.revisionRounds.length + 1;
            nextPrep = {
              ...prev.paperPrep,
              [paperId]: {
                ...prep,
                revisionRounds: [
                  ...prep.revisionRounds,
                  {
                    roundNo,
                    startedAt: new Date().toISOString().slice(0, 10),
                    sourceSessionId: sessionId,
                    chapters: makeEmptyChapters(paperId),
                    pastPapers: [],
                  },
                ],
              },
            };
          }
        }

        return {...prev, sessions: nextSessions, paperPrep: nextPrep};
      });
    },
    [state.hapticsEnabled, update]
  );

  const removeSessionEntry = useCallback(
    (sessionId: string, paperId: string) => {
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? {...s, entries: s.entries.filter((e) => e.paperId !== paperId)} : s
        ),
      }));
    },
    [update]
  );

  const addExamSession = useCallback(
    (name: string, startDate: string, isUpcoming = false) => {
      const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
      update((prev) => ({
        ...prev,
        sessions: [
          ...prev.sessions,
          {id, name, startDate, isUpcoming, isCompleted: !isUpcoming, entries: []},
        ],
      }));
      return id;
    },
    [update]
  );

  const advanceToNovember2027 = useCallback(() => {
    triggerHaptic(state.hapticsEnabled, [18, 40, 18]);
    update((prev) => {
      const hasNov = prev.sessions.some((s) => s.name === 'November 2027');
      const closed = prev.sessions.map((s) =>
        s.isUpcoming ? {...s, isUpcoming: false, isCompleted: true} : s
      );
      if (hasNov) {
        return {
          ...prev,
          sessions: closed.map((s) =>
            s.name === 'November 2027' ? {...s, isUpcoming: true, isCompleted: false} : s
          ),
        };
      }
      return {
        ...prev,
        sessions: [
          ...closed,
          {
            id: 'nov-2027',
            name: 'November 2027',
            startDate: '2027-11-01',
            isUpcoming: true,
            isCompleted: false,
            entries: [],
          },
        ],
      };
    });
  }, [state.hapticsEnabled, update]);

  // Hall of Shame improvement points
  const addImprovementPoint = useCallback(
    (sessionId: string, paperId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      triggerHaptic(state.hapticsEnabled, 10);
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            entries: s.entries.map((e) =>
              e.paperId === paperId
                ? {
                    ...e,
                    improvementPoints: [
                      ...e.improvementPoints,
                      {
                        id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        text: trimmed,
                        done: false,
                        createdAt: new Date().toISOString().slice(0, 10),
                      },
                    ],
                  }
                : e
            ),
          };
        }),
      }));
    },
    [state.hapticsEnabled, update]
  );

  const toggleImprovementPoint = useCallback(
    (sessionId: string, paperId: string, pointId: string) => {
      triggerHaptic(state.hapticsEnabled, 10);
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            entries: s.entries.map((e) =>
              e.paperId === paperId
                ? {
                    ...e,
                    improvementPoints: e.improvementPoints.map((pt) =>
                      pt.id === pointId ? {...pt, done: !pt.done} : pt
                    ),
                  }
                : e
            ),
          };
        }),
      }));
    },
    [state.hapticsEnabled, update]
  );

  const deleteImprovementPoint = useCallback(
    (sessionId: string, paperId: string, pointId: string) => {
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            entries: s.entries.map((e) =>
              e.paperId === paperId
                ? {...e, improvementPoints: e.improvementPoints.filter((pt) => pt.id !== pointId)}
                : e
            ),
          };
        }),
      }));
    },
    [update]
  );

  // Study logs
  const addStudyLog = useCallback(
    (entry: Omit<StudyLogEntry, 'id' | 'createdAt'>) => {
      triggerHaptic(state.hapticsEnabled, 14);
      update((prev) => ({
        ...prev,
        studyLogs: [
          {
            ...entry,
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.studyLogs,
        ],
      }));
    },
    [state.hapticsEnabled, update]
  );

  const updateStudyLog = useCallback(
    (id: string, patch: Partial<Omit<StudyLogEntry, 'id' | 'createdAt'>>) => {
      update((prev) => ({
        ...prev,
        studyLogs: prev.studyLogs.map((l) => (l.id === id ? {...l, ...patch} : l)),
      }));
    },
    [update]
  );

  const deleteStudyLog = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        studyLogs: prev.studyLogs.filter((l) => l.id !== id),
      }));
    },
    [update]
  );

  // Focus timer (wall-clock safe across app close / refresh)
  const setFocusConfig = useCallback(
    (
      patch: Partial<{
        mode: FocusMode;
        targetMinutes: number;
        paperId: string;
        kind: StudyEntryKind;
        chapterNo?: number;
        chapterPart?: ChapterPart;
        pastPaperSession?: string;
        note: string;
        isBreak: boolean;
      }>
    ) => {
      update((prev) => ({...prev, focusTimer: {...prev.focusTimer, ...patch}}));
    },
    [update]
  );

  const startPauseFocusTimer = useCallback(() => {
    triggerHaptic(state.hapticsEnabled, 16);
    update((prev) => {
      const ft = prev.focusTimer;
      if (ft.running) {
        const extra = ft.startedAt ? Date.now() - ft.startedAt : 0;
        return {
          ...prev,
          focusTimer: {
            ...ft,
            running: false,
            startedAt: null,
            accumulatedMs: ft.accumulatedMs + extra,
          },
        };
      }
      return {
        ...prev,
        focusTimer: {
          ...ft,
          running: true,
          startedAt: Date.now(),
        },
      };
    });
  }, [state.hapticsEnabled, update]);

  const resetFocusTimer = useCallback(() => {
    triggerHaptic(state.hapticsEnabled, 10);
    update((prev) => ({
      ...prev,
      focusTimer: {
        ...prev.focusTimer,
        running: false,
        startedAt: null,
        accumulatedMs: 0,
      },
    }));
  }, [state.hapticsEnabled, update]);

  const saveAndResetFocusTimer = useCallback(() => {
    const ft = state.focusTimer;
    const elapsedMs = ft.accumulatedMs + (ft.running && ft.startedAt ? Date.now() - ft.startedAt : 0);
    const minutes = Math.max(1, Math.round(elapsedMs / 60000));
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    addStudyLog({
      date,
      startTime,
      durationMinutes: minutes,
      paperId: ft.paperId,
      kind: ft.kind,
      chapterNo: ft.kind === 'chapter' ? ft.chapterNo : undefined,
      chapterPart: ft.kind === 'chapter' ? ft.chapterPart : undefined,
      pastPaperSession: ft.kind === 'pastPaper' || ft.kind === 'caseStudy' ? ft.pastPaperSession : undefined,
      note: ft.note || (ft.isBreak ? 'Short break' : `${ft.mode === 'pomodoro' ? 'Pomodoro' : ft.mode === 'deepWork' ? 'Deep work' : 'Focus'} session`),
      source: 'focus',
    });

    resetFocusTimer();
    return minutes;
  }, [state.focusTimer, addStudyLog, resetFocusTimer]);

  // Settings
  const setThemeMode = useCallback((themeMode: ThemeMode) => update((prev) => ({...prev, themeMode})), [update]);
  const setColorPalette = useCallback(
    (colorPalette: ColorPalette) => update((prev) => ({...prev, colorPalette})),
    [update]
  );
  const setHapticsEnabled = useCallback(
    (hapticsEnabled: boolean) => update((prev) => ({...prev, hapticsEnabled})),
    [update]
  );
  const setIconShape = useCallback((iconShape: WidgetIconShape) => update((prev) => ({...prev, iconShape})), [update]);

  const updateReleaseConfig = useCallback(
    (patch: Partial<TrackerState['releaseConfig']>) =>
      update((prev) => ({...prev, releaseConfig: {...prev.releaseConfig, ...patch}})),
    [update]
  );

  const toggleVerificationStep = useCallback(
    (stepId: string) =>
      update((prev) => {
        const exists = prev.verificationChecklist.stepsDone.includes(stepId);
        return {
          ...prev,
          verificationChecklist: {
            stepsDone: exists
              ? prev.verificationChecklist.stepsDone.filter((s) => s !== stepId)
              : [...prev.verificationChecklist.stepsDone, stepId],
          },
        };
      }),
    [update]
  );

  // Import / Export / Reset
  const exportJson = useCallback(() => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ca-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [state]);

  const importJson = useCallback(
    (jsonText: string): {ok: boolean; message: string} => {
      try {
        const parsed = JSON.parse(jsonText);
        const migrated = migrateState(parsed);
        setState(migrated);
        return {ok: true, message: 'Backup imported and migrated cleanly.'};
      } catch {
        return {ok: false, message: 'Invalid backup JSON file.'};
      }
    },
    []
  );

  const resetAllData = useCallback(() => {
    setState(createInitialSeedState());
  }, []);

  return {
    state,
    updateArticleshipDates,
    updatePersonalInfo,
    toggleArticleshipConfirm,
    completeFirstTimeSetup,
    reopenFirstTimeSetup,
    toggleChapterPart,
    togglePastPaper,
    setPastPaperTarget,
    setPaperTargetHours,
    setActiveRoundView,
    startRevisionRound,
    addPastPaperSession,
    removePastPaperSession,
    updateUpcomingSessionDate,
    upsertSessionEntry,
    removeSessionEntry,
    addExamSession,
    advanceToNovember2027,
    addImprovementPoint,
    toggleImprovementPoint,
    deleteImprovementPoint,
    addStudyLog,
    updateStudyLog,
    deleteStudyLog,
    setFocusConfig,
    startPauseFocusTimer,
    resetFocusTimer,
    saveAndResetFocusTimer,
    setThemeMode,
    setColorPalette,
    setHapticsEnabled,
    setIconShape,
    updateReleaseConfig,
    toggleVerificationStep,
    exportJson,
    importJson,
    resetAllData,
  };
}
