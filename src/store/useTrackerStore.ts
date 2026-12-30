import {useCallback, useEffect, useState} from 'react';
import {ICAB_PAPERS, INITIAL_PAST_PAPER_SESSIONS, PAPER_BY_ID} from '../data/icabCurriculum';
import {
  AdditionalMaterial,
  ChapterPart,
  ChapterProgress,
  ColorPalette,
  ExamSessionRecord,
  FocusMode,
  FocusModeClock,
  ICABGrade,
  PaperPrepState,
  SessionEntryStatus,
  SessionPaperEntry,
  StudyEntryKind,
  StudyLogEntry,
  StudyObjectiveItem,
  ThemeMode,
  TrackerState,
} from '../types/icab';
import {parseLocalDate} from '../utils/calculations';

declare global {
  interface Window {
    __caTrackerHandleBack?: () => boolean;
    CATrackerBridge?: {
      isAndroidApp?: () => boolean;
      getSystemInsetsJson?: () => string;
      setSystemBarsAppearance?: (bgHex: string, isLight: boolean) => void;
      getDynamicColorsJson?: () => string;
      haptic?: (kind: 'tap' | 'longPress' | 'confirm' | 'reject') => void;
      is24HourFormat?: () => boolean;
      hasDndPermission?: () => boolean;
      requestDndPermission?: () => void;
      isDndEnabled?: () => boolean;
      setDndEnabled?: (enabled: boolean) => boolean;
      setFocusFullscreenMode?: (enabled: boolean, showOverLockScreen: boolean) => void;
      playCallChannelChime?: () => void;
      canInstallApks?: () => boolean;
      openInstallPermissionSettings?: () => void;
      downloadAndInstallApk?: (apkUrl: string, fileName: string) => void;
      installDownloadedApk?: () => void;
      saveBackupFile?: (filename: string, jsonContent: string) => void;
      syncWidget?: (
        firm: string,
        dates: string,
        daysValue: number,
        daysLabel: string,
        progressPct: number,
        statusText: string,
        elapsedDays: number,
        totalDays: number
      ) => void;
      syncAllWidgets?: (jsonPayload: string) => void;
      getAppVersionName?: () => string;
      getAppVersionCode?: () => number;
      fetchReleaseMetadata?: (repoSlug: string) => void;
      openExternalUrl?: (url: string) => void;
    };
  }
}

const DYNAMIC_VAR_KEYS = [
  '--m3-primary',
  '--m3-on-primary',
  '--m3-primary-container',
  '--m3-on-primary-container',
  '--m3-secondary',
  '--m3-on-secondary',
  '--m3-secondary-container',
  '--m3-on-secondary-container',
  '--m3-tertiary',
  '--m3-on-tertiary',
  '--m3-tertiary-container',
  '--m3-on-tertiary-container',
  '--m3-surface',
  '--m3-surface-dim',
  '--m3-surface-container-lowest',
  '--m3-surface-container-low',
  '--m3-surface-container',
  '--m3-surface-container-high',
  '--m3-surface-container-highest',
  '--m3-on-surface',
  '--m3-on-surface-variant',
  '--m3-outline',
  '--m3-outline-variant',
];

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
  if (lower.includes('cannot recall') || lower.includes('earlier') || lower.includes('unknown')) {
    return '2020-01-01';
  }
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

const STORAGE_KEY = 'ca_tracker_icab_state_v2';
export const CURRENT_SCHEMA_VERSION = 3;

function makeEmptyChapters(paperId: string): Record<number, ChapterProgress> {
  const paper = PAPER_BY_ID[paperId];
  const map: Record<number, ChapterProgress> = {};
  if (!paper) return map;
  for (const ch of paper.chapters) {
    map[ch.no] = {contents: false, interactive: false, selfTest: false};
  }
  return map;
}

/**
 * Clean starting state — never assumes any passed papers, attempts, study progress, or logs.
 */
