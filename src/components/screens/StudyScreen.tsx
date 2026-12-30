import {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookMarked,
  Check,
  CheckCircle2,
  Circle,
  Flame,
  Layers,
  Lock,
  LockOpen,
  Maximize2,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {triggerHaptic} from '../../utils/haptics';
import {
  ChapterPart,
  FocusMode,
  StudyEntryKind,
  StudyLogEntry,
  StudyObjectiveItem,
  TrackerState,
} from '../../types/icab';
import {
  computePaperStatuses,
  formatClock,
  formatDisplayDate,
  formatDurationCompact,
  todayISO,
} from '../../utils/calculations';
import {
  ExpressiveProgress,
  M3SegmentedTabs,
  PhoneBottomSheet,
} from '../m3/M3Controls';
import {
  FullscreenFocusOverlay,
  MorphOriginRect,
  STOPWATCH_BLOCK_MS,
} from './FullscreenFocusOverlay';
import {formatSystemTime, getSystemIs24Hour} from '../../utils/timeFormat';
import {playGentleCompletionChime} from '../../utils/sound';
import {SessionCompleteModal} from '../m3/SessionCompleteModal';
import {
  M3DatePickerSheet,
  M3DurationPickerSheet,
  M3TimePickerSheet,
} from '../m3/M3DateTimePickers';
import {
  M3ConfirmDialog,
  M3PickerField,
  M3SelectOption,
  M3SelectSheet,
} from '../m3/M3Pickers';
import {M3TargetHoursSheet} from '../m3/M3TargetHoursSheet';
import {M3EmptyState} from '../m3/M3EmptyState';
import {StudyRhythmCard} from '../m3/StudyRhythmCard';

interface StudyScreenProps {
  state: TrackerState;
  onSetFocusConfig: (patch: {
    mode?: FocusMode;
    targetMinutes?: number;
    paperId?: string;
    kind?: StudyEntryKind;
    chapterNo?: number;
    chapterPart?: ChapterPart;
    pastPaperSession?: string;
    objectives?: StudyObjectiveItem[];
    note?: string;
    isBreak?: boolean;
  }) => void;
  onStartPause: (mode?: FocusMode) => void;
  onReset: (mode?: FocusMode) => void;
  onCompleteFocusWithObjectives: (
    completedIds: string[],
    noteOverride?: string,
    mode?: FocusMode
  ) => number;
  onSetStudyDndEnabled: (enabled: boolean) => void;
  onAddLog: (entry: Omit<StudyLogEntry, 'id' | 'createdAt'>) => void;
  onUpdateLog: (id: string, patch: Partial<Omit<StudyLogEntry, 'id' | 'createdAt'>>) => void;
  onDeleteLog: (id: string) => void;
  onAddAdditionalMaterial: (payload: {title: string; paperId?: string; note?: string}) => string;
  onToggleAdditionalMaterial: (id: string) => void;
  onDeleteAdditionalMaterial: (id: string) => void;
  onAddPastPaperSession: (label: string) => void;
  onSetTargetHours: (paperId: string, hours: number) => void;
}

const PRESET_TARGETS = [15, 25, 45, 60];

const CHAPTER_PART_LABEL: Record<ChapterPart, string> = {
  contents: 'Contents',
  interactive: 'Interactive Questions',
  selfTest: 'Self-Test',
};

const CHAPTER_PART_SHORT: Record<ChapterPart, string> = {
  contents: 'Contents',
  interactive: 'IQ',
  selfTest: 'Self-Test',
};

const KIND_LABEL: Record<StudyEntryKind, string> = {
  chapter: 'Chapter study',
  pastPaper: 'Past paper',
  caseStudy: 'Case study',
  additional: 'Additional material',
  general: 'General study',
};

const ALL_PARTS: ChapterPart[] = ['contents', 'interactive', 'selfTest'];

type LogPickerTarget = null | 'paper' | 'kind' | 'part' | 'session' | 'chapter';

function isWithinLast7Days(isoDate: string): boolean {
  const target = new Date(`${isoDate}T00:00:00`).getTime();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = (todayStart - target) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays < 7;
}

export function StudyScreen({
  state,
  onSetFocusConfig,
  onStartPause,
  onReset,
  onCompleteFocusWithObjectives,
  onSetStudyDndEnabled,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onAddAdditionalMaterial,
  onToggleAdditionalMaterial,
  onDeleteAdditionalMaterial,
  onAddPastPaperSession,
  onSetTargetHours,
}: StudyScreenProps) {
  const [subTab, setSubTab] = useState<'focus' | 'logs'>('focus');
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const autoPromptedRef = useRef<Record<FocusMode, boolean>>({
    deepWork: false,
    stopwatch: false,
  });

  // Full-screen morph origin, Android clock format, DND access & default-ON lock-screen overlay
  const isNativeAndroid =
    typeof window !== 'undefined' && Boolean(window.CATrackerBridge?.isAndroidApp?.());
  const timerCardRef = useRef<HTMLDivElement | null>(null);
  const [morphOrigin, setMorphOrigin] = useState<MorphOriginRect | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [showOverLockScreen, setShowOverLockScreen] = useState(true);
  const [prefer24h, setPrefer24h] = useState<boolean | undefined>(() => getSystemIs24Hour());
  const [dndGranted, setDndGranted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.CATrackerBridge?.hasDndPermission?.());
  });

  // Celebratory Deep Flow completion modal
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [celebrateMins, setCelebrateMins] = useState(0);

  // Pickers & sheets for Objective Builder
  const [focusDurOpen, setFocusDurOpen] = useState(false);
  const [paperPickerOpen, setPaperPickerOpen] = useState(false);
  const [chapterObjSheetOpen, setChapterObjSheetOpen] = useState(false);
  const [pastPaperObjSheetOpen, setPastPaperObjSheetOpen] = useState(false);
  const [additionalObjSheetOpen, setAdditionalObjSheetOpen] = useState(false);
  const [newPastSittingInput, setNewPastSittingInput] = useState('');
  const [addPastSittingOpen, setAddPastSittingOpen] = useState(false);
  const [targetHoursPaperId, setTargetHoursPaperId] = useState<string | null>(null);

  // Wrap-up completion sheet when session finishes
  const [wrapOpen, setWrapOpen] = useState(false);
  const [wrapCheckedIds, setWrapCheckedIds] = useState<string[]>([]);
  const [wrapNote, setWrapNote] = useState('');

  // Paper-linked Extra material creation
  const [newMatOpen, setNewMatOpen] = useState(false);
  const [newMatTitle, setNewMatTitle] = useState('');
  const [newMatNote, setNewMatNote] = useState('');

  // Manual log / edit sheet
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState(todayISO());
  const [draftTime, setDraftTime] = useState('08:00');
  const [draftDuration, setDraftDuration] = useState(60);
  const [draftPaperId, setDraftPaperId] = useState(state.focusTimer.paperId || '');
  const [draftKind, setDraftKind] = useState<StudyEntryKind>('chapter');
  const [draftChapterNo, setDraftChapterNo] = useState<number>(1);
  const [draftPart, setDraftPart] = useState<ChapterPart>('contents');
  const [draftPastSession, setDraftPastSession] = useState(
    state.pastPaperSessions[0] || ''
  );
  const [draftNote, setDraftNote] = useState('');
  const [logPicker, setLogPicker] = useState<LogPickerTarget>(null);

  const [pickingLogDate, setPickingLogDate] = useState(false);
  const [pickingLogTime, setPickingLogTime] = useState(false);
  const [pickingLogDuration, setPickingLogDuration] = useState(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2400);
  };

  const anyTimerRunning = Boolean(
    state.focusTimers?.deepWork?.running ||
      state.focusTimers?.stopwatch?.running ||
      state.focusTimer.running
  );

  const activeClockForTick =
    state.focusTimers?.[state.focusTimer.mode] || state.focusTimer;
  const activeTickRunning = activeClockForTick.running && Boolean(activeClockForTick.startedAt);
  const activeTickStartedAt = activeClockForTick.startedAt;
  const activeTickAccumulated = activeClockForTick.accumulatedMs;
  const activeTickIsCountdown = state.focusTimer.mode === 'deepWork';

  useEffect(() => {
    if (!anyTimerRunning) return;
    let timeoutId: number | null = null;
    let cancelled = false;

    const scheduleNextSecond = () => {
      if (cancelled) return;
      const now = Date.now();
      setTickNow(now);

      // Compute exact millisecond wait until the next whole-second visual digit flip
      let waitMs = 1000 - (now % 1000);
      if (activeTickRunning && activeTickStartedAt) {
        const elapsed = activeTickAccumulated + Math.max(0, now - activeTickStartedAt);
        const mod = elapsed % 1000;
        if (activeTickIsCountdown) {
          // formatClock uses Math.floor(remainingMs / 1000): flips when elapsed crosses next multiple of 1000
          waitMs = 1000 - mod;
        } else {
          waitMs = 1000 - mod;
        }
      }
      // +6ms safety pad guarantees Date.now() is cleanly past the integer boundary (no double/early flips)
      const clampedDelay = Math.max(120, Math.min(1050, Math.round(waitMs) + 6));
      timeoutId = window.setTimeout(scheduleNextSecond, clampedDelay);
    };

    const handleVisibility = () => {
      if (!document.hidden && !cancelled) {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        scheduleNextSecond();
      }
    };

    scheduleNextSecond();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [anyTimerRunning, activeTickRunning, activeTickStartedAt, activeTickAccumulated, activeTickIsCountdown]);

  // Sync Android 12h / 24h clock format and DND permission state on resume
  useEffect(() => {
    const syncFormat = (ev?: Event) => {
      const detail = (
        ev as CustomEvent<{is24Hour?: boolean; dndGranted?: boolean}> | undefined
      )?.detail;
      if (typeof detail?.is24Hour === 'boolean') {
        setPrefer24h(detail.is24Hour);
      } else {
        setPrefer24h(getSystemIs24Hour());
      }
      if (typeof detail?.dndGranted === 'boolean') {
        setDndGranted(detail.dndGranted);
      } else if (window.CATrackerBridge?.hasDndPermission) {
        setDndGranted(Boolean(window.CATrackerBridge.hasDndPermission()));
      }
    };
    window.addEventListener('catracker-system-format', syncFormat);
    window.addEventListener('focus', syncFormat);
    return () => {
      window.removeEventListener('catracker-system-format', syncFormat);
      window.removeEventListener('focus', syncFormat);
    };
  }, []);

  const captureTimerRect = (): MorphOriginRect | null => {
    const el = timerCardRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {top: r.top, left: r.left, width: r.width, height: r.height, radius: 32};
  };

  const ft = state.focusTimer;
  const modeClock = state.focusTimers?.[ft.mode] || {
    running: ft.running,
    targetMinutes: ft.targetMinutes,
    startedAt: ft.startedAt,
    accumulatedMs: ft.accumulatedMs,
    isBreak: ft.isBreak,
  };
  const elapsedMs =
    modeClock.accumulatedMs +
    (modeClock.running && modeClock.startedAt ? Math.max(0, tickNow - modeClock.startedAt) : 0);
  const targetMs = modeClock.targetMinutes * 60 * 1000;
  const displayMs = ft.mode === 'stopwatch' ? elapsedMs : Math.max(0, targetMs - elapsedMs);
  const focusProgress =
    ft.mode === 'stopwatch'
      ? ((elapsedMs % STOPWATCH_BLOCK_MS) / STOPWATCH_BLOCK_MS) * 100
      : Math.min(100, (elapsedMs / Math.max(1, targetMs)) * 100);
  const stopwatchCompletedBlocks = Math.floor(elapsedMs / STOPWATCH_BLOCK_MS);
  const stopwatchBlockNumber = stopwatchCompletedBlocks + 1;
  const stopwatchMinsInBlock = Math.floor((elapsedMs % STOPWATCH_BLOCK_MS) / 60000);
  const etaTimeLabel =
    ft.mode === 'deepWork' && modeClock.running && displayMs > 0
      ? formatSystemTime(new Date(tickNow + displayMs), prefer24h)
      : null;
  const stopwatchStartedLabel =
    ft.mode === 'stopwatch' && modeClock.running && modeClock.startedAt
      ? formatSystemTime(new Date(modeClock.startedAt - modeClock.accumulatedMs), prefer24h)
      : null;

  const statuses = useMemo(() => computePaperStatuses(state.sessions), [state.sessions]);
  const studyablePapers = useMemo(
    () => ICAB_PAPERS.filter((p) => !p.studyComingSoon),
    []
  );
  const availableStudyPapers = useMemo(
    () => studyablePapers.filter((p) => !statuses[p.id]?.isPassed),
    [studyablePapers, statuses]
  );
  const activeFocusPaper =
    availableStudyPapers.find((p) => p.id === ft.paperId) || availableStudyPapers[0] || null;
  const draftPaper =
    PAPER_BY_ID[draftPaperId] || availableStudyPapers[0] || studyablePapers[0];
  const activePaperPrep = activeFocusPaper ? state.paperPrep[activeFocusPaper.id] : undefined;
  const activeRoundNo = activePaperPrep ? activePaperPrep.activeRoundView : 0;

  // Automatically move away from a paper once it is marked passed/completed
  useEffect(() => {
    if (availableStudyPapers.length === 0) return;
    if (!availableStudyPapers.some((p) => p.id === ft.paperId)) {
      const next = availableStudyPapers[0];
      onSetFocusConfig({
        paperId: next.id,
        kind: next.caseStudyOnly ? 'caseStudy' : 'chapter',
        objectives: [],
      });
    }
  }, [availableStudyPapers, ft.paperId, onSetFocusConfig]);

  const activePaperExtras = useMemo(
    () =>
      activeFocusPaper
        ? state.additionalMaterials.filter((m) => m.paperId === activeFocusPaper.id)
        : [],
    [state.additionalMaterials, activeFocusPaper]
  );
  const activeChaptersState = useMemo(() => {
    if (!activePaperPrep) return {};
    if (activeRoundNo > 0 && activePaperPrep.revisionRounds[activeRoundNo - 1]) {
      return activePaperPrep.revisionRounds[activeRoundNo - 1].chapters;
    }
    return activePaperPrep.chapters;
  }, [activePaperPrep, activeRoundNo]);
  const activePastPapersDone = useMemo(() => {
    if (!activePaperPrep) return new Set<string>();
    if (activeRoundNo > 0 && activePaperPrep.revisionRounds[activeRoundNo - 1]) {
      return new Set(activePaperPrep.revisionRounds[activeRoundNo - 1].pastPapers);
    }
    return new Set(activePaperPrep.pastPapers);
  }, [activePaperPrep, activeRoundNo]);

  // Trigger gentle chime + M3 Expressive celebration when Deep Flow hits 00:00
  useEffect(() => {
    if (ft.mode === 'stopwatch') {
      autoPromptedRef.current.stopwatch = false;
      return;
    }
    if (
      modeClock.running &&
      elapsedMs >= targetMs &&
      targetMs > 0 &&
      !autoPromptedRef.current[ft.mode]
    ) {
      autoPromptedRef.current[ft.mode] = true;
      onStartPause(ft.mode); // pause only this mode at 0
      window.CATrackerBridge?.setDndEnabled?.(false);
      playGentleCompletionChime();
      triggerHaptic('confirm', 18);
      setCelebrateMins(Math.max(1, Math.round(targetMs / 60000)));
      setCelebrateOpen(true);
    }
  }, [ft.mode, modeClock.running, elapsedMs, targetMs, onStartPause]);

  // Reset per-mode autoPrompt guard when that mode resets
  useEffect(() => {
    if (elapsedMs === 0) {
      autoPromptedRef.current[ft.mode] = false;
    }
  }, [elapsedMs, ft.mode]);

  // Sync immersive full-screen + default-ON lock-screen overlay mode to native Android
  useEffect(() => {
    window.CATrackerBridge?.setFocusFullscreenMode?.(fullscreenOpen, showOverLockScreen);
    return () => {
      if (fullscreenOpen) {
        window.CATrackerBridge?.setFocusFullscreenMode?.(false, false);
      }
    };
  }, [fullscreenOpen, showOverLockScreen]);

  const quietMode = Boolean(state.studyDndEnabled);
  const dndNeedsAccess = isNativeAndroid && !dndGranted;
  const modeLabel = ft.mode === 'deepWork' ? 'Deep Flow' : 'Stopwatch';

  // Link Quiet Mode to real Android Do Not Disturb strictly while a timer is running
  useEffect(() => {
    if (!isNativeAndroid || !dndGranted || !window.CATrackerBridge?.setDndEnabled) return;
    const shouldEnable = quietMode && anyTimerRunning;
    window.CATrackerBridge.setDndEnabled(shouldEnable);
  }, [quietMode, anyTimerRunning, isNativeAndroid, dndGranted]);

  const handleToggleQuietMode = () => {
    const next = !quietMode;
    onSetStudyDndEnabled(next);
    if (isNativeAndroid && dndGranted) {
      // Turning off always stops system DND immediately, even if paused or reopened after closing
      window.CATrackerBridge?.setDndEnabled?.(next ? anyTimerRunning : false);
    }
  };

  const handleRequestDndAccess = () => {
    triggerHaptic('tap', 8);
    window.CATrackerBridge?.requestDndPermission?.();
  };

  const handleToggleLockScreen = () => {
    triggerHaptic('tap', 8);
    setShowOverLockScreen((prev) => !prev);
  };

  const handleOpenFullscreen = () => {
    triggerHaptic('confirm', 10);
    setMorphOrigin(captureTimerRect());
    setFullscreenOpen(true);
  };

  const handleOpenWrapSheet = () => {
    if (modeClock.running) {
      onStartPause(ft.mode); // pause only the active mode while reviewing objectives
    }
    setWrapCheckedIds([]); // Intentionally start unchecked so user confirms what they truly completed
    setWrapNote(ft.note || '');
    setWrapOpen(true);
  };

  const handleConfirmWrap = () => {
    const mins = onCompleteFocusWithObjectives(wrapCheckedIds, wrapNote, ft.mode);
    const doneCount = wrapCheckedIds.length;
    setWrapOpen(false);
    showToast(
      doneCount > 0
        ? `Logged ${mins}m & marked ${doneCount} item${doneCount > 1 ? 's' : ''} done`
        : `Logged ${mins}m study session`
    );
  };

  const handleResetTimer = () => {
    autoPromptedRef.current[ft.mode] = false;
    onReset(ft.mode);
  };

  // Objective helpers (scoped to activeFocusPaper; chapters, past papers, and extra can be combined)
  const toggleChapterPartObjective = (chapterNo: number, part: ChapterPart) => {
    if (!activeFocusPaper) return;
    const id = `ch-${activeFocusPaper.id}-${chapterNo}-${part}`;
    const exists = ft.objectives.some((o) => o.id === id);
    if (exists) {
      onSetFocusConfig({objectives: ft.objectives.filter((o) => o.id !== id)});
    } else {
      const next: StudyObjectiveItem = {
        id,
        kind: 'chapterPart',
        paperId: activeFocusPaper.id,
        chapterNo,
        chapterPart: part,
        label: `Ch ${chapterNo} · ${CHAPTER_PART_SHORT[part]}`,
      };
      onSetFocusConfig({
        kind: 'chapter',
        objectives: [...ft.objectives, next],
      });
    }
  };

  const toggleAllPartsOfChapter = (chapterNo: number) => {
    if (!activeFocusPaper) return;
    const ids = ALL_PARTS.map((p) => `ch-${activeFocusPaper.id}-${chapterNo}-${p}`);
    const allSelected = ids.every((id) => ft.objectives.some((o) => o.id === id));
    if (allSelected) {
      onSetFocusConfig({objectives: ft.objectives.filter((o) => !ids.includes(o.id))});
      return;
    }
    const existing = ft.objectives.filter((o) => !ids.includes(o.id));
    const added: StudyObjectiveItem[] = ALL_PARTS.map((part) => ({
      id: `ch-${activeFocusPaper.id}-${chapterNo}-${part}`,
      kind: 'chapterPart',
      paperId: activeFocusPaper.id,
      chapterNo,
      chapterPart: part,
      label: `Ch ${chapterNo} · ${CHAPTER_PART_SHORT[part]}`,
    }));
    onSetFocusConfig({kind: 'chapter', objectives: [...existing, ...added]});
  };

  const togglePastPaperObjective = (sessionName: string) => {
    if (!activeFocusPaper) return;
    const id = `pp-${activeFocusPaper.id}-${sessionName}`;
    const exists = ft.objectives.some((o) => o.id === id);
    if (exists) {
      onSetFocusConfig({objectives: ft.objectives.filter((o) => o.id !== id)});
    } else {
      const next: StudyObjectiveItem = {
        id,
        kind: 'pastPaper',
        paperId: activeFocusPaper.id,
        pastPaperSession: sessionName,
        label: `${activeFocusPaper.caseStudyOnly ? 'Case' : 'Past'} · ${sessionName}`,
      };
      onSetFocusConfig({
        kind: activeFocusPaper.caseStudyOnly ? 'caseStudy' : 'pastPaper',
        objectives: [...ft.objectives, next],
      });
    }
  };

  const toggleAdditionalObjective = (matId: string, title: string) => {
    if (!activeFocusPaper) return;
    const id = `add-${matId}`;
    const exists = ft.objectives.some((o) => o.id === id);
    if (exists) {
      onSetFocusConfig({objectives: ft.objectives.filter((o) => o.id !== id)});
    } else {
      const next: StudyObjectiveItem = {
        id,
        kind: 'additional',
        paperId: activeFocusPaper.id,
        additionalMaterialId: matId,
        label: `Extra · ${title}`,
      };
      onSetFocusConfig({
        objectives: [...ft.objectives, next],
      });
    }
  };

  const removeObjective = (id: string) => {
    onSetFocusConfig({objectives: ft.objectives.filter((o) => o.id !== id)});
  };

  // Summary stats for Logs tab
  const todayStr = todayISO();
  const studyStats = useMemo(() => {
    const todayMins = state.studyLogs
      .filter((l) => l.date === todayStr)
      .reduce((sum, l) => sum + l.durationMinutes, 0);
    const weekMins = state.studyLogs
      .filter((l) => isWithinLast7Days(l.date))
      .reduce((sum, l) => sum + l.durationMinutes, 0);
    const totalMins = state.studyLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
    return {todayMins, weekMins, totalMins};
  }, [state.studyLogs, todayStr]);

  // Search & paper filter state for Logs tab
  const [logSearch, setLogSearch] = useState('');
  const [logPaperFilter, setLogPaperFilter] = useState<string>('all');

  const loggedPaperChips = useMemo(() => {
    const ids = new Set<string>();
    for (const log of state.studyLogs) ids.add(log.paperId);
    return Array.from(ids)
      .map((id) => ({id, label: PAPER_BY_ID[id]?.shortName || id}))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [state.studyLogs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return state.studyLogs.filter((log) => {
      if (logPaperFilter !== 'all' && log.paperId !== logPaperFilter) return false;
      if (!q) return true;
      const paper = PAPER_BY_ID[log.paperId];
      const hay = [
        paper?.name || '',
        paper?.shortName || '',
        log.note || '',
        log.pastPaperSession || '',
        log.chapterNo ? `ch ${log.chapterNo} chapter ${log.chapterNo}` : '',
        log.date,
        ...(log.objectives?.map((o) => o.label) || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [state.studyLogs, logSearch, logPaperFilter]);

  const upcoming = state.sessions.find((s) => s.isUpcoming);

  // Picker options for sheets (excludes already passed/completed papers)
  const paperOptions: M3SelectOption[] = useMemo(
    () =>
      availableStudyPapers.map((p) => ({
        value: p.id,
        label: p.name,
        subtitle: `${p.level} level · ${p.code}`,
        meta: p.caseStudyOnly ? 'Cases' : `${p.chapters.length} ch`,
      })),
    [availableStudyPapers]
  );

  const logKindOptions: M3SelectOption<StudyEntryKind>[] = [
    {value: 'chapter', label: 'Chapter study', subtitle: 'Study manual chapter'},
    {value: 'pastPaper', label: 'Past paper', subtitle: 'Full exam question paper'},
    {value: 'caseStudy', label: 'Case study', subtitle: 'Advanced case study practice'},
  ];

  const partOptions: M3SelectOption<ChapterPart>[] = [
    {value: 'contents', label: 'Contents', subtitle: 'Core reading & concepts'},
    {value: 'interactive', label: 'Interactive Questions', subtitle: 'Worked examples & practice'},
    {value: 'selfTest', label: 'Self-Test', subtitle: 'End-of-chapter check'},
  ];

  const sessionOptions: M3SelectOption[] = useMemo(
    () => state.pastPaperSessions.map((s) => ({value: s, label: s})),
    [state.pastPaperSessions]
  );

  const draftChapterOptions: M3SelectOption[] = useMemo(
    () =>
      draftPaper.chapters.map((ch) => ({
        value: String(ch.no),
        label: `Chapter ${ch.no}`,
        subtitle: ch.title,
      })),
    [draftPaper]
  );

  const openNewManualLog = () => {
    if (availableStudyPapers.length === 0) {
      showToast('All papers are completed!');
      return;
    }
    const defaultPaper =
      availableStudyPapers.find((p) => p.id === ft.paperId) || availableStudyPapers[0];
    setEditingLogId(null);
    setDraftDate(todayISO());
    setDraftTime('08:00');
    setDraftDuration(60);
    setDraftPaperId(defaultPaper.id);
    setDraftKind(defaultPaper.caseStudyOnly ? 'caseStudy' : 'chapter');
    setDraftChapterNo(1);
    setDraftPart('contents');
    setDraftPastSession(state.pastPaperSessions[0] || '');
    setDraftNote('');
    setLogSheetOpen(true);
  };

  const openEditLog = (log: StudyLogEntry) => {
    setEditingLogId(log.id);
    setDraftDate(log.date);
    setDraftTime(log.startTime);
    setDraftDuration(log.durationMinutes);
    setDraftPaperId(log.paperId);
    setDraftKind(log.kind);
    setDraftChapterNo(log.chapterNo || 1);
    setDraftPart(log.chapterPart || 'contents');
    setDraftPastSession(log.pastPaperSession || state.pastPaperSessions[0] || '');
    setDraftNote(log.note || '');
    setLogSheetOpen(true);
  };

  const submitManualLog = () => {
    const payload: Omit<StudyLogEntry, 'id' | 'createdAt'> = {
      date: draftDate,
      startTime: draftTime,
      durationMinutes: draftDuration,
      paperId: draftPaperId,
      kind: draftKind,
      chapterNo: draftKind === 'chapter' ? draftChapterNo : undefined,
      chapterPart: draftKind === 'chapter' ? draftPart : undefined,
      pastPaperSession:
        draftKind === 'pastPaper' || draftKind === 'caseStudy' ? draftPastSession : undefined,
      note: draftNote.trim() || undefined,
      source: editingLogId
        ? state.studyLogs.find((l) => l.id === editingLogId)?.source || 'manual'
        : 'manual',
    };
    if (editingLogId) {
      onUpdateLog(editingLogId, payload);
    } else {
      onAddLog(payload);
    }
    setLogSheetOpen(false);
  };

  const handleSaveNewMaterial = () => {
    if (!newMatTitle.trim() || !activeFocusPaper) return;
    const title = newMatTitle.trim();
    const createdId = onAddAdditionalMaterial({
      title,
      paperId: activeFocusPaper.id,
      note: newMatNote.trim() || undefined,
    });
    if (createdId) {
      onSetFocusConfig({
        objectives: [
          ...ft.objectives,
          {
            id: `add-${createdId}`,
            kind: 'additional',
            paperId: activeFocusPaper.id,
            additionalMaterialId: createdId,
            label: `Extra · ${title}`,
          },
        ],
      });
    }
    setNewMatTitle('');
    setNewMatNote('');
    setNewMatOpen(false);
    showToast(`Added to ${activeFocusPaper.shortName} Extra`);
  };

  const draftChapter = draftPaper.chapters.find((c) => c.no === draftChapterNo);
  const isCustomPreset = !PRESET_TARGETS.includes(modeClock.targetMinutes);

  const chapterObjCount = ft.objectives.filter((o) => o.kind === 'chapterPart').length;
  const pastObjCount = ft.objectives.filter(
    (o) => o.kind === 'pastPaper' || o.kind === 'caseStudy'
  ).length;
  const extraObjCount = ft.objectives.filter((o) => o.kind === 'additional').length;

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[24px] font-extrabold font-display tracking-tight">Study</h1>
          <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
            Objective-driven focus & tracking
          </p>
        </div>
        <button
          type="button"
          onClick={openNewManualLog}
          className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)',
          }}
        >
          <Plus className="w-4 h-4" />
          Log
        </button>
      </div>

      {/* Sub-tabs: Focus / Logs */}
      <M3SegmentedTabs
        options={[
          {id: 'focus', label: 'Focus'},
          {id: 'logs', label: `Logs (${state.studyLogs.length})`},
        ]}
        value={subTab}
        onChange={(id) => setSubTab(id)}
        size="sm"
      />

      {toastMsg && (
        <div
          className="rounded-full px-4 py-2 text-[12px] font-bold text-center animate-m3-pop"
          style={{
            backgroundColor: 'var(--m3-success-container)',
            color: 'var(--m3-on-success-container)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {subTab === 'focus' && (
        !activeFocusPaper ? (
          <div
            className="rounded-[32px] p-8 text-center space-y-3"
            style={{backgroundColor: 'var(--m3-success-container)', color: 'var(--m3-on-success-container)'}}
          >
            <div
              className="w-14 h-14 rounded-[22px] mx-auto flex items-center justify-center"
              style={{backgroundColor: 'var(--m3-success)', color: 'var(--m3-on-success)'}}
            >
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-[20px] font-extrabold font-display">All papers completed</h2>
            <p className="text-[12.5px] opacity-85 leading-relaxed">
              Every paper with an active study checklist is already marked passed or exempted in your Sessions log.
            </p>
          </div>
        ) : (
        <div className="space-y-4">
          {/* Independent Focus Mode Selector: Deep Flow & Stopwatch only */}
          <M3SegmentedTabs<FocusMode>
            options={[
              {
                id: 'deepWork',
                label: 'Deep Flow',
                badgeDot: Boolean(state.focusTimers?.deepWork?.running && ft.mode !== 'deepWork'),
              },
              {
                id: 'stopwatch',
                label: 'Stopwatch',
                badgeDot: Boolean(state.focusTimers?.stopwatch?.running && ft.mode !== 'stopwatch'),
              },
            ]}
            value={ft.mode}
            onChange={(m) => onSetFocusConfig({mode: m})}
            variant="primary"
          />

          {/* Calm Material 3 Expressive Timer Hero with Full-Screen Morph Trigger */}
          <div
            ref={timerCardRef}
            className="rounded-[32px] px-5 pt-5 pb-5 flex flex-col items-center text-center transition-colors duration-300"
            style={{
              backgroundColor: modeClock.running
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-low)',
              color: modeClock.running
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            {/* Header row: status text + Full-screen expand button */}
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold opacity-80 min-w-0">
                <span>
                  {modeClock.running
                    ? `Focusing · ${modeLabel}`
                    : elapsedMs > 0
                    ? `Paused · ${modeLabel}`
                    : modeLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeFocusPaper.shortName}</span>
              </div>
              <button
                type="button"
                onClick={handleOpenFullscreen}
                aria-label="Open full screen focus mode"
                className="w-9 h-9 rounded-full flex items-center justify-center press-scale shrink-0"
                style={{
                  backgroundColor: modeClock.running
                    ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 78%, transparent)'
                    : 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {/* Oversized crisp tabular digits */}
            <div className="text-[64px] sm:text-[68px] font-extrabold font-display tracking-tight leading-none tabular-nums-expressive my-5">
              {formatClock(displayMs)}
            </div>

            {/* Mode-Specific Thoughtful Progress Visual */}
            <div className="w-full max-w-[290px] mb-4 space-y-1.5">
              {ft.mode === 'deepWork' && (
                <>
                  <ExpressiveProgress
                    value={focusProgress}
                    height={10}
                    tone={modeClock.running ? 'primary' : 'secondary'}
                  />
                  <div className="flex items-center justify-between text-[10.5px] font-semibold opacity-70 tabular-nums-expressive">
                    <span>{Math.round(focusProgress)}% elapsed</span>
                    <span>
                      {etaTimeLabel
                        ? `Finishes at ${etaTimeLabel}`
                        : `${modeClock.targetMinutes}m countdown`}
                    </span>
                  </div>
                </>
              )}

              {ft.mode === 'stopwatch' && (
                <>
                  {/* 15-minute focus block bar with 5m / 10m milestone markers */}
                  <div
                    className="relative h-2.5 w-full rounded-full overflow-hidden"
                    style={{
                      backgroundColor: modeClock.running
                        ? 'color-mix(in srgb, var(--m3-primary) 18%, transparent)'
                        : 'var(--m3-surface-container-highest)',
                    }}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-300 ease-linear"
                      style={{
                        width: `${focusProgress}%`,
                        backgroundColor: 'var(--m3-primary)',
                      }}
                    />
                    {[33.33, 66.66].map((tick) => (
                      <span
                        key={tick}
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-px"
                        style={{left: `${tick}%`, backgroundColor: 'rgba(255,255,255,0.5)'}}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] font-semibold opacity-70 tabular-nums-expressive">
                    <span className="inline-flex items-center gap-1.5">
                      <span>
                        {elapsedMs > 0
                          ? `Block ${stopwatchBlockNumber} · ${stopwatchMinsInBlock}/15m`
                          : '0 · 5 · 10 · 15m cycle'}
                      </span>
                      {stopwatchCompletedBlocks > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          {Array.from({length: Math.min(4, stopwatchCompletedBlocks)}).map((_, i) => (
                            <span
                              key={i}
                              className="w-1.5 h-1.5 rounded-full"
                              style={{backgroundColor: 'var(--m3-primary)'}}
                            />
                          ))}
                          {stopwatchCompletedBlocks > 4 && (
                            <span className="text-[9.5px] font-bold">
                              +{stopwatchCompletedBlocks - 4}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <span>
                      {stopwatchStartedLabel
                        ? `Started ${stopwatchStartedLabel}`
                        : '15m focus blocks'}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* Expressive target preset chips (countdown modes only) */}
            {ft.mode !== 'stopwatch' && (
              <div className="flex items-center justify-center gap-1.5 flex-wrap mb-5">
                {PRESET_TARGETS.map((mins) => {
                  const selected = modeClock.targetMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        onSetFocusConfig({targetMinutes: mins});
                      }}
                      className="h-8 px-3 rounded-full text-[11.5px] font-bold tabular-nums-expressive transition-all press-scale"
                      style={{
                        backgroundColor: selected
                          ? 'var(--m3-primary)'
                          : modeClock.running
                          ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 70%, transparent)'
                          : 'var(--m3-surface-container-highest)',
                        color: selected
                          ? 'var(--m3-on-primary)'
                          : 'var(--m3-on-surface-variant)',
                      }}
                    >
                      {mins}m
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 8);
                    setFocusDurOpen(true);
                  }}
                  className="h-8 px-3 rounded-full text-[11.5px] font-bold tabular-nums-expressive transition-all press-scale"
                  style={{
                    backgroundColor: isCustomPreset
                      ? 'var(--m3-primary)'
                      : modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 70%, transparent)'
                      : 'var(--m3-surface-container-highest)',
                    color: isCustomPreset
                      ? 'var(--m3-on-primary)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {isCustomPreset ? `${modeClock.targetMinutes}m` : 'Custom'}
                </button>
              </div>
            )}

            {/* Morphing playback controls (scoped strictly to the active mode) */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetTimer}
                className="w-12 h-12 rounded-full flex items-center justify-center press-scale"
                style={{
                  backgroundColor: modeClock.running
                    ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 75%, transparent)'
                    : 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={() => onStartPause(ft.mode)}
                className={`h-14 px-8 text-[15px] font-bold flex items-center gap-2 press-scale shadow-sm transition-all duration-300 ${
                  modeClock.running ? 'rounded-[20px]' : 'rounded-full'
                }`}
                style={{
                  backgroundColor: modeClock.running ? 'var(--m3-tertiary)' : 'var(--m3-primary)',
                  color: modeClock.running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
                }}
              >
                {modeClock.running ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" /> {elapsedMs > 0 ? 'Resume' : 'Start'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenWrapSheet}
                disabled={elapsedMs < 1000 && !modeClock.running}
                className="h-12 px-4 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold press-scale disabled:opacity-40"
                style={{
                  backgroundColor: modeClock.running
                    ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 75%, transparent)'
                    : 'var(--m3-secondary-container)',
                  color: modeClock.running
                    ? 'var(--m3-on-surface)'
                    : 'var(--m3-on-secondary-container)',
                }}
                aria-label="Finish and review objectives"
              >
                <Save className="w-4 h-4" />
                Finish
              </button>
            </div>

            {/* Instant Focus Preferences: Quiet Mode (DND) & Lock-Screen Default */}
            <div className="w-full mt-5 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleQuietMode}
                  className="h-10 px-3 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 press-scale transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: quietMode
                      ? modeClock.running
                        ? 'var(--m3-surface-container-lowest)'
                        : 'var(--m3-primary-container)'
                      : modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 55%, transparent)'
                      : 'var(--m3-surface-container-highest)',
                    color: quietMode
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {!quietMode
                      ? 'Quiet mode'
                      : anyTimerRunning
                      ? 'Quiet mode active'
                      : 'Quiet mode armed'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleLockScreen}
                  className="h-10 px-3 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 press-scale transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: showOverLockScreen
                      ? modeClock.running
                        ? 'var(--m3-surface-container-lowest)'
                        : 'var(--m3-secondary-container)'
                      : modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 55%, transparent)'
                      : 'var(--m3-surface-container-highest)',
                    color: showOverLockScreen
                      ? 'var(--m3-on-secondary-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {showOverLockScreen ? (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <LockOpen className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {showOverLockScreen ? 'Over lock screen' : 'Lock screen off'}
                  </span>
                </button>
              </div>

              {quietMode && dndNeedsAccess && (
                <button
                  type="button"
                  onClick={handleRequestDndAccess}
                  className="text-[11px] font-bold underline underline-offset-2 opacity-85 hover:opacity-100 press-scale"
                  style={{color: 'var(--m3-primary)'}}
                >
                  Allow DND access once so Quiet mode enables Android DND
                </button>
              )}
            </div>
          </div>

          {/* Paper-Connected Session Objectives Card */}
          <div
            className="rounded-[28px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[14px] font-bold font-display">Session objectives</div>
                <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Pick targets for this paper — check off what you finish after
                </div>
              </div>
              {ft.objectives.length > 0 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', 10);
                      onSetFocusConfig({objectives: []});
                    }}
                    className="text-[11.5px] font-bold px-2.5 py-1 rounded-full press-scale"
                    style={{
                      backgroundColor: 'var(--m3-surface-container-highest)',
                      color: 'var(--m3-on-surface-variant)',
                    }}
                  >
                    Clear all
                  </button>
                  <span
                    className="text-[11.5px] font-bold px-2.5 py-1 rounded-full tabular-nums-expressive"
                    style={{
                      backgroundColor: 'var(--m3-primary-container)',
                      color: 'var(--m3-on-primary-container)',
                    }}
                  >
                    {ft.objectives.length} picked
                  </span>
                </div>
              )}
            </div>

            <M3PickerField
              label="Paper"
              value={activeFocusPaper.name}
              onClick={() => setPaperPickerOpen(true)}
            />

            <div
              className={`grid gap-2 ${
                activeFocusPaper.caseStudyOnly ? 'grid-cols-2' : 'grid-cols-3'
              }`}
            >
              {!activeFocusPaper.caseStudyOnly && (
                <button
                  type="button"
                  onClick={() => setChapterObjSheetOpen(true)}
                  className="h-11 px-2.5 rounded-[18px] text-[12px] font-bold flex items-center justify-center gap-1 press-scale whitespace-nowrap"
                  style={{
                    backgroundColor:
                      chapterObjCount > 0
                        ? 'var(--m3-primary-container)'
                        : 'var(--m3-surface-container-highest)',
                    color:
                      chapterObjCount > 0
                        ? 'var(--m3-on-primary-container)'
                        : 'var(--m3-on-surface)',
                  }}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  Chapters{chapterObjCount > 0 ? ` (${chapterObjCount})` : ''}
                </button>
              )}

              <button
                type="button"
                onClick={() => setPastPaperObjSheetOpen(true)}
                className="h-11 px-2.5 rounded-[18px] text-[12px] font-bold flex items-center justify-center gap-1 press-scale whitespace-nowrap"
                style={{
                  backgroundColor:
                    pastObjCount > 0
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-highest)',
                  color:
                    pastObjCount > 0
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface)',
                }}
              >
                <BookMarked className="w-3.5 h-3.5 shrink-0" />
                {activeFocusPaper.caseStudyOnly ? 'Cases' : 'Past'}
                {pastObjCount > 0 ? ` (${pastObjCount})` : ''}
              </button>

              <button
                type="button"
                onClick={() => setAdditionalObjSheetOpen(true)}
                className="h-11 px-2.5 rounded-[18px] text-[12px] font-bold flex items-center justify-center gap-1 press-scale whitespace-nowrap"
                style={{
                  backgroundColor:
                    extraObjCount > 0
                      ? 'var(--m3-secondary-container)'
                      : 'var(--m3-surface-container-highest)',
                  color:
                    extraObjCount > 0
                      ? 'var(--m3-on-secondary-container)'
                      : 'var(--m3-on-surface)',
                }}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                Extra{extraObjCount > 0 ? ` (${extraObjCount})` : ''}
              </button>
            </div>

            {/* Selected Objective Chips */}
            {ft.objectives.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ft.objectives.map((obj) => (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => removeObjective(obj.id)}
                    className="h-8 px-3 rounded-full text-[11.5px] font-semibold flex items-center gap-1.5 press-scale"
                    style={{
                      backgroundColor:
                        obj.kind === 'additional'
                          ? 'var(--m3-secondary-container)'
                          : 'var(--m3-surface-container-highest)',
                      color:
                        obj.kind === 'additional'
                          ? 'var(--m3-on-secondary-container)'
                          : 'var(--m3-on-surface)',
                    }}
                    title="Tap to remove objective"
                  >
                    <span className="truncate max-w-[180px]">{obj.label}</span>
                    <X className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={ft.note}
              onChange={(e) => onSetFocusConfig({note: e.target.value})}
              placeholder="Optional note or target page range..."
              className="w-full h-11 px-3.5 rounded-[18px] text-[12.5px] outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                border: '1px solid var(--m3-outline-variant)',
              }}
            />
          </div>
        </div>
        )
      )}

      {/* LOGS TAB */}
      {subTab === 'logs' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div
              className="rounded-[22px] p-3 text-center"
              style={{
                backgroundColor: 'var(--m3-primary-container)',
                color: 'var(--m3-on-primary-container)',
              }}
            >
              <div className="text-[10.5px] font-semibold opacity-80">Today</div>
              <div className="text-[18px] font-extrabold font-display tabular-nums-expressive mt-0.5 leading-none">
                {formatDurationCompact(studyStats.todayMins)}
              </div>
            </div>
            <div
              className="rounded-[22px] p-3 text-center"
              style={{
                backgroundColor: 'var(--m3-secondary-container)',
                color: 'var(--m3-on-secondary-container)',
              }}
            >
              <div className="text-[10.5px] font-semibold opacity-80">7 days</div>
              <div className="text-[18px] font-extrabold font-display tabular-nums-expressive mt-0.5 leading-none">
                {formatDurationCompact(studyStats.weekMins)}
              </div>
            </div>
            <div
              className="rounded-[22px] p-3 text-center"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface)',
              }}
            >
              <div
                className="text-[10.5px] font-semibold"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                All time
              </div>
              <div className="text-[18px] font-extrabold font-display tabular-nums-expressive mt-0.5 leading-none">
                {formatDurationCompact(studyStats.totalMins)}
              </div>
            </div>
          </div>

          {/* Interactive 7-day study rhythm chart & streak */}
          <StudyRhythmCard logs={state.studyLogs} />

          {upcoming && upcoming.entries.length > 0 && (
            <div
              className="rounded-[26px] p-4 space-y-2.5"
              style={{backgroundColor: 'var(--m3-surface-container-low)'}}
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="text-[12.5px] font-bold">
                  {upcoming.name} target papers progress
                </div>
                <span
                  className="text-[10.5px] font-medium shrink-0"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Tap to set goal
                </span>
              </div>
              <div className="space-y-2">
                {upcoming.entries.map((entry) => {
                  const paper = PAPER_BY_ID[entry.paperId];
                  if (!paper) return null;
                  const mins = state.studyLogs
                    .filter((l) => l.paperId === entry.paperId && l.kind !== 'additional')
                    .reduce((sum, l) => sum + l.durationMinutes, 0);
                  const goalHours = state.paperPrep[entry.paperId]?.targetHours || 0;
                  return (
                    <button
                      key={entry.paperId}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setTargetHoursPaperId(entry.paperId);
                      }}
                      className="w-full text-left rounded-[18px] p-3 space-y-1.5 press-scale transition-colors"
                      style={{backgroundColor: 'var(--m3-surface-container-high)'}}
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-semibold truncate">{paper.name}</span>
                        {goalHours > 0 ? (
                          <span className="tabular-nums-expressive shrink-0 font-bold">
                            {formatDurationCompact(mins)} / {goalHours}h
                          </span>
                        ) : (
                          <span
                            className="shrink-0 font-semibold text-[11px]"
                            style={{color: 'var(--m3-primary)'}}
                          >
                            {mins > 0 ? `${formatDurationCompact(mins)} · ` : ''}Set goal
                          </span>
                        )}
                      </div>
                      {goalHours > 0 && (
                        <ExpressiveProgress value={mins / 60} max={goalHours} height={7} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {state.studyLogs.length === 0 ? (
            <M3EmptyState
              icon={<Flame className="w-6 h-6" />}
              title="No study logs yet"
              description="Complete a focus session or log study time manually to connect sessions with your papers."
              actionLabel="Log first session"
              actionIcon={<Plus className="w-4 h-4" />}
              onAction={openNewManualLog}
            />
          ) : (
            <div className="space-y-2.5">
              {/* Search & paper filter bar */}
              <div className="space-y-2 pt-0.5">
                <div
                  className="relative flex items-center h-11 rounded-full px-3.5 gap-2"
                  style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                >
                  <Search
                    className="w-4 h-4 shrink-0 opacity-60"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  />
                  <input
                    type="search"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search notes, chapters, papers..."
                    aria-label="Search study logs"
                    className="flex-1 bg-transparent text-[13px] outline-none placeholder:opacity-60 min-w-0"
                    style={{color: 'var(--m3-on-surface)'}}
                  />
                  {logSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 6);
                        setLogSearch('');
                      }}
                      aria-label="Clear search"
                      className="w-6 h-6 rounded-full flex items-center justify-center press-scale shrink-0"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-highest)',
                        color: 'var(--m3-on-surface-variant)',
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {loggedPaperChips.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto phone-scroll pb-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 6);
                        setLogPaperFilter('all');
                      }}
                      className="h-8 px-3 rounded-full text-[11.5px] font-bold shrink-0 press-scale transition-colors"
                      style={{
                        backgroundColor:
                          logPaperFilter === 'all'
                            ? 'var(--m3-primary)'
                            : 'var(--m3-surface-container-high)',
                        color:
                          logPaperFilter === 'all'
                            ? 'var(--m3-on-primary)'
                            : 'var(--m3-on-surface)',
                      }}
                    >
                      All ({state.studyLogs.length})
                    </button>
                    {loggedPaperChips.map((chip) => {
                      const active = logPaperFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap', 6);
                            setLogPaperFilter(chip.id);
                          }}
                          className="h-8 px-3 rounded-full text-[11.5px] font-semibold shrink-0 press-scale transition-colors"
                          style={{
                            backgroundColor: active
                              ? 'var(--m3-primary-container)'
                              : 'var(--m3-surface-container-high)',
                            color: active
                              ? 'var(--m3-on-primary-container)'
                              : 'var(--m3-on-surface)',
                          }}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {filteredLogs.length === 0 ? (
                <M3EmptyState
                  compact
                  tone="secondary"
                  icon={<Search className="w-5 h-5" />}
                  title="No matching study logs"
                  description="Try a different keyword or switch back to all papers."
                  actionLabel="Clear filters"
                  onAction={() => {
                    setLogSearch('');
                    setLogPaperFilter('all');
                  }}
                />
              ) : (
                filteredLogs.map((log) => {
                const paper = PAPER_BY_ID[log.paperId];
                const doneObjs = log.objectives?.filter((o) => o.completed).length || 0;
                const totalObjs = log.objectives?.length || 0;
                return (
                  <div
                    key={log.id}
                    className="rounded-[22px] p-3.5 space-y-2"
                    style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className="text-[11px] tabular-nums-expressive"
                          style={{color: 'var(--m3-on-surface-variant)'}}
                        >
                          {formatDisplayDate(log.date)} · {log.startTime} ·{' '}
                          {log.source === 'focus' ? 'Focus' : 'Manual'}
                          {log.kind === 'additional' ? ' · Extra' : ''}
                        </div>
                        <div className="text-[13.5px] font-bold mt-0.5 truncate">
                          {paper?.shortName || log.paperId} ·{' '}
                          {totalObjs > 0
                            ? `${doneObjs}/${totalObjs} objectives done`
                            : log.kind === 'chapter'
                            ? `Ch ${log.chapterNo} (${CHAPTER_PART_LABEL[log.chapterPart || 'contents']})`
                            : log.kind === 'pastPaper'
                            ? `Past paper: ${log.pastPaperSession}`
                            : log.kind === 'caseStudy'
                            ? `Case: ${log.pastPaperSession || 'Practice'}`
                            : 'Study'}
                        </div>
                        {log.note && (
                          <p
                            className="text-[11.5px] mt-0.5"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {log.note}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span
                          className="text-[13.5px] font-extrabold font-display tabular-nums-expressive"
                          style={{color: 'var(--m3-primary)'}}
                        >
                          {formatDurationCompact(log.durationMinutes)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditLog(log)}
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 press-scale"
                            aria-label="Edit log"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLogId(log.id)}
                            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 press-scale"
                            style={{color: 'var(--m3-error)'}}
                            aria-label="Delete log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {log.objectives && log.objectives.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {log.objectives.map((o) => (
                          <span
                            key={o.id}
                            className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1"
                            style={{
                              backgroundColor: o.completed
                                ? 'var(--m3-success-container)'
                                : 'var(--m3-surface-container-highest)',
                              color: o.completed
                                ? 'var(--m3-on-success-container)'
                                : 'var(--m3-on-surface-variant)',
                            }}
                          >
                            {o.completed ? (
                              <Check className="w-3 h-3 stroke-[2.8]" />
                            ) : (
                              <Circle className="w-2.5 h-2.5 opacity-60" />
                            )}
                            {o.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
              )}
            </div>
          )}
        </div>
      )}

      {/* POST-SESSION WRAP-UP SHEET (asks which exact objectives you completed) */}
      <PhoneBottomSheet
        open={wrapOpen}
        onClose={() => setWrapOpen(false)}
        title="Wrap up focus session"
        subtitle={`${formatDurationCompact(Math.max(1, Math.round(elapsedMs / 60000)))} · Check off only what you actually completed`}
        footer={
          <>
            <button
              type="button"
              onClick={() => setWrapOpen(false)}
              className="px-4 py-2 text-sm font-semibold rounded-full press-scale"
              style={{color: 'var(--m3-primary)'}}
            >
              Keep going
            </button>
            <button
              type="button"
              onClick={handleConfirmWrap}
              className="px-5 py-2.5 text-sm font-bold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Save & update
            </button>
          </>
        }
      >
        <div className="space-y-3 pb-2">
          {ft.objectives.length === 0 ? (
            <div
              className="rounded-[20px] p-4 text-[12.5px] leading-relaxed"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              No specific objectives were picked — this will be saved as general study time for{' '}
              <strong style={{color: 'var(--m3-on-surface)'}}>{activeFocusPaper?.name || 'this paper'}</strong>.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[12px] font-bold">
                  Completed ({wrapCheckedIds.length}/{ft.objectives.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (wrapCheckedIds.length === ft.objectives.length) {
                      setWrapCheckedIds([]);
                    } else {
                      setWrapCheckedIds(ft.objectives.map((o) => o.id));
                    }
                  }}
                  className="text-[11.5px] font-bold"
                  style={{color: 'var(--m3-primary)'}}
                >
                  {wrapCheckedIds.length === ft.objectives.length ? 'Clear all' : 'Mark all done'}
                </button>
              </div>
              {ft.objectives.map((obj) => {
                const checked = wrapCheckedIds.includes(obj.id);
                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', 8);
                      setWrapCheckedIds((prev) =>
                        prev.includes(obj.id)
                          ? prev.filter((id) => id !== obj.id)
                          : [...prev, obj.id]
                      );
                    }}
                    className="w-full text-left px-4 py-3 rounded-[20px] flex items-center gap-3 press-scale transition-colors"
                    style={{
                      backgroundColor: checked
                        ? 'var(--m3-success-container)'
                        : 'var(--m3-surface-container-highest)',
                      color: checked
                        ? 'var(--m3-on-success-container)'
                        : 'var(--m3-on-surface)',
                    }}
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: checked
                          ? 'var(--m3-success)'
                          : 'var(--m3-surface-container-lowest)',
                        color: checked ? 'var(--m3-on-success)' : 'transparent',
                      }}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-semibold leading-snug">{obj.label}</div>
                      <div className="text-[10.5px] opacity-75">
                        {obj.kind === 'additional'
                          ? 'Tracks in Additional materials (not base prep)'
                          : activeRoundNo > 0
                          ? `Updates Revision round ${activeRoundNo} in Papers`
                          : 'Updates Base preparation in Papers'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label
              className="text-[11px] font-semibold block mb-1"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Session reflection / note (optional)
            </label>
            <input
              type="text"
              value={wrapNote}
              onChange={(e) => setWrapNote(e.target.value)}
              placeholder="What went well or what to revisit next?"
              className="w-full h-11 px-3.5 rounded-[18px] text-[13px] outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-highest)',
                color: 'var(--m3-on-surface)',
              }}
            />
          </div>
        </div>
      </PhoneBottomSheet>

      {/* MULTI-CHAPTER GRANULAR OBJECTIVE SHEET */}
      <PhoneBottomSheet
        open={chapterObjSheetOpen && Boolean(activeFocusPaper)}
        onClose={() => setChapterObjSheetOpen(false)}
        title={`Chapters · ${activeFocusPaper?.shortName || ''}`}
        subtitle="Select multiple chapters and exact sections"
        footer={
          <button
            type="button"
            onClick={() => setChapterObjSheetOpen(false)}
            className="w-full h-11 rounded-full text-[13.5px] font-bold press-scale"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Done ({chapterObjCount} selected)
          </button>
        }
      >
        <div className="space-y-2.5 pb-2">
          {(activeFocusPaper?.chapters || []).map((ch) => {
            const chState = activeChaptersState[ch.no] || {
              contents: false,
              interactive: false,
              selfTest: false,
            };
            const allPicked =
              Boolean(activeFocusPaper) &&
              ALL_PARTS.every((part) =>
                ft.objectives.some((o) => o.id === `ch-${activeFocusPaper!.id}-${ch.no}-${part}`)
              );
            return (
              <div
                key={ch.no}
                className="rounded-[22px] p-3.5 space-y-2.5"
                style={{backgroundColor: 'var(--m3-surface-container-low)'}}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold leading-snug">
                      Ch {ch.no}: {ch.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleAllPartsOfChapter(ch.no)}
                    className="h-7 px-2.5 rounded-full text-[10.5px] font-bold shrink-0 press-scale"
                    style={{
                      backgroundColor: allPicked
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-highest)',
                      color: allPicked ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                    }}
                  >
                    {allPicked ? 'Clear' : 'All'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_PARTS.map((part) => {
                    const objId = `ch-${activeFocusPaper?.id || ''}-${ch.no}-${part}`;
                    const picked = ft.objectives.some((o) => o.id === objId);
                    const alreadyDone = Boolean(chState[part]);
                    return (
                      <button
                        key={part}
                        type="button"
                        onClick={() => toggleChapterPartObjective(ch.no, part)}
                        className="h-9 px-2 rounded-2xl text-[11px] font-bold flex items-center justify-center gap-1 press-scale transition-all"
                        style={{
                          backgroundColor: picked
                            ? 'var(--m3-primary-container)'
                            : alreadyDone
                            ? 'color-mix(in srgb, var(--m3-success-container) 60%, var(--m3-surface-container-lowest))'
                            : 'var(--m3-surface-container-highest)',
                          color: picked
                            ? 'var(--m3-on-primary-container)'
                            : alreadyDone
                            ? 'var(--m3-on-success-container)'
                            : 'var(--m3-on-surface-variant)',
                        }}
                      >
                        {alreadyDone && !picked && (
                          <CheckCircle2 className="w-3 h-3 shrink-0 opacity-85" />
                        )}
                        {picked && <Check className="w-3 h-3 shrink-0 stroke-[2.8]" />}
                        <span className="truncate">{CHAPTER_PART_SHORT[part]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PhoneBottomSheet>

      {/* MULTI-SELECT PAST PAPER OBJECTIVE SHEET */}
      <PhoneBottomSheet
        open={pastPaperObjSheetOpen && Boolean(activeFocusPaper)}
        onClose={() => setPastPaperObjSheetOpen(false)}
        title={activeFocusPaper?.caseStudyOnly ? 'Pick past cases' : 'Pick past papers'}
        subtitle="Select one or more sittings for this session"
        footer={
          <button
            type="button"
            onClick={() => setPastPaperObjSheetOpen(false)}
            className="w-full h-11 rounded-full text-[13.5px] font-bold press-scale"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Done ({pastObjCount} selected)
          </button>
        }
      >
        <div className="space-y-1.5 pb-2">
          {state.pastPaperSessions.map((sessionName) => {
            const id = `pp-${activeFocusPaper?.id || ''}-${sessionName}`;
            const picked = ft.objectives.some((o) => o.id === id);
            const done = activePastPapersDone.has(sessionName);
            return (
              <button
                key={sessionName}
                type="button"
                onClick={() => togglePastPaperObjective(sessionName)}
                className="w-full text-left px-4 py-3 rounded-[20px] flex items-center justify-between gap-2 press-scale"
                style={{
                  backgroundColor: picked
                    ? 'var(--m3-primary-container)'
                    : 'var(--m3-surface-container-lowest)',
                  color: picked ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
                }}
              >
                <span className="text-[13.5px] font-semibold">{sessionName}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {done && (
                    <span
                      className="text-[10.5px] font-bold"
                      style={{color: 'var(--m3-success)'}}
                    >
                      Done
                    </span>
                  )}
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: picked
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-highest)',
                      color: picked ? 'var(--m3-on-primary)' : 'transparent',
                    }}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  </span>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setAddPastSittingOpen(true)}
            className="w-full h-12 mt-2 rounded-[22px] flex items-center justify-center gap-2 text-[13px] font-bold press-scale"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <Plus className="w-4 h-4 stroke-[2.4]" />
            Add custom sitting
          </button>
        </div>
      </PhoneBottomSheet>

      {/* Add Custom Past Paper Sitting Dialog */}
      <PhoneBottomSheet
        open={addPastSittingOpen}
        onClose={() => {
          setNewPastSittingInput('');
          setAddPastSittingOpen(false);
        }}
        title="Add custom sitting"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setNewPastSittingInput('');
                setAddPastSittingOpen(false);
              }}
              className="px-4 py-2 text-sm font-semibold rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const t = newPastSittingInput.trim();
                if (!t) return;
                onAddPastPaperSession(t);
                togglePastPaperObjective(t);
                setNewPastSittingInput('');
                setAddPastSittingOpen(false);
              }}
              disabled={!newPastSittingInput.trim()}
              className="px-5 py-2 text-sm font-bold rounded-full press-scale disabled:opacity-45"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Add & select
            </button>
          </>
        }
      >
        <input
          type="text"
          autoFocus
          value={newPastSittingInput}
          onChange={(e) => setNewPastSittingInput(e.target.value)}
          placeholder="e.g., May 2021"
          className="w-full h-12 px-4 rounded-[20px] text-[14px] outline-none"
          style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
        />
      </PhoneBottomSheet>

      {/* MULTI-SELECT PAPER EXTRA MATERIALS OBJECTIVE SHEET */}
      <PhoneBottomSheet
        open={additionalObjSheetOpen && Boolean(activeFocusPaper)}
        onClose={() => setAdditionalObjSheetOpen(false)}
        title={`Extra · ${activeFocusPaper?.shortName || ''}`}
        subtitle="Tracked outside base paper preparation %"
        footer={
          <button
            type="button"
            onClick={() => setAdditionalObjSheetOpen(false)}
            className="w-full h-11 rounded-full text-[13.5px] font-bold press-scale"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Done ({extraObjCount} selected)
          </button>
        }
      >
        <div className="space-y-1.5 pb-2">
          {activePaperExtras.length === 0 ? (
            <div
              className="rounded-[20px] p-6 text-center text-[12.5px]"
              style={{
                backgroundColor: 'var(--m3-surface-container-low)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              No extra materials added for {activeFocusPaper?.shortName || 'this paper'} yet.
            </div>
          ) : (
            activePaperExtras.map((mat) => {
              const id = `add-${mat.id}`;
              const picked = ft.objectives.some((o) => o.id === id);
              return (
                <button
                  key={mat.id}
                  type="button"
                  onClick={() => toggleAdditionalObjective(mat.id, mat.title)}
                  className="w-full text-left px-4 py-3 rounded-[20px] flex items-center justify-between gap-2 press-scale"
                  style={{
                    backgroundColor: picked
                      ? 'var(--m3-secondary-container)'
                      : 'var(--m3-surface-container-lowest)',
                    color: picked ? 'var(--m3-on-secondary-container)' : 'var(--m3-on-surface)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold truncate">{mat.title}</div>
                    <div className="text-[11px] opacity-75">
                      {mat.completed ? 'Completed' : `${formatDurationCompact(mat.totalMinutes)} logged`}
                    </div>
                  </div>
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: picked
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-highest)',
                      color: picked ? 'var(--m3-on-primary)' : 'transparent',
                    }}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  </span>
                </button>
              );
            })
          )}
          <button
            type="button"
            onClick={() => {
              setAdditionalObjSheetOpen(false);
              setNewMatOpen(true);
            }}
            className="w-full h-12 mt-2 rounded-[22px] flex items-center justify-center gap-2 text-[13px] font-bold press-scale"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <Plus className="w-4 h-4 stroke-[2.4]" />
            Add extra material for {activeFocusPaper?.shortName || 'paper'}
          </button>
        </div>
      </PhoneBottomSheet>

      {/* Add Paper-Linked Extra Material Sheet */}
      <PhoneBottomSheet
        open={newMatOpen && Boolean(activeFocusPaper)}
        onClose={() => setNewMatOpen(false)}
        title={`New extra · ${activeFocusPaper?.shortName || ''}`}
        subtitle="Added to this paper’s Extra list (outside base prep %)"
        footer={
          <>
            <button
              type="button"
              onClick={() => setNewMatOpen(false)}
              className="px-4 py-2 text-sm font-semibold rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveNewMaterial}
              disabled={!newMatTitle.trim()}
              className="px-5 py-2 text-sm font-bold rounded-full press-scale disabled:opacity-45"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Add & select
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">
          <input
            type="text"
            value={newMatTitle}
            onChange={(e) => setNewMatTitle(e.target.value)}
            placeholder="Title (e.g., IFRS 16 Summary Book)"
            className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          />
          <input
            type="text"
            value={newMatNote}
            onChange={(e) => setNewMatNote(e.target.value)}
            placeholder="Optional author or note..."
            className="w-full h-11 px-4 rounded-[18px] text-[13px] outline-none"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          />
        </div>
      </PhoneBottomSheet>

      {/* Paper Picker for Focus (excludes completed/passed papers) */}
      <M3SelectSheet
        open={paperPickerOpen}
        onClose={() => setPaperPickerOpen(false)}
        title="Select paper"
        searchable
        searchPlaceholder="Search remaining papers..."
        options={paperOptions}
        value={ft.paperId}
        onSelect={(paperId) => {
          const nextPaper = PAPER_BY_ID[paperId];
          onSetFocusConfig({
            paperId,
            kind: nextPaper?.caseStudyOnly ? 'caseStudy' : 'chapter',
            objectives: [],
          });
        }}
      />

      {/* Manual Log / Edit Sheet */}
      <PhoneBottomSheet
        open={logSheetOpen}
        onClose={() => setLogSheetOpen(false)}
        title={editingLogId ? 'Edit study entry' : 'Manual study log'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setLogSheetOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitManualLog}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              {editingLogId ? 'Save changes' : 'Add entry'}
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPickingLogDate(true)}
              className="text-left p-2.5 rounded-2xl press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <span
                className="text-[10px] font-medium block"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                Date
              </span>
              <span className="text-[12.5px] font-bold tabular-nums-expressive">
                {draftDate.slice(5)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPickingLogTime(true)}
              className="text-left p-2.5 rounded-2xl press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <span
                className="text-[10px] font-medium block"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                Start
              </span>
              <span className="text-[12.5px] font-bold tabular-nums-expressive">{draftTime}</span>
            </button>
            <button
              type="button"
              onClick={() => setPickingLogDuration(true)}
              className="text-left p-2.5 rounded-2xl press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <span
                className="text-[10px] font-medium block"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                Duration
              </span>
              <span className="text-[12.5px] font-bold tabular-nums-expressive">
                {formatDurationCompact(draftDuration)}
              </span>
            </button>
          </div>

          <M3PickerField
            label="Paper"
            value={draftPaper.name}
            onClick={() => setLogPicker('paper')}
          />

          <div className="grid grid-cols-2 gap-2">
            <M3PickerField
              compact
              label="Activity"
              value={KIND_LABEL[draftKind]}
              onClick={() => setLogPicker('kind')}
            />
            {draftKind === 'chapter' ? (
              <M3PickerField
                compact
                label="Section"
                value={CHAPTER_PART_LABEL[draftPart]}
                onClick={() => setLogPicker('part')}
              />
            ) : (
              <M3PickerField
                compact
                label="Sitting"
                value={draftPastSession}
                onClick={() => setLogPicker('session')}
              />
            )}
          </div>

          {draftKind === 'chapter' && (
            <M3PickerField
              compact
              label="Chapter"
              value={
                draftChapter
                  ? `Ch ${draftChapter.no}: ${draftChapter.title}`
                  : `Chapter ${draftChapterNo}`
              }
              onClick={() => setLogPicker('chapter')}
            />
          )}

          <input
            type="text"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="Session notes..."
            className="w-full h-11 px-3.5 rounded-[18px] text-[12.5px] outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              border: '1px solid var(--m3-outline-variant)',
            }}
          />
        </div>
      </PhoneBottomSheet>

      {/* Manual Log Picker Sheets */}
      <M3SelectSheet
        open={logPicker === 'paper'}
        onClose={() => setLogPicker(null)}
        title="Select paper"
        searchable
        searchPlaceholder="Search papers..."
        options={paperOptions}
        value={draftPaperId}
        onSelect={(paperId) => {
          setDraftPaperId(paperId);
          setDraftChapterNo(1);
          if (PAPER_BY_ID[paperId]?.caseStudyOnly) {
            setDraftKind('caseStudy');
          }
        }}
      />
      <M3SelectSheet
        open={logPicker === 'kind'}
        onClose={() => setLogPicker(null)}
        title="Activity type"
        options={logKindOptions}
        value={draftKind}
        onSelect={(kind) => setDraftKind(kind)}
      />
      <M3SelectSheet
        open={logPicker === 'part'}
        onClose={() => setLogPicker(null)}
        title="Chapter section"
        options={partOptions}
        value={draftPart}
        onSelect={(part) => setDraftPart(part)}
      />
      <M3SelectSheet
        open={logPicker === 'session'}
        onClose={() => setLogPicker(null)}
        title="Past paper sitting"
        allowCustom
        customButtonLabel="Add custom sitting"
        customDialogTitle="Custom past paper sitting"
        customPlaceholder="e.g., May 2024"
        onAddCustom={(s) => onAddPastPaperSession(s)}
        options={sessionOptions}
        value={draftPastSession}
        onSelect={(s) => setDraftPastSession(s)}
      />
      <M3SelectSheet
        open={logPicker === 'chapter'}
        onClose={() => setLogPicker(null)}
        title={`Chapters · ${draftPaper.shortName}`}
        searchable
        searchPlaceholder="Search chapters..."
        options={draftChapterOptions}
        value={String(draftChapterNo)}
        onSelect={(val) => setDraftChapterNo(Number(val))}
      />

      {/* Built-in M3 Expressive Date, Time, and Duration Pickers */}
      <M3DurationPickerSheet
        open={focusDurOpen}
        onClose={() => setFocusDurOpen(false)}
        title="Focus session length"
        minutes={modeClock.targetMinutes}
        onConfirm={(m) => onSetFocusConfig({targetMinutes: m})}
      />
      <M3DatePickerSheet
        open={pickingLogDate}
        onClose={() => setPickingLogDate(false)}
        title="Study date"
        value={draftDate}
        onConfirm={(iso) => setDraftDate(iso)}
      />
      <M3TimePickerSheet
        open={pickingLogTime}
        onClose={() => setPickingLogTime(false)}
        title="Study start time"
        value={draftTime}
        onConfirm={(hhmm) => setDraftTime(hhmm)}
      />
      <M3DurationPickerSheet
        open={pickingLogDuration}
        onClose={() => setPickingLogDuration(false)}
        title="Study duration"
        minutes={draftDuration}
        onConfirm={(m) => setDraftDuration(m)}
      />

      {/* Confirm dialog */}
      <M3ConfirmDialog
        open={Boolean(confirmDeleteLogId)}
        onClose={() => setConfirmDeleteLogId(null)}
        onConfirm={() => {
          if (confirmDeleteLogId) onDeleteLog(confirmDeleteLogId);
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title="Delete study entry?"
        message="This study session will be removed from your logs and paper totals."
        confirmLabel="Delete"
      />

      {/* Target Hours Editor Sheet */}
      {(() => {
        const tp = targetHoursPaperId ? PAPER_BY_ID[targetHoursPaperId] : null;
        if (!tp) return null;
        const mins = state.studyLogs
          .filter((l) => l.paperId === tp.id && l.kind !== 'additional')
          .reduce((sum, l) => sum + l.durationMinutes, 0);
        return (
          <M3TargetHoursSheet
            open={Boolean(targetHoursPaperId)}
            onClose={() => setTargetHoursPaperId(null)}
            paperName={tp.name}
            hours={state.paperPrep[tp.id]?.targetHours || 0}
            loggedText={formatDurationCompact(mins)}
            onSave={(h) => onSetTargetHours(tp.id, h)}
          />
        );
      })()}
      {/* Full-Screen Expressive Morph Focus Overlay */}
      {activeFocusPaper && (
        <FullscreenFocusOverlay
          open={fullscreenOpen}
          originRect={morphOrigin}
          getOriginRect={captureTimerRect}
          mode={ft.mode}
          running={modeClock.running}
          displayMs={displayMs}
          elapsedMs={elapsedMs}
          targetMs={targetMs}
          progressPct={focusProgress}
          paperName={activeFocusPaper.name}
          subtitle={
            ft.objectives.length > 0
              ? `${ft.objectives.length} objective${ft.objectives.length > 1 ? 's' : ''} selected`
              : KIND_LABEL[ft.kind]
          }
          objectives={ft.objectives}
          quietMode={quietMode}
          dndNeedsAccess={dndNeedsAccess}
          onRequestDndAccess={handleRequestDndAccess}
          showOverLockScreen={showOverLockScreen}
          onToggleLockScreen={handleToggleLockScreen}
          onToggleQuietMode={handleToggleQuietMode}
          onStartPause={() => onStartPause(ft.mode)}
          onReset={handleResetTimer}
          onFinish={() => {
            setFullscreenOpen(false);
            handleOpenWrapSheet();
          }}
          onRequestExit={() => setFullscreenOpen(false)}
        />
      )}

      {/* Material 3 Expressive Deep Flow Completion Celebration */}
      {activeFocusPaper && (
        <SessionCompleteModal
          open={celebrateOpen}
          minutes={celebrateMins}
          paperName={activeFocusPaper.name}
          objectivesCount={ft.objectives.length}
          onReviewAndSave={() => {
            setCelebrateOpen(false);
            setFullscreenOpen(false);
            setWrapCheckedIds([]);
            setWrapNote(ft.note || '');
            setWrapOpen(true);
          }}
          onDismiss={() => setCelebrateOpen(false)}
        />
      )}
    </div>
  );
}
