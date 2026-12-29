import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Bell,
  BellOff,
  BookMarked,
  Check,
  CheckCircle2,
  Circle,
  Flame,
  Layers,
  Lock,
  Maximize2,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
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
import {FullscreenFocusOverlay} from './FullscreenFocusOverlay';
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
  onSetStudyNotificationsEnabled: (enabled: boolean) => void;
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
  onSetStudyNotificationsEnabled,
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

  // Android permissions state (Notifications, Live Updates promotion, Do Not Disturb)
  const isNativeAndroid =
    typeof window !== 'undefined' && Boolean(window.CATrackerBridge?.isAndroidApp?.());
  const [notifGranted, setNotifGranted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.CATrackerBridge?.hasNotificationPermission) {
      return Boolean(window.CATrackerBridge.hasNotificationPermission());
    }
    if ('Notification' in window) {
      return Notification.permission === 'granted';
    }
    return false;
  });
  const [promotedAllowed, setPromotedAllowed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.CATrackerBridge?.canPostPromotedNotifications) {
      return Boolean(window.CATrackerBridge.canPostPromotedNotifications());
    }
    return true;
  });
  const [dndGranted, setDndGranted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.CATrackerBridge?.hasDndPermission?.());
  });
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [showOverLockScreen, setShowOverLockScreen] = useState(true);
  const [accessSheet, setAccessSheet] = useState<null | 'dnd' | 'liveUpdate' | 'lockScreen'>(null);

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

  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 400);
    return () => clearInterval(id);
  }, []);

  // Listen for native Android notification, DND, and Live Update permission updates
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{granted?: boolean}>).detail;
      const granted =
        typeof detail?.granted === 'boolean'
          ? detail.granted
          : Boolean(window.CATrackerBridge?.hasNotificationPermission?.());
      setNotifGranted(granted);
      if (granted) {
        onSetStudyNotificationsEnabled(true);
      }
    };
    const onPermsChanged = (ev: Event) => {
      const d = (ev as CustomEvent<{dndGranted?: boolean; promotedAllowed?: boolean}>).detail;
      if (typeof d?.dndGranted === 'boolean') setDndGranted(d.dndGranted);
      if (typeof d?.promotedAllowed === 'boolean') setPromotedAllowed(d.promotedAllowed);
      if (window.CATrackerBridge?.hasNotificationPermission) {
        setNotifGranted(Boolean(window.CATrackerBridge.hasNotificationPermission()));
      }
    };
    window.addEventListener('catracker-notif-permission', handler);
    window.addEventListener('catracker-permissions-changed', onPermsChanged);
    return () => {
      window.removeEventListener('catracker-notif-permission', handler);
      window.removeEventListener('catracker-permissions-changed', onPermsChanged);
    };
  }, [onSetStudyNotificationsEnabled]);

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
      ? ((elapsedMs % 60000) / 60000) * 100
      : Math.min(100, (elapsedMs / Math.max(1, targetMs)) * 100);
  const elapsedMinutesCount = Math.floor(elapsedMs / 60000) + 1;
  const etaTimeLabel =
    ft.mode === 'deepWork' && modeClock.running && displayMs > 0
      ? new Date(tickNow + displayMs).toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      : null;
  const stopwatchStartedLabel =
    ft.mode === 'stopwatch' && modeClock.running && modeClock.startedAt
      ? new Date(modeClock.startedAt - modeClock.accumulatedMs).toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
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

  // Trigger wrap-up sheet automatically when the active countdown hits 00:00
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
      setWrapCheckedIds([]);
      setWrapNote(ft.note || '');
      setWrapOpen(true);
    }
  }, [ft.mode, modeClock.running, ft.note, elapsedMs, targetMs, onStartPause]);

  // Reset per-mode autoPrompt guard when that mode resets
  useEffect(() => {
    if (elapsedMs === 0) {
      autoPromptedRef.current[ft.mode] = false;
    }
  }, [elapsedMs, ft.mode]);

  // Sync immersive full-screen + call-screen lock-screen overlay mode to native Android
  useEffect(() => {
    window.CATrackerBridge?.setFocusFullscreenMode?.(fullscreenOpen, showOverLockScreen);
    return () => {
      if (fullscreenOpen) {
        window.CATrackerBridge?.setFocusFullscreenMode?.(false, false);
      }
    };
  }, [fullscreenOpen, showOverLockScreen]);

  // Sync Android Do Not Disturb with active running timer when user turned the DND pill on
  const dndActiveForTimer = Boolean(state.studyDndEnabled) && (!isNativeAndroid || dndGranted);
  useEffect(() => {
    const bridge = window.CATrackerBridge;
    if (!bridge?.setDndEnabled || !isNativeAndroid || !dndGranted) return;
    if (dndActiveForTimer && modeClock.running) {
      bridge.setDndEnabled(true);
    } else if (!modeClock.running) {
      bridge.setDndEnabled(false);
    }
  }, [dndActiveForTimer, modeClock.running, isNativeAndroid, dndGranted]);

  // Live Update notification sync inside Android APK (Pixel 8a descending / ascending status-bar pill)
  const notificationsActive = state.studyNotificationsEnabled && (!isNativeAndroid || notifGranted);
  const clockSecKey = Math.floor(displayMs / 1000);
  const modeLabel = ft.mode === 'deepWork' ? 'Deep Flow' : 'Stopwatch';
  useEffect(() => {
    const bridge = window.CATrackerBridge;
    if (!bridge?.updateLiveStudyNotification && !bridge?.showStudyNotification) return;
    if (!notificationsActive) {
      bridge.cancelStudyNotification?.();
      return;
    }
    if (activeFocusPaper && (modeClock.running || elapsedMs >= 1000)) {
      const objLabel =
        ft.objectives.length > 0
          ? `${ft.objectives.length} objective${ft.objectives.length > 1 ? 's' : ''} · ${ft.objectives
              .slice(0, 2)
              .map((o) => o.label)
              .join(', ')}`
          : KIND_LABEL[ft.kind];
      const isCountdown = ft.mode === 'deepWork';
      const nowEpoch = Date.now();
      const targetEndEpochMs = isCountdown ? nowEpoch + Math.max(0, targetMs - elapsedMs) : 0;
      const startedEpochMs =
        modeClock.running && modeClock.startedAt
          ? modeClock.startedAt - modeClock.accumulatedMs
          : nowEpoch - elapsedMs;
      try {
        if (bridge.updateLiveStudyNotification) {
          bridge.updateLiveStudyNotification(
            activeFocusPaper.name,
            objLabel,
            modeLabel,
            formatClock(displayMs),
            focusProgress,
            modeClock.running,
            isCountdown,
            targetEndEpochMs,
            startedEpochMs
          );
        } else {
          bridge.showStudyNotification?.(
            activeFocusPaper.name,
            objLabel,
            formatClock(displayMs),
            modeClock.running
          );
        }
      } catch {
        // ignore bridge failures
      }
    } else if (elapsedMs === 0 && !modeClock.running) {
      bridge.cancelStudyNotification?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeClock.running, clockSecKey, ft.mode, ft.paperId, ft.kind, ft.objectives.length, notificationsActive, activeFocusPaper]);

  const handleToggleDndPill = () => {
    if (state.studyDndEnabled && (!isNativeAndroid || dndGranted)) {
      onSetStudyDndEnabled(false);
      window.CATrackerBridge?.setDndEnabled?.(false);
      showToast('Do Not Disturb link turned off');
      return;
    }
    if (isNativeAndroid && !dndGranted) {
      setAccessSheet('dnd');
      return;
    }
    onSetStudyDndEnabled(true);
    if (isNativeAndroid && modeClock.running) {
      window.CATrackerBridge?.setDndEnabled?.(true);
    }
    showToast('Do Not Disturb turns on while focusing');
  };

  // Listen for native Android notification action buttons (Pause/Resume, Reset, Finish)
  useEffect(() => {
    const onTimerAction = (ev: Event) => {
      const detail = (ev as CustomEvent<{action?: string}>).detail;
      const action = detail?.action;
      if (action === 'toggle') {
        triggerHaptic('confirm', 12);
        onStartPause(ft.mode);
      } else if (action === 'reset') {
        triggerHaptic('tap', 10);
        autoPromptedRef.current[ft.mode] = false;
        onReset(ft.mode);
      } else if (action === 'finish') {
        triggerHaptic('confirm', 14);
        if (modeClock.running) onStartPause(ft.mode);
        setWrapCheckedIds([]);
        setWrapNote(ft.note || '');
        setWrapOpen(true);
      }
    };
    window.addEventListener('catracker-timer-action', onTimerAction);
    return () => window.removeEventListener('catracker-timer-action', onTimerAction);
  }, [ft.mode, ft.note, modeClock.running, onStartPause, onReset]);

  // Toggle pill for live notifications (replaces old preview pill)
  const handleToggleNotifications = () => {
    if (notificationsActive) {
      onSetStudyNotificationsEnabled(false);
      showToast('Study notifications turned off');
      return;
    }
    if (isNativeAndroid && !notifGranted) {
      window.CATrackerBridge?.requestNotificationPermission?.();
      onSetStudyNotificationsEnabled(true);
      return;
    }
    if (!isNativeAndroid && 'Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission?.().then((res) => {
        setNotifGranted(res === 'granted');
        onSetStudyNotificationsEnabled(res === 'granted');
        showToast(res === 'granted' ? 'Notifications enabled' : 'Permission declined');
      });
      return;
    }
    onSetStudyNotificationsEnabled(true);
    showToast('Study notifications enabled');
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

          {/* Calm Material 3 Expressive Timer Hero with Full-Screen Expand Icon */}
          <div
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
                onClick={() => {
                  triggerHaptic('confirm', 10);
                  setFullscreenOpen(true);
                }}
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
                  {/* 60-second cadence bar with quarter ticks — zero fake countdown bar */}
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
                    {[25, 50, 75].map((tick) => (
                      <span
                        key={tick}
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-px"
                        style={{left: `${tick}%`, backgroundColor: 'rgba(255,255,255,0.45)'}}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[10.5px] font-semibold opacity-70 tabular-nums-expressive">
                    <span>
                      {elapsedMs > 0 ? `Minute ${elapsedMinutesCount}` : '0s · 15 · 30 · 45 · 60'}
                    </span>
                    <span>
                      {stopwatchStartedLabel
                        ? `Started at ${stopwatchStartedLabel}`
                        : 'Open-ended stopwatch'}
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

            {/* Quick Access Pills: Live Updates & Do Not Disturb */}
            <div className="w-full mt-5 space-y-2.5 text-left">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className="h-10 px-3 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 press-scale transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: notificationsActive
                      ? modeClock.running
                        ? 'var(--m3-surface-container-lowest)'
                        : 'var(--m3-primary-container)'
                      : modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 55%, transparent)'
                      : 'var(--m3-surface-container-highest)',
                    color: notificationsActive
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {notificationsActive ? (
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    {notificationsActive ? 'Live chip on' : 'Live chip off'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleDndPill}
                  className="h-10 px-3 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 press-scale transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: dndActiveForTimer
                      ? modeClock.running
                        ? 'var(--m3-surface-container-lowest)'
                        : 'var(--m3-secondary-container)'
                      : modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 55%, transparent)'
                      : 'var(--m3-surface-container-highest)',
                    color: dndActiveForTimer
                      ? 'var(--m3-on-secondary-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {dndActiveForTimer ? 'DND on focus' : 'DND off'}
                  </span>
                </button>
              </div>

              {isNativeAndroid && notificationsActive && !promotedAllowed && (
                <button
                  type="button"
                  onClick={() => setAccessSheet('liveUpdate')}
                  className="w-full rounded-[18px] px-3.5 py-2.5 text-left text-[11px] font-semibold flex items-center justify-between gap-2 press-scale"
                  style={{
                    backgroundColor: 'var(--m3-tertiary-container)',
                    color: 'var(--m3-on-tertiary-container)',
                  }}
                >
                  <span>Enable status-bar Live Updates in Android settings</span>
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                </button>
              )}

              {notificationsActive && (
                <div
                  className="rounded-[24px] p-3.5 space-y-2.5 border transition-all"
                  style={{
                    backgroundColor: modeClock.running
                      ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 94%, transparent)'
                      : 'var(--m3-surface-container)',
                    borderColor: modeClock.running
                      ? 'color-mix(in srgb, var(--m3-primary) 26%, transparent)'
                      : 'var(--m3-outline-variant)',
                    color: 'var(--m3-on-surface)',
                  }}
                >
                  {/* Pixel 8a Android 16 Status-Bar Live Update Pill preview */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-[9px] flex items-center justify-center text-[9.5px] font-extrabold font-display shrink-0"
                        style={{
                          backgroundColor: 'var(--m3-primary)',
                          color: 'var(--m3-on-primary)',
                        }}
                      >
                        CA
                      </span>
                      <span
                        className="text-[10.5px] font-bold truncate"
                        style={{color: 'var(--m3-on-surface-variant)'}}
                      >
                        {modeLabel} · {ft.mode === 'deepWork' ? 'Counting down ↓' : 'Counting up ↑'}
                      </span>
                    </div>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold font-display tabular-nums-expressive shrink-0"
                      style={{
                        backgroundColor: modeClock.running
                          ? ft.mode === 'deepWork'
                            ? 'var(--m3-primary)'
                            : 'var(--m3-tertiary)'
                          : 'var(--m3-surface-container-highest)',
                        color: modeClock.running
                          ? ft.mode === 'deepWork'
                            ? 'var(--m3-on-primary)'
                            : 'var(--m3-on-tertiary)'
                          : 'var(--m3-on-surface)',
                      }}
                    >
                      {formatClock(displayMs)}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="text-[13px] font-bold truncate">{activeFocusPaper.name}</div>
                    <div
                      className="text-[11px] truncate"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      {ft.objectives.length > 0
                        ? `${ft.objectives.length} objective${ft.objectives.length > 1 ? 's' : ''} · ${ft.objectives
                            .slice(0, 2)
                            .map((o) => o.label)
                            .join(', ')}`
                        : KIND_LABEL[ft.kind]}
                    </div>
                  </div>

                  <ExpressiveProgress
                    value={focusProgress}
                    height={5}
                    tone={
                      modeClock.running
                        ? ft.mode === 'deepWork'
                          ? 'primary'
                          : 'secondary'
                        : 'secondary'
                    }
                  />

                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onStartPause(ft.mode)}
                      className="h-8 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 press-scale"
                      style={{
                        backgroundColor: modeClock.running
                          ? 'var(--m3-tertiary-container)'
                          : 'var(--m3-primary-container)',
                        color: modeClock.running
                          ? 'var(--m3-on-tertiary-container)'
                          : 'var(--m3-on-primary-container)',
                      }}
                    >
                      {modeClock.running ? (
                        <>
                          <Pause className="w-3 h-3 fill-current" /> Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" /> Resume
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetTimer}
                      className="h-8 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 press-scale"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-highest)',
                        color: 'var(--m3-on-surface)',
                      }}
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenWrapSheet}
                      disabled={elapsedMs < 1000 && !modeClock.running}
                      className="h-8 rounded-full text-[11px] font-bold flex items-center justify-center gap-1 press-scale disabled:opacity-40"
                      style={{
                        backgroundColor: 'var(--m3-secondary-container)',
                        color: 'var(--m3-on-secondary-container)',
                      }}
                    >
                      <Save className="w-3 h-3" /> Finish
                    </button>
                  </div>
                </div>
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
            <div
              className="rounded-[28px] p-7 text-center space-y-3"
              style={{backgroundColor: 'var(--m3-surface-container-low)'}}
            >
              <div
                className="w-12 h-12 rounded-[18px] flex items-center justify-center mx-auto"
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)',
                }}
              >
                <Flame className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="text-[15px] font-bold font-display">No study logs yet</div>
                <p
                  className="text-[12px] leading-relaxed"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Complete a focus session or log study time manually to connect sessions with your papers.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewManualLog}
                className="h-10 px-5 rounded-full text-[12.5px] font-bold press-scale"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                Log first session
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {state.studyLogs.map((log) => {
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
              })}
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
      {/* Full-Screen Immersive Focus Overlay (covers status bar & shows above lock screen) */}
      {activeFocusPaper && (
        <FullscreenFocusOverlay
          open={fullscreenOpen}
          mode={ft.mode}
          running={modeClock.running}
          displayMs={displayMs}
          elapsedMs={elapsedMs}
          progressPct={focusProgress}
          paperName={activeFocusPaper.name}
          subtitle={
            ft.objectives.length > 0
              ? `${ft.objectives.length} objective${ft.objectives.length > 1 ? 's' : ''} selected`
              : KIND_LABEL[ft.kind]
          }
          objectives={ft.objectives}
          dndActive={dndActiveForTimer && modeClock.running}
          showOverLockScreen={showOverLockScreen}
          onToggleLockScreen={() => {
            triggerHaptic('tap', 8);
            if (!showOverLockScreen) {
              setAccessSheet('lockScreen');
            } else {
              setShowOverLockScreen(false);
            }
          }}
          onToggleDnd={handleToggleDndPill}
          onStartPause={() => onStartPause(ft.mode)}
          onReset={handleResetTimer}
          onFinish={() => {
            setFullscreenOpen(false);
            handleOpenWrapSheet();
          }}
          onExit={() => setFullscreenOpen(false)}
        />
      )}

      {/* Clear Permission / Access Rationale Bottom Sheet */}
      <PhoneBottomSheet
        open={Boolean(accessSheet)}
        onClose={() => setAccessSheet(null)}
        title={
          accessSheet === 'dnd'
            ? 'Do Not Disturb access'
            : accessSheet === 'liveUpdate'
            ? 'Live Update status-bar pill'
            : 'Show above lock screen'
        }
        subtitle="Why CA Tracker requests this access"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAccessSheet(null)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Not now
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('confirm', 12);
                const target = accessSheet;
                setAccessSheet(null);
                if (target === 'dnd') {
                  onSetStudyDndEnabled(true);
                  window.CATrackerBridge?.requestDndPermission?.();
                } else if (target === 'liveUpdate') {
                  window.CATrackerBridge?.openPromotedNotificationsSettings?.();
                } else if (target === 'lockScreen') {
                  setShowOverLockScreen(true);
                }
              }}
              className="px-5 py-2 text-sm font-bold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              {accessSheet === 'lockScreen' ? 'Enable' : 'Open settings'}
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">
          <div
            className="w-12 h-12 rounded-[18px] flex items-center justify-center"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            {accessSheet === 'dnd' ? (
              <Moon className="w-6 h-6" />
            ) : accessSheet === 'liveUpdate' ? (
              <Bell className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>
          <p className="text-[13px] leading-relaxed" style={{color: 'var(--m3-on-surface-variant)'}}>
            {accessSheet === 'dnd' &&
              'CA Tracker only toggles Android Do Not Disturb while your study focus timer is actively running, then restores your previous sound setting automatically when you pause, reset, or finish. No notification contents are ever read.'}
            {accessSheet === 'liveUpdate' &&
              'On Pixel 8a (Android 16+), Live Updates must be enabled in app notification settings so your running Deep Flow countdown (descending) or Stopwatch timer (ascending) appears as a live pill in the status bar.'}
            {accessSheet === 'lockScreen' &&
              'This keeps the full-screen focus canvas visible over your lock screen—like an active call screen—so when you wake your phone during a study block you immediately see your remaining time and quote without getting pulled into other apps.'}
          </p>
        </div>
      </PhoneBottomSheet>
    </div>
  );
}