export function createInitialSeedState(): TrackerState {
  const paperPrep: Record<string, PaperPrepState> = {};

  for (const paper of ICAB_PAPERS) {
    paperPrep[paper.id] = {
      chapters: makeEmptyChapters(paper.id),
      pastPapers: [],
      pastPaperTarget: 10,
      targetHours: 0,
      revisionRounds: [],
      activeRoundView: 0,
    };
  }

  // Fresh installation starts with zero pre-seeded exam sessions
  const sessions: ExamSessionRecord[] = [];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    articleship: {
      startDate: '',
      endDate: '',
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
    studyLogs: [],
    additionalMaterials: [],
    focusTimer: {
      running: false,
      mode: 'deepWork',
      targetMinutes: 50,
      startedAt: null,
      accumulatedMs: 0,
      paperId: '',
      kind: 'chapter',
      chapterNo: 1,
      chapterPart: 'contents',
      objectives: [],
      note: '',
      isBreak: false,
    },
    focusTimers: {
      deepWork: {
        running: false,
        targetMinutes: 50,
        startedAt: null,
        accumulatedMs: 0,
        isBreak: false,
      },
      stopwatch: {
        running: false,
        targetMinutes: 0,
        startedAt: null,
        accumulatedMs: 0,
        isBreak: false,
      },
    },
    studyNotificationsEnabled: true,
    studyDndEnabled: false,
    themeMode: 'system',
    colorPalette: 'ca',
    hapticsEnabled: true,
    iconShape: 'cookie',
    releaseConfig: {
      repoUrl: 'mustarikul/ca-tracker',
      signingSecrets: [],
      currentVersion: '1.0.0',
      autoBackupEnabled: true,
      offlineKeyAcknowledged: false,
    },
    verificationChecklist: {
      stepsDone: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Ensures imported / older-schema backups safely migrate without losing data */
export function migrateState(raw: unknown): TrackerState {
  const base = createInitialSeedState();
  if (!raw || typeof raw !== 'object') return base;
  const wrapped = raw as {data?: unknown; _backupFormat?: string};
  const candidate = (
    wrapped._backupFormat === 'ca-tracker-backup' && wrapped.data && typeof wrapped.data === 'object'
      ? wrapped.data
      : raw
  ) as Partial<TrackerState>;

  const mergedPrep: Record<string, PaperPrepState> = {...base.paperPrep};
  if (candidate.paperPrep && typeof candidate.paperPrep === 'object') {
    for (const paper of ICAB_PAPERS) {
      const incoming = candidate.paperPrep[paper.id];
      if (incoming) {
        mergedPrep[paper.id] = {
          chapters: {...makeEmptyChapters(paper.id), ...(incoming.chapters || {})},
          pastPapers: Array.isArray(incoming.pastPapers) ? incoming.pastPapers : [],
          pastPaperTarget: Number(incoming.pastPaperTarget) || 10,
          targetHours:
            typeof incoming.targetHours === 'number' && incoming.targetHours >= 0
              ? Math.round(incoming.targetHours)
              : 0,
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
    additionalMaterials: Array.isArray(candidate.additionalMaterials)
      ? candidate.additionalMaterials
      : [],
    focusTimer: (() => {
      const legacy = candidate.focusTimer as (typeof base.focusTimer & {mode?: string}) | undefined;
      const normalizedMode: FocusMode =
        legacy?.mode === 'stopwatch' ? 'stopwatch' : 'deepWork';
      return {
        ...base.focusTimer,
        ...(legacy || {}),
        mode: normalizedMode,
        targetMinutes:
          normalizedMode === 'stopwatch'
            ? 0
            : typeof legacy?.targetMinutes === 'number' && legacy.targetMinutes > 0
            ? legacy.targetMinutes
            : 50,
        objectives: Array.isArray(legacy?.objectives) ? legacy.objectives : [],
      };
    })(),
    focusTimers: (() => {
      const legacy = candidate.focusTimer as (typeof base.focusTimer & {mode?: string}) | undefined;
      const incoming = candidate.focusTimers as
        | Partial<Record<string, FocusModeClock>>
        | undefined;
      const seedMode = (mode: FocusMode, defaultTarget: number): FocusModeClock => {
        const fromMap = incoming?.[mode];
        if (fromMap && typeof fromMap === 'object') {
          return {
            running: Boolean(fromMap.running),
            targetMinutes:
              typeof fromMap.targetMinutes === 'number' && fromMap.targetMinutes >= 0
                ? fromMap.targetMinutes
                : defaultTarget,
            startedAt: typeof fromMap.startedAt === 'number' ? fromMap.startedAt : null,
            accumulatedMs: Math.max(0, Number(fromMap.accumulatedMs) || 0),
            isBreak: Boolean(fromMap.isBreak),
          };
        }
        if (
          legacy &&
          (legacy.mode === mode || (mode === 'deepWork' && String(legacy.mode) === 'pomodoro'))
        ) {
          return {
            running: Boolean(legacy.running),
            targetMinutes:
              typeof legacy.targetMinutes === 'number' && legacy.targetMinutes >= 0
                ? legacy.targetMinutes
                : defaultTarget,
            startedAt: typeof legacy.startedAt === 'number' ? legacy.startedAt : null,
            accumulatedMs: Math.max(0, Number(legacy.accumulatedMs) || 0),
            isBreak: Boolean(legacy.isBreak),
          };
        }
        return {...base.focusTimers[mode]};
      };
      return {
        deepWork: seedMode('deepWork', 50),
        stopwatch: seedMode('stopwatch', 0),
      };
    })(),
    studyNotificationsEnabled:
      typeof candidate.studyNotificationsEnabled === 'boolean'
        ? candidate.studyNotificationsEnabled
        : true,
    studyDndEnabled: Boolean(candidate.studyDndEnabled),
    themeMode:
      candidate.themeMode === 'light' ||
      candidate.themeMode === 'dark' ||
      candidate.themeMode === 'system'
        ? candidate.themeMode
        : 'system',
    colorPalette: candidate.colorPalette === 'system' ? 'system' : 'ca',
    hapticsEnabled: true, // Always enabled by default — cannot be disabled
    iconShape: 'cookie',
    releaseConfig: {
      ...base.releaseConfig,
      ...(candidate.releaseConfig || {}),
      repoUrl: 'mustarikul/ca-tracker',
    },
    verificationChecklist: {stepsDone: []},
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

export function triggerHaptic(
  kind: 'tap' | 'longPress' | 'confirm' | 'reject' = 'tap',
  pattern: number | number[] = 14
) {
  try {
    if (typeof window !== 'undefined' && window.CATrackerBridge?.haptic) {
      window.CATrackerBridge.haptic(kind);
      return;
    }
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

  // Apply light/dark theme class + native Material You dynamic wallpaper colors + Android system bar appearance
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = state.themeMode === 'dark' || (state.themeMode === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
      root.setAttribute('data-palette', state.colorPalette);

      // Clear previous dynamic inline overrides
      for (const k of DYNAMIC_VAR_KEYS) {
        root.style.removeProperty(k);
      }

      // If System dynamic color is selected inside Android 12+ APK, pull real wallpaper tonal palette
      if (state.colorPalette === 'system' && window.CATrackerBridge?.getDynamicColorsJson) {
        try {
          const rawJson = window.CATrackerBridge.getDynamicColorsJson();
          if (rawJson) {
            const parsed = JSON.parse(rawJson) as {
              light?: Record<string, string>;
              dark?: Record<string, string>;
            };
            const map = shouldDark ? parsed.dark : parsed.light;
            if (map) {
              for (const [key, val] of Object.entries(map)) {
                if (val) root.style.setProperty(key, val);
              }
            }
          }
        } catch {
          // fallback to CSS [data-palette="system"] tokens
        }
      }

      // Sync Android status bar & navigation bar background and icon contrast
      if (window.CATrackerBridge?.setSystemBarsAppearance) {
        const computed = getComputedStyle(root).getPropertyValue('--m3-surface').trim();
        const fallback = shouldDark ? '#181111' : '#FFF8F7';
        window.CATrackerBridge.setSystemBarsAppearance(computed || fallback, !shouldDark);
      }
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
      triggerHaptic('confirm', 14);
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
        triggerHaptic('reject', [20, 30, 20]);
        return;
      }
      triggerHaptic(confirmed ? 'confirm' : 'tap', confirmed ? [16, 40, 24] : 12);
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
    [state.articleship.endDate, update]
  );

  const updatePersonalInfo = useCallback(
    (
      patch: Partial<
        Pick<TrackerState['articleship'], 'fullName' | 'icabRegNo' | 'firmName' | 'principalName'>
      >
    ) => {
      triggerHaptic('confirm', 12);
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
      triggerHaptic('confirm', [14, 32, 20]);
      update((prev) => {
        const canConfirm = payload.confirmedComplete && hasDateElapsed(payload.endDate);
        const bySession = new Map<string, SessionPaperEntry[]>();

        for (const item of payload.passedPapers) {
          const sName = item.sessionName.trim() || 'Unknown Session';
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

        const passedIds = new Set(payload.passedPapers.map((p) => p.paperId));
        const mergedByName = new Map<string, ExamSessionRecord>();

        // Preserve any existing non-upcoming entries (failed, pending, planned, or already-recorded passes)
        for (const existing of prev.sessions) {
          if (existing.isUpcoming) continue;
          const kept = existing.entries.filter((e) => !passedIds.has(e.paperId));
          if (kept.length > 0) {
            mergedByName.set(existing.name.toLowerCase(), {
              ...existing,
              entries: kept,
            });
          }
        }

        // Merge onboarding passed papers into matching session names (or create new records)
        for (const [name, entries] of bySession.entries()) {
          const key = name.toLowerCase();
          const cur = mergedByName.get(key);
          if (cur) {
            mergedByName.set(key, {
              ...cur,
              entries: [...cur.entries, ...entries],
            });
          } else {
            mergedByName.set(key, {
              id: `onb-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              name,
              startDate: sessionNameToIsoDate(name),
              isUpcoming: false,
              isCompleted: true,
              entries,
            });
          }
        }

        const historySessions = Array.from(mergedByName.values()).sort((a, b) =>
          a.startDate.localeCompare(b.startDate)
        );

        const existingUpcoming = prev.sessions.find((s) => s.isUpcoming);
        const nextSessions = existingUpcoming
          ? [
              ...historySessions,
              {
                ...existingUpcoming,
                entries: existingUpcoming.entries.filter((e) => !passedIds.has(e.paperId)),
              },
            ]
          : historySessions;

        // Also keep any newly entered custom session names in pastPaperSessions
        const mergedPastSessions = Array.from(
          new Set([
            ...prev.pastPaperSessions,
            ...payload.passedPapers
              .map((p) => p.sessionName.trim())
              .filter(
                (n) =>
                  n &&
                  !n.toLowerCase().includes('cannot recall') &&
                  !n.toLowerCase().includes('unknown session') &&
                  !n.toLowerCase().includes('unknown')
              ),
          ])
        );

        return {
          ...prev,
          pastPaperSessions: mergedPastSessions,
          articleship: {
            startDate: payload.startDate,
            endDate: payload.endDate,
            fullName: payload.fullName.trim(),
            icabRegNo: payload.icabRegNo.trim(),
            firmName: payload.firmName.trim(),
            principalName: payload.principalName.trim(),
            confirmedComplete: canConfirm,
            confirmedAt: canConfirm ? new Date().toISOString() : undefined,
            hasCompletedOnboarding: true,
          },
          sessions: nextSessions,
        };
      });
    },
    [update]
  );

  const reopenFirstTimeSetup = useCallback(() => {
    triggerHaptic('tap');
    update((prev) => ({
      ...prev,
      articleship: {...prev.articleship, hasCompletedOnboarding: false},
    }));
  }, [update]);

  // Prep checklist actions
  const toggleChapterPart = useCallback(
    (paperId: string, chapterNo: number, part: ChapterPart, roundNo = 0) => {
      triggerHaptic('tap', 10);
      update((prev) => {
        const prep = prev.paperPrep[paperId];
        if (!prep) return prev;
        if (roundNo === 0) {
          const cur = prep.chapters[chapterNo] || {
            contents: false,
            interactive: false,
            selfTest: false,
          };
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
        const cur = r.chapters[chapterNo] || {
          contents: false,
          interactive: false,
          selfTest: false,
        };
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
    [update]
  );

  const togglePastPaper = useCallback(
    (paperId: string, sessionName: string, roundNo = 0) => {
      triggerHaptic('tap', 12);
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
          pastPapers: has
            ? r.pastPapers.filter((s) => s !== sessionName)
            : [...r.pastPapers, sessionName],
        };
        return {
          ...prev,
          paperPrep: {...prev.paperPrep, [paperId]: {...prep, revisionRounds: rounds}},
        };
      });
    },
    [update]
  );

  const setPastPaperTarget = useCallback(
    (paperId: string, target: number) => {
      triggerHaptic('tap', 8);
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
      triggerHaptic('tap', 8);
      update((prev) => ({
        ...prev,
        paperPrep: {
          ...prev.paperPrep,
          [paperId]: {
            ...prev.paperPrep[paperId],
            targetHours: Math.max(0, Math.min(999, Math.round(targetHours))),
          },
        },
      }));
    },
    [update]
  );

  const setActiveRoundView = useCallback(
    (paperId: string, roundNo: number) => {
      triggerHaptic('tap', 8);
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
      triggerHaptic('confirm', [14, 30, 14]);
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
    [update]
  );

  const deleteRevisionRound = useCallback(
    (paperId: string, roundNo: number) => {
      triggerHaptic('reject', [18, 28, 18]);
      update((prev) => {
        const prep = prev.paperPrep[paperId];
        if (!prep) return prev;
        const remaining = prep.revisionRounds
          .filter((r) => r.roundNo !== roundNo)
          .map((r, idx) => ({...r, roundNo: idx + 1}));
        const nextActive =
          prep.activeRoundView === roundNo
            ? Math.max(0, remaining.length)
            : prep.activeRoundView > roundNo
            ? prep.activeRoundView - 1
            : prep.activeRoundView;
        return {
          ...prev,
          paperPrep: {
            ...prev.paperPrep,
            [paperId]: {
              ...prep,
              revisionRounds: remaining,
              activeRoundView: nextActive,
            },
          },
        };
      });
    },
    [update]
  );

  const addPastPaperSession = useCallback(
    (label: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      triggerHaptic('confirm', 12);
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
      // Built-in ICAB past paper sessions are protected inside PapersScreen
      if (INITIAL_PAST_PAPER_SESSIONS.includes(label)) {
        triggerHaptic('reject', 18);
        return;
      }
      triggerHaptic('tap', 10);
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

  // Universal Session List management (Settings): rename, reorder, and delete with cascade
  const renamePastPaperSession = useCallback(
    (oldLabel: string, newLabel: string): boolean => {
      const trimmed = newLabel.trim();
      if (!trimmed || trimmed === oldLabel) return false;
      let ok = true;
      update((prev) => {
        if (prev.pastPaperSessions.includes(trimmed)) {
          ok = false;
          return prev;
        }
        const nextList = prev.pastPaperSessions.map((s) => (s === oldLabel ? trimmed : s));
        const nextPrep: Record<string, PaperPrepState> = {};
        for (const [k, p] of Object.entries(prev.paperPrep)) {
          nextPrep[k] = {
            ...p,
            pastPapers: p.pastPapers.map((s) => (s === oldLabel ? trimmed : s)),
            revisionRounds: p.revisionRounds.map((r) => ({
              ...r,
              pastPapers: r.pastPapers.map((s) => (s === oldLabel ? trimmed : s)),
            })),
          };
        }
        const nextLogs = prev.studyLogs.map((l) =>
          l.pastPaperSession === oldLabel ? {...l, pastPaperSession: trimmed} : l
        );
        const nextFocus =
          prev.focusTimer.pastPaperSession === oldLabel
            ? {...prev.focusTimer, pastPaperSession: trimmed}
            : prev.focusTimer;
        return {
          ...prev,
          pastPaperSessions: nextList,
          paperPrep: nextPrep,
          studyLogs: nextLogs,
          focusTimer: nextFocus,
        };
      });
      triggerHaptic(ok ? 'confirm' : 'reject', 12);
      return ok;
    },
    [update]
  );

  const reorderPastPaperSession = useCallback(
    (label: string, direction: 'up' | 'down') => {
      triggerHaptic('tap', 8);
      update((prev) => {
        const idx = prev.pastPaperSessions.indexOf(label);
        if (idx === -1) return prev;
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= prev.pastPaperSessions.length) return prev;
        const nextList = [...prev.pastPaperSessions];
        const tmp = nextList[idx];
        nextList[idx] = nextList[swapIdx];
        nextList[swapIdx] = tmp;
        return {...prev, pastPaperSessions: nextList};
      });
    },
    [update]
  );

  const deleteUniversalSession = useCallback(
    (label: string) => {
      triggerHaptic('reject', 16);
      update((prev) => {
        const nextList = prev.pastPaperSessions.filter((s) => s !== label);
        const nextPrep: Record<string, PaperPrepState> = {};
        for (const [k, p] of Object.entries(prev.paperPrep)) {
          nextPrep[k] = {
            ...p,
            pastPaperTarget:
              nextList.length > 0 ? Math.min(p.pastPaperTarget, nextList.length) : p.pastPaperTarget,
          };
        }
        return {...prev, pastPaperSessions: nextList, paperPrep: nextPrep};
      });
    },
    [update]
  );

  // Sync a session's display name if it matches its previous Month/Year (e.g., May 2026 -> May 2027)
  const syncSessionNameForDate = (oldName: string, oldIso: string, newIso: string): string => {
    const oldDate = parseLocalDate(oldIso);
    const newDate = parseLocalDate(newIso);
    const oldYear = String(oldDate.getFullYear());
    const newYear = String(newDate.getFullYear());
    const oldMonthLong = oldDate.toLocaleDateString('en-US', {month: 'long'});
    const newMonthLong = newDate.toLocaleDateString('en-US', {month: 'long'});
    const trimmed = oldName.trim();
    if (trimmed.toLowerCase() === `${oldMonthLong} ${oldYear}`.toLowerCase()) {
      return `${newMonthLong} ${newYear}`;
    }
    if (oldYear !== newYear && new RegExp(`\\b${oldYear}\\b`).test(trimmed)) {
      return trimmed.replace(new RegExp(`\\b${oldYear}\\b`, 'g'), newYear);
    }
    return oldName;
  };

  // Session & Grade actions
  const updateUpcomingSessionDate = useCallback(
    (sessionId: string, startDate: string) => {
      triggerHaptic('tap', 10);
      update((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        const nextName = target
          ? syncSessionNameForDate(target.name, target.startDate, startDate)
          : '';
        let nextPast = prev.pastPaperSessions;
        if (target && nextName && nextName !== target.name) {
          const hasOld = prev.pastPaperSessions.includes(target.name);
          const hasNew = prev.pastPaperSessions.some(
            (n) => n.toLowerCase() === nextName.toLowerCase()
          );
          if (hasOld && !hasNew) {
            nextPast = prev.pastPaperSessions.map((n) => (n === target.name ? nextName : n));
          } else if (!hasNew) {
            nextPast = [nextName, ...prev.pastPaperSessions];
          }
        }
        return {
          ...prev,
          pastPaperSessions: nextPast,
          sessions: prev.sessions
            .map((s) =>
              s.id === sessionId
                ? {
                    ...s,
                    startDate,
                    name: nextName || s.name,
                  }
                : s
            )
            .sort((a, b) => a.startDate.localeCompare(b.startDate)),
        };
      });
    },
    [update]
  );

  const updateExamSession = useCallback(
    (
      sessionId: string,
      patch: {
        name?: string;
        startDate?: string;
        endDate?: string;
        isUpcoming?: boolean;
      }
    ) => {
      triggerHaptic('confirm', 12);
      update((prev) => {
        const makingUpcoming = patch.isUpcoming === true;
        const target = prev.sessions.find((s) => s.id === sessionId);
        const nextTargetDate = patch.startDate ?? target?.startDate ?? '';
        const nextTargetName = target
          ? patch.name !== undefined
            ? patch.name.trim() || target.name
            : patch.startDate
            ? syncSessionNameForDate(target.name, target.startDate, patch.startDate)
            : target.name
          : '';

        let nextPast = prev.pastPaperSessions;
        if (target && nextTargetName) {
          const alreadyExists = nextPast.some(
            (n) => n.toLowerCase() === nextTargetName.toLowerCase()
          );
          if (nextTargetName !== target.name) {
            if (nextPast.includes(target.name) && !alreadyExists) {
              nextPast = nextPast.map((n) => (n === target.name ? nextTargetName : n));
            } else if (!alreadyExists) {
              nextPast = [nextTargetName, ...nextPast];
            }
          } else if (makingUpcoming && !alreadyExists) {
            nextPast = [nextTargetName, ...nextPast];
          }
        }

        return {
          ...prev,
          pastPaperSessions: nextPast,
          sessions: prev.sessions
            .map((s) => {
              if (s.id !== sessionId) {
                return makingUpcoming ? {...s, isUpcoming: false, isCompleted: true} : s;
              }
              const nextUpcoming = patch.isUpcoming !== undefined ? patch.isUpcoming : s.isUpcoming;
              return {
                ...s,
                name: nextTargetName || s.name,
                startDate: nextTargetDate,
                endDate: patch.endDate !== undefined ? patch.endDate || undefined : s.endDate,
                isUpcoming: nextUpcoming,
                isCompleted: !nextUpcoming,
              };
            })
            .sort((a, b) => a.startDate.localeCompare(b.startDate)),
        };
      });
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
        initialImprovementPoints?: string[];
      }
    ) => {
      triggerHaptic('confirm', 12);
      update((prev) => {
        const extraPoints = (patch.initialImprovementPoints || [])
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text, i) => ({
            id: `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            text,
            done: false,
            createdAt: new Date().toISOString().slice(0, 10),
          }));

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
                  improvementPoints: extraPoints,
                  loggedAt: new Date().toISOString().slice(0, 10),
                },
              ],
            };
          }
          const updatedEntries = [...session.entries];
          const existing = updatedEntries[idx];
          const {initialImprovementPoints: _unused, ...cleanPatch} = patch;
          updatedEntries[idx] = {
            ...existing,
            ...cleanPatch,
            status: patch.status || (patch.grade ? 'graded' : existing.status),
            improvementPoints:
              extraPoints.length > 0
                ? [...existing.improvementPoints, ...extraPoints]
                : existing.improvementPoints,
          };
          return {...session, entries: updatedEntries};
        });

        let nextPrep = prev.paperPrep;
        if (patch.grade && ['C', 'D', 'E'].includes(patch.grade)) {
          const prep = prev.paperPrep[paperId];
          const alreadyHasRoundForSession = prep?.revisionRounds.some(
            (r) => r.sourceSessionId === sessionId
          );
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
    [update]
  );

  const removeSessionEntry = useCallback(
    (sessionId: string, paperId: string) => {
      triggerHaptic('tap', 10);
      update((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId
            ? {...s, entries: s.entries.filter((e) => e.paperId !== paperId)}
            : s
        ),
      }));
    },
    [update]
  );

  const addExamSession = useCallback(
    (
      name: string,
      startDate: string,
      isUpcoming = false,
      extras?: {endDate?: string}
    ) => {
      const trimmed = name.trim();
      const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
      triggerHaptic('confirm', 12);
      update((prev) => {
        const nextSessions = isUpcoming
          ? prev.sessions.map((s) => ({...s, isUpcoming: false, isCompleted: true}))
          : prev.sessions;
        const alreadyInUniversal =
          !trimmed ||
          prev.pastPaperSessions.some((s) => s.toLowerCase() === trimmed.toLowerCase());
        const nextPastPaperSessions = alreadyInUniversal
          ? prev.pastPaperSessions
          : [trimmed, ...prev.pastPaperSessions];
        return {
          ...prev,
          pastPaperSessions: nextPastPaperSessions,
          sessions: [
            ...nextSessions,
            {
              id,
              name: trimmed,
              startDate,
              endDate: extras?.endDate || undefined,
              isUpcoming,
              isCompleted: !isUpcoming,
              entries: [],
            },
          ].sort((a, b) => a.startDate.localeCompare(b.startDate)),
        };
      });
      return id;
    },
    [update]
  );

  const setActiveUpcomingSession = useCallback(
    (sessionId: string) => {
      triggerHaptic('confirm', 14);
      update((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        const alreadyInUniversal =
          !target?.name ||
          prev.pastPaperSessions.some((s) => s.toLowerCase() === target.name.toLowerCase());
        return {
          ...prev,
          pastPaperSessions: alreadyInUniversal
            ? prev.pastPaperSessions
            : [target!.name, ...prev.pastPaperSessions],
          sessions: prev.sessions.map((s) => ({
            ...s,
            isUpcoming: s.id === sessionId,
            isCompleted: s.id !== sessionId,
          })),
        };
      });
    },
    [update]
  );

  const advanceToNovember2027 = useCallback(() => {
    triggerHaptic('confirm', [18, 40, 18]);
    update((prev) => {
      const hasNov = prev.sessions.some((s) => s.name === 'November 2027');
      const hasNovUniversal = prev.pastPaperSessions.some(
        (s) => s.toLowerCase() === 'november 2027'
      );
      const nextPast = hasNovUniversal
        ? prev.pastPaperSessions
        : ['November 2027', ...prev.pastPaperSessions];
      const closed = prev.sessions.map((s) =>
        s.isUpcoming ? {...s, isUpcoming: false, isCompleted: true} : s
      );
      if (hasNov) {
        return {
          ...prev,
          pastPaperSessions: nextPast,
          sessions: closed.map((s) =>
            s.name === 'November 2027' ? {...s, isUpcoming: true, isCompleted: false} : s
          ),
        };
      }
      return {
        ...prev,
        pastPaperSessions: nextPast,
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
        ].sort((a, b) => a.startDate.localeCompare(b.startDate)),
      };
    });
  }, [update]);

  // Hall of Shame improvement points
  const addImprovementPoint = useCallback(
    (sessionId: string, paperId: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      triggerHaptic('confirm', 10);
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
    [update]
  );

  const toggleImprovementPoint = useCallback(
    (sessionId: string, paperId: string, pointId: string) => {
      triggerHaptic('tap', 10);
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
    [update]
  );

  const deleteImprovementPoint = useCallback(
    (sessionId: string, paperId: string, pointId: string) => {
      triggerHaptic('tap', 10);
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
      triggerHaptic('confirm', 14);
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
    [update]
  );

  const updateStudyLog = useCallback(
    (id: string, patch: Partial<Omit<StudyLogEntry, 'id' | 'createdAt'>>) => {
      triggerHaptic('confirm', 12);
      update((prev) => ({
        ...prev,
        studyLogs: prev.studyLogs.map((l) => (l.id === id ? {...l, ...patch} : l)),
      }));
    },
    [update]
  );

  const deleteStudyLog = useCallback(
    (id: string) => {
      triggerHaptic('reject', 12);
      update((prev) => ({
        ...prev,
        studyLogs: prev.studyLogs.filter((l) => l.id !== id),
      }));
    },
    [update]
  );

  // Additional study materials (kept separate from base preparation %)
  const addAdditionalMaterial = useCallback(
    (payload: {title: string; paperId?: string; note?: string}) => {
      const title = payload.title.trim();
      if (!title) return '';
      const id = `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const mat: AdditionalMaterial = {
        id,
        title,
        paperId: payload.paperId || undefined,
        note: payload.note?.trim() || undefined,
        completed: false,
        totalMinutes: 0,
        createdAt: new Date().toISOString(),
      };
      triggerHaptic('confirm', 12);
      update((prev) => ({
        ...prev,
        additionalMaterials: [mat, ...prev.additionalMaterials],
      }));
      return id;
    },
    [update]
  );

  const toggleAdditionalMaterial = useCallback(
    (id: string) => {
      triggerHaptic('tap', 10);
      update((prev) => ({
        ...prev,
        additionalMaterials: prev.additionalMaterials.map((m) =>
          m.id === id ? {...m, completed: !m.completed} : m
        ),
      }));
    },
    [update]
  );

  const deleteAdditionalMaterial = useCallback(
    (id: string) => {
      triggerHaptic('reject', 14);
      update((prev) => ({
        ...prev,
        additionalMaterials: prev.additionalMaterials.filter((m) => m.id !== id),
        focusTimer: {
          ...prev.focusTimer,
          objectives: prev.focusTimer.objectives.filter((o) => o.additionalMaterialId !== id),
        },
      }));
    },
    [update]
  );

  // Independent focus timers per mode (wall-clock safe across app close / refresh)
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
        objectives: StudyObjectiveItem[];
        note: string;
        isBreak: boolean;
      }>
    ) => {
      triggerHaptic('tap', 8);
      update((prev) => {
        const nextMode = patch.mode ?? prev.focusTimer.mode;
        const nextModeClock: FocusModeClock = {
          ...prev.focusTimers[nextMode],
          ...(patch.targetMinutes !== undefined ? {targetMinutes: patch.targetMinutes} : {}),
          ...(patch.isBreak !== undefined ? {isBreak: patch.isBreak} : {}),
        };
        const nextTimers: Record<FocusMode, FocusModeClock> = {
          ...prev.focusTimers,
          [nextMode]: nextModeClock,
        };
        return {
          ...prev,
          focusTimers: nextTimers,
          focusTimer: {
            ...prev.focusTimer,
            ...patch,
            mode: nextMode,
            running: nextModeClock.running,
            targetMinutes: nextModeClock.targetMinutes,
            startedAt: nextModeClock.startedAt,
            accumulatedMs: nextModeClock.accumulatedMs,
            isBreak: nextModeClock.isBreak,
          },
        };
      });
    },
    [update]
  );

  const startPauseFocusTimer = useCallback(
    (modeArg?: FocusMode) => {
      triggerHaptic('confirm', 16);
      update((prev) => {
        const targetMode = modeArg ?? prev.focusTimer.mode;
        const clock = prev.focusTimers[targetMode];
        const nextClock: FocusModeClock = clock.running
          ? {
              ...clock,
              running: false,
              startedAt: null,
              accumulatedMs: clock.accumulatedMs + (clock.startedAt ? Date.now() - clock.startedAt : 0),
            }
          : {
              ...clock,
              running: true,
              startedAt: Date.now(),
            };
        const nextTimers = {...prev.focusTimers, [targetMode]: nextClock};
        const shouldMirror = targetMode === prev.focusTimer.mode;
        return {
          ...prev,
          focusTimers: nextTimers,
          focusTimer: shouldMirror
            ? {
                ...prev.focusTimer,
                running: nextClock.running,
                targetMinutes: nextClock.targetMinutes,
                startedAt: nextClock.startedAt,
                accumulatedMs: nextClock.accumulatedMs,
                isBreak: nextClock.isBreak,
              }
            : prev.focusTimer,
        };
      });
    },
    [update]
  );

  const resetFocusTimer = useCallback(
    (modeArg?: FocusMode) => {
      triggerHaptic('tap', 10);
      update((prev) => {
        const targetMode = modeArg ?? prev.focusTimer.mode;
        const nextClock: FocusModeClock = {
          ...prev.focusTimers[targetMode],
          running: false,
          startedAt: null,
          accumulatedMs: 0,
        };
        const nextTimers = {...prev.focusTimers, [targetMode]: nextClock};
        const shouldMirror = targetMode === prev.focusTimer.mode;
        return {
          ...prev,
          focusTimers: nextTimers,
          focusTimer: shouldMirror
            ? {
                ...prev.focusTimer,
                running: false,
                startedAt: null,
                accumulatedMs: 0,
              }
            : prev.focusTimer,
        };
      });
    },
    [update]
  );

  const completeFocusSessionWithObjectives = useCallback(
    (completedIds: string[], noteOverride?: string, modeArg?: FocusMode): number => {
      const ft = state.focusTimer;
      const targetMode = modeArg ?? ft.mode;
      const clock = state.focusTimers[targetMode];
      const elapsedMs =
        clock.accumulatedMs + (clock.running && clock.startedAt ? Date.now() - clock.startedAt : 0);
      const minutes = Math.max(1, Math.round(elapsedMs / 60000));
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const doneSet = new Set(completedIds);

      const finalObjectives: StudyObjectiveItem[] = ft.objectives.map((obj) => ({
        ...obj,
        completed: doneSet.has(obj.id),
      }));

      triggerHaptic('confirm', [16, 28, 16]);
      update((prev) => {
        // 1. Update Paper checklist / past papers for completed base syllabus objectives
        let nextPrep = {...prev.paperPrep};
        const targetPaperId = ft.paperId;
        const prep = nextPrep[targetPaperId];
        const roundNo = prep ? prep.activeRoundView : 0;

        if (prep) {
          let updatedPrep: PaperPrepState = prep;
          const completedChapterParts = finalObjectives.filter(
            (o) =>
              o.completed &&
              o.kind === 'chapterPart' &&
              typeof o.chapterNo === 'number' &&
              o.chapterPart
          );
          const completedPastPapers = finalObjectives.filter(
            (o) => o.completed && o.kind === 'pastPaper' && o.pastPaperSession
          );

          if (completedChapterParts.length > 0 || completedPastPapers.length > 0) {
            if (roundNo === 0) {
              const nextChapters = {...updatedPrep.chapters};
              for (const o of completedChapterParts) {
                const cNo = o.chapterNo!;
                const cur = nextChapters[cNo] || {
                  contents: false,
                  interactive: false,
                  selfTest: false,
                };
                nextChapters[cNo] = {...cur, [o.chapterPart!]: true};
              }
              const nextPP = new Set(updatedPrep.pastPapers);
              for (const o of completedPastPapers) {
                nextPP.add(o.pastPaperSession!);
              }
              updatedPrep = {
                ...updatedPrep,
                chapters: nextChapters,
                pastPapers: Array.from(nextPP),
              };
            } else {
              const rounds = [...updatedPrep.revisionRounds];
              const idx = roundNo - 1;
              if (rounds[idx]) {
                const r = rounds[idx];
                const nextChapters = {...r.chapters};
                for (const o of completedChapterParts) {
                  const cNo = o.chapterNo!;
                  const cur = nextChapters[cNo] || {
                    contents: false,
                    interactive: false,
                    selfTest: false,
                  };
                  nextChapters[cNo] = {...cur, [o.chapterPart!]: true};
                }
                const nextPP = new Set(r.pastPapers);
                for (const o of completedPastPapers) {
                  nextPP.add(o.pastPaperSession!);
                }
                rounds[idx] = {
                  ...r,
                  chapters: nextChapters,
                  pastPapers: Array.from(nextPP),
                };
                updatedPrep = {...updatedPrep, revisionRounds: rounds};
              }
            }
            nextPrep = {...nextPrep, [targetPaperId]: updatedPrep};
          }
        }

        // 2. Update Additional materials (tracked completely separately from base %)
        const addIdsPlanned = new Set(
          finalObjectives
            .filter((o) => o.kind === 'additional' && o.additionalMaterialId)
            .map((o) => o.additionalMaterialId!)
        );
        const addIdsDone = new Set(
          finalObjectives
            .filter((o) => o.completed && o.kind === 'additional' && o.additionalMaterialId)
            .map((o) => o.additionalMaterialId!)
        );
        const minsPerAdd =
          addIdsPlanned.size > 0 ? Math.max(1, Math.round(minutes / addIdsPlanned.size)) : 0;

        const nextAdditional = prev.additionalMaterials.map((m) => {
          if (!addIdsPlanned.has(m.id)) return m;
          return {
            ...m,
            totalMinutes: m.totalMinutes + minsPerAdd,
            completed: addIdsDone.has(m.id) ? true : m.completed,
          };
        });

        // 3. Append connected StudyLogEntry with granular objective outcomes
        const newLog: StudyLogEntry = {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date,
          startTime,
          durationMinutes: minutes,
          paperId: ft.paperId,
          kind: ft.kind,
          chapterNo: ft.kind === 'chapter' ? ft.chapterNo : undefined,
          chapterPart: ft.kind === 'chapter' ? ft.chapterPart : undefined,
          pastPaperSession:
            ft.kind === 'pastPaper' || ft.kind === 'caseStudy' ? ft.pastPaperSession : undefined,
          objectives: finalObjectives.length > 0 ? finalObjectives : undefined,
          sourceRoundNo: roundNo,
          note:
            (noteOverride !== undefined ? noteOverride.trim() : ft.note.trim()) ||
            'Focus session',
          source: 'focus',
          createdAt: new Date().toISOString(),
        };

        const clearedClock: FocusModeClock = {
          ...prev.focusTimers[targetMode],
          running: false,
          startedAt: null,
          accumulatedMs: 0,
        };
        const nextTimers = {...prev.focusTimers, [targetMode]: clearedClock};

        return {
          ...prev,
          paperPrep: nextPrep,
          additionalMaterials: nextAdditional,
          studyLogs: [newLog, ...prev.studyLogs],
          focusTimers: nextTimers,
          focusTimer:
            prev.focusTimer.mode === targetMode
              ? {
                  ...prev.focusTimer,
                  running: false,
                  startedAt: null,
                  accumulatedMs: 0,
                }
              : prev.focusTimer,
        };
      });

      return minutes;
    },
    [state.focusTimer, state.focusTimers, update]
  );

  const saveAndResetFocusTimer = useCallback(() => {
    const doneIds = state.focusTimer.objectives.map((o) => o.id);
    return completeFocusSessionWithObjectives(doneIds);
  }, [state.focusTimer.objectives, completeFocusSessionWithObjectives]);

  const setStudyDndEnabled = useCallback(
    (enabled: boolean) => {
      triggerHaptic('tap', 10);
      update((prev) => ({...prev, studyDndEnabled: enabled}));
    },
    [update]
  );

  // Settings
  const setThemeMode = useCallback(
    (themeMode: ThemeMode) => {
      triggerHaptic('tap', 10);
      update((prev) => ({...prev, themeMode}));
    },
    [update]
  );

  const setColorPalette = useCallback(
    (colorPalette: ColorPalette) => {
      triggerHaptic('tap', 12);
      update((prev) => ({...prev, colorPalette}));
    },
    [update]
  );

  const updateReleaseConfig = useCallback(
    (patch: Partial<TrackerState['releaseConfig']>) =>
      update((prev) => ({...prev, releaseConfig: {...prev.releaseConfig, ...patch}})),
    [update]
  );

  // Structured Local Backup Export / Import (captures 100% of app data)
  const exportJson = useCallback(() => {
    const filename = `ca-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const envelope = {
      _backupFormat: 'ca-tracker-backup',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      summary: {
        sessionsCount: state.sessions.length,
        studyLogsCount: state.studyLogs.length,
        additionalMaterialsCount: state.additionalMaterials.length,
      },
      data: state,
    };
    const payload = JSON.stringify(envelope, null, 2);
    if (window.CATrackerBridge?.saveBackupFile) {
      window.CATrackerBridge.saveBackupFile(filename, payload);
      return;
    }
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    window.dispatchEvent(
      new CustomEvent('catracker-backup-saved', {detail: {ok: true, filename}})
    );
  }, [state]);

  const importJson = useCallback((jsonText: string): {ok: boolean; message: string} => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object') {
        triggerHaptic('reject', 20);
        return {ok: false, message: 'Backup file is empty or unreadable.'};
      }
      const migrated = migrateState(parsed);
      setState(migrated);
      triggerHaptic('confirm', 16);
      return {
        ok: true,
        message: `Restored ${migrated.sessions.length} session(s), ${migrated.studyLogs.length} study log(s), and ${migrated.additionalMaterials.length} extra material(s).`,
      };
    } catch {
      triggerHaptic('reject', 20);
      return {ok: false, message: 'Invalid backup JSON file.'};
    }
  }, []);

  const resetAllData = useCallback(() => {
    triggerHaptic('reject', [20, 30, 20]);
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
    deleteRevisionRound,
    addPastPaperSession,
    removePastPaperSession,
    renamePastPaperSession,
    reorderPastPaperSession,
    deleteUniversalSession,
    updateUpcomingSessionDate,
    updateExamSession,
    upsertSessionEntry,
    removeSessionEntry,
    addExamSession,
    setActiveUpcomingSession,
    advanceToNovember2027,
    addImprovementPoint,
    toggleImprovementPoint,
    deleteImprovementPoint,
    addStudyLog,
    updateStudyLog,
    deleteStudyLog,
    addAdditionalMaterial,
    toggleAdditionalMaterial,
    deleteAdditionalMaterial,
    setFocusConfig,
    startPauseFocusTimer,
    resetFocusTimer,
    saveAndResetFocusTimer,
    completeFocusSessionWithObjectives,
    setStudyDndEnabled,
    setThemeMode,
    setColorPalette,
    updateReleaseConfig,
    exportJson,
    importJson,
    resetAllData,
  };
}
