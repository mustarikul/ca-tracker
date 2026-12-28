import {useEffect, useState} from 'react';
import {
  Bell,
  Clock,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {
  ChapterPart,
  FocusMode,
  StudyEntryKind,
  StudyLogEntry,
  TrackerState,
} from '../../types/icab';
import {
  formatClock,
  formatDisplayDate,
  formatDurationCompact,
  todayISO,
} from '../../utils/calculations';
import {ContainedLoader, ExpressiveProgress, PhoneBottomSheet} from '../m3/M3Controls';
import {
  M3DatePickerSheet,
  M3DurationPickerSheet,
  M3TimePickerSheet,
} from '../m3/M3DateTimePickers';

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
    note?: string;
    isBreak?: boolean;
  }) => void;
  onStartPause: () => void;
  onReset: () => void;
  onSaveFocus: () => number;
  onAddLog: (entry: Omit<StudyLogEntry, 'id' | 'createdAt'>) => void;
  onUpdateLog: (id: string, patch: Partial<Omit<StudyLogEntry, 'id' | 'createdAt'>>) => void;
  onDeleteLog: (id: string) => void;
}

export function StudyScreen({
  state,
  onSetFocusConfig,
  onStartPause,
  onReset,
  onSaveFocus,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
}: StudyScreenProps) {
  const [subTab, setSubTab] = useState<'focus' | 'logs'>('focus');
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [savingNotice, setSavingNotice] = useState<string | null>(null);
  const [lockPreviewOpen, setLockPreviewOpen] = useState(false);

  // Duration picker for focus mode
  const [focusDurOpen, setFocusDurOpen] = useState(false);

  // Manual log / edit sheet
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState(todayISO());
  const [draftTime, setDraftTime] = useState('08:00');
  const [draftDuration, setDraftDuration] = useState(60);
  const [draftPaperId, setDraftPaperId] = useState('prof-aa');
  const [draftKind, setDraftKind] = useState<StudyEntryKind>('chapter');
  const [draftChapterNo, setDraftChapterNo] = useState<number>(1);
  const [draftPart, setDraftPart] = useState<ChapterPart>('contents');
  const [draftPastSession, setDraftPastSession] = useState(state.pastPaperSessions[0] || 'November 2026');
  const [draftNote, setDraftNote] = useState('');

  const [pickingLogDate, setPickingLogDate] = useState(false);
  const [pickingLogTime, setPickingLogTime] = useState(false);
  const [pickingLogDuration, setPickingLogDuration] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const ft = state.focusTimer;
  const elapsedMs = ft.accumulatedMs + (ft.running && ft.startedAt ? Math.max(0, tickNow - ft.startedAt) : 0);
  const targetMs = ft.targetMinutes * 60 * 1000;
  const displayMs = ft.mode === 'stopwatch' ? elapsedMs : Math.max(0, targetMs - elapsedMs);
  const focusProgress = ft.mode === 'stopwatch' ? Math.min(100, (elapsedMs / (60 * 60 * 1000)) * 100) : Math.min(100, (elapsedMs / Math.max(1, targetMs)) * 100);

  const studyablePapers = ICAB_PAPERS.filter((p) => !p.studyComingSoon);
  const activeFocusPaper = PAPER_BY_ID[ft.paperId] || studyablePapers[0];
  const draftPaper = PAPER_BY_ID[draftPaperId] || studyablePapers[0];

  const upcoming = state.sessions.find((s) => s.isUpcoming);

  const handleSaveFocus = () => {
    setSavingNotice('Saving session...');
    setTimeout(() => {
      const mins = onSaveFocus();
      setSavingNotice(`Logged ${mins}m study session`);
      setTimeout(() => setSavingNotice(null), 1800);
    }, 500);
  };

  const openNewManualLog = () => {
    setEditingLogId(null);
    setDraftDate(todayISO());
    setDraftTime('08:00');
    setDraftDuration(60);
    setDraftPaperId(ft.paperId || 'prof-aa');
    setDraftKind('chapter');
    setDraftChapterNo(1);
    setDraftPart('contents');
    setDraftPastSession(state.pastPaperSessions[0] || 'November 2026');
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
    setDraftPastSession(log.pastPaperSession || state.pastPaperSessions[0] || 'November 2026');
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
      source: editingLogId ? state.studyLogs.find((l) => l.id === editingLogId)?.source || 'manual' : 'manual',
    };
    if (editingLogId) {
      onUpdateLog(editingLogId, payload);
    } else {
      onAddLog(payload);
    }
    setLogSheetOpen(false);
  };

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Study</h1>
          <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
            Focus mode & session hour tracking
          </p>
        </div>
        <button
          type="button"
          onClick={openNewManualLog}
          className="h-9 px-3.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          Log manually
        </button>
      </div>

      {/* Sub-tabs */}
      <div
        className="flex p-1 rounded-full gap-1"
        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
      >
        <button
          type="button"
          onClick={() => setSubTab('focus')}
          className="flex-1 h-8 rounded-full text-[12px] font-semibold transition-all"
          style={{
            backgroundColor: subTab === 'focus' ? 'var(--m3-surface-container-lowest)' : 'transparent',
            color: subTab === 'focus' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
          }}
        >
          Focus Session
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logs')}
          className="flex-1 h-8 rounded-full text-[12px] font-semibold transition-all"
          style={{
            backgroundColor: subTab === 'logs' ? 'var(--m3-surface-container-lowest)' : 'transparent',
            color: subTab === 'logs' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
          }}
        >
          Logs ({state.studyLogs.length})
        </button>
      </div>

      {subTab === 'focus' && (
        <div className="space-y-4">
          {/* Focus Mode Selector */}
          <div className="flex items-center justify-between gap-1.5">
            {(
              [
                {id: 'pomodoro', label: 'Pomodoro'},
                {id: 'deepWork', label: 'Deep Flow'},
                {id: 'stopwatch', label: 'Stopwatch'},
              ] as const
            ).map((m) => {
              const active = ft.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onSetFocusConfig({
                      mode: m.id,
                      targetMinutes: m.id === 'pomodoro' ? 25 : m.id === 'deepWork' ? 50 : ft.targetMinutes,
                    })
                  }
                  className="flex-1 h-8 rounded-full text-[11px] font-semibold transition-colors"
                  style={{
                    backgroundColor: active
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-low)',
                    color: active
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Ambient Breathing Morphing Timer Orb */}
          <div
            className="rounded-[32px] py-7 px-4 flex flex-col items-center justify-center relative overflow-hidden"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="relative w-52 h-52 flex items-center justify-center">
              <div
                className={`absolute inset-2 animate-m3-blob ${
                  ft.running ? 'animate-m3-breathe' : 'opacity-80'
                }`}
                style={{
                  background: ft.isBreak
                    ? 'var(--m3-success-container)'
                    : 'var(--m3-primary-container)',
                }}
              />
              <div
                className={`absolute inset-6 animate-m3-blob ${ft.running ? '' : 'opacity-90'}`}
                style={{
                  animationDirection: 'reverse',
                  animationDuration: '11s',
                  backgroundColor: 'var(--m3-surface-container-lowest)',
                  opacity: 0.72,
                }}
              />
              <div className="relative z-10 text-center space-y-1">
                <p
                  className="text-[11px] font-semibold"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {ft.running ? (ft.isBreak ? 'Resting gently' : 'Focusing now') : ft.mode === 'stopwatch' ? 'Stopwatch ready' : 'Ready to focus'}
                </p>
                <div className="text-[44px] font-bold tracking-tight leading-none tabular-nums-expressive">
                  {formatClock(displayMs)}
                </div>
                {ft.mode !== 'stopwatch' && (
                  <button
                    type="button"
                    onClick={() => setFocusDurOpen(true)}
                    className="text-[11px] font-semibold underline tabular-nums-expressive pt-1"
                    style={{color: 'var(--m3-primary)'}}
                  >
                    Target: {ft.targetMinutes}m (edit)
                  </button>
                )}
              </div>
            </div>

            {ft.mode !== 'stopwatch' && (
              <div className="w-48 mt-2">
                <ExpressiveProgress
                  value={focusProgress}
                  height={6}
                  tone={ft.isBreak ? 'success' : 'primary'}
                />
              </div>
            )}

            {/* Playback controls */}
            <div className="flex items-center gap-3 mt-5">
              <button
                type="button"
                onClick={onReset}
                className="w-11 h-11 rounded-full flex items-center justify-center press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onStartPause}
                className="h-14 px-8 rounded-[24px] text-[15px] font-bold flex items-center gap-2 press-scale shadow-md transition-all"
                style={{
                  backgroundColor: ft.running ? 'var(--m3-tertiary)' : 'var(--m3-primary)',
                  color: ft.running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
                }}
              >
                {ft.running ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" /> Start
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveFocus}
                disabled={elapsedMs < 1000 && !ft.running}
                className="w-11 h-11 rounded-full flex items-center justify-center press-scale disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--m3-secondary-container)',
                  color: 'var(--m3-on-secondary-container)',
                }}
                aria-label="Save study session"
              >
                <Save className="w-4 h-4" />
              </button>
            </div>

            {savingNotice && (
              <div className="mt-4">
                <ContainedLoader size="sm" label={savingNotice} />
              </div>
            )}

            <button
              type="button"
              onClick={() => setLockPreviewOpen(true)}
              className="mt-4 text-[11px] font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-full"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              <Bell className="w-3.5 h-3.5" />
              Preview lock-screen notification
            </button>
          </div>

          {/* What I am studying selector */}
          <div
            className="rounded-[24px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="text-[12px] font-semibold">Studying right now</div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={ft.paperId}
                onChange={(e) => {
                  const nextPaper = PAPER_BY_ID[e.target.value];
                  onSetFocusConfig({
                    paperId: e.target.value,
                    kind: nextPaper?.caseStudyOnly ? 'caseStudy' : 'chapter',
                    chapterNo: 1,
                  });
                }}
                className="h-10 px-3 rounded-xl text-[12px] border outline-none col-span-2"
                style={{
                  backgroundColor: 'var(--m3-surface-container-lowest)',
                  borderColor: 'var(--m3-outline-variant)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                {studyablePapers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </select>

              {!activeFocusPaper.caseStudyOnly && (
                <>
                  <select
                    value={ft.kind}
                    onChange={(e) => onSetFocusConfig({kind: e.target.value as StudyEntryKind})}
                    className="h-10 px-3 rounded-xl text-[12px] border outline-none"
                    style={{
                      backgroundColor: 'var(--m3-surface-container-lowest)',
                      borderColor: 'var(--m3-outline-variant)',
                      color: 'var(--m3-on-surface)',
                    }}
                  >
                    <option value="chapter">Chapter</option>
                    <option value="pastPaper">Past paper</option>
                  </select>

                  {ft.kind === 'chapter' ? (
                    <select
                      value={ft.chapterPart || 'contents'}
                      onChange={(e) =>
                        onSetFocusConfig({chapterPart: e.target.value as ChapterPart})
                      }
                      className="h-10 px-3 rounded-xl text-[12px] border outline-none"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-lowest)',
                        borderColor: 'var(--m3-outline-variant)',
                        color: 'var(--m3-on-surface)',
                      }}
                    >
                      <option value="contents">Contents</option>
                      <option value="interactive">Interactive Q</option>
                      <option value="selfTest">Self-Test</option>
                    </select>
                  ) : (
                    <select
                      value={ft.pastPaperSession || state.pastPaperSessions[0]}
                      onChange={(e) => onSetFocusConfig({pastPaperSession: e.target.value})}
                      className="h-10 px-3 rounded-xl text-[12px] border outline-none"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-lowest)',
                        borderColor: 'var(--m3-outline-variant)',
                        color: 'var(--m3-on-surface)',
                      }}
                    >
                      {state.pastPaperSessions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}

                  {ft.kind === 'chapter' && (
                    <select
                      value={ft.chapterNo || 1}
                      onChange={(e) => onSetFocusConfig({chapterNo: Number(e.target.value)})}
                      className="h-10 px-3 rounded-xl text-[12px] border outline-none col-span-2"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-lowest)',
                        borderColor: 'var(--m3-outline-variant)',
                        color: 'var(--m3-on-surface)',
                      }}
                    >
                      {activeFocusPaper.chapters.map((ch) => (
                        <option key={ch.no} value={ch.no}>
                          Ch {ch.no}: {ch.title}
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>

            <input
              type="text"
              value={ft.note}
              onChange={(e) => onSetFocusConfig({note: e.target.value})}
              placeholder="Optional note (what you want to finish)..."
              className="w-full h-10 px-3 rounded-xl text-[12px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />
          </div>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="space-y-3.5">
          {/* Upcoming session target paper study progress */}
          {upcoming && upcoming.entries.length > 0 && (
            <div
              className="rounded-[24px] p-4 space-y-2.5"
              style={{backgroundColor: 'var(--m3-surface-container-low)'}}
            >
              <div className="text-[12px] font-semibold">
                {upcoming.name} target papers progress
              </div>
              {upcoming.entries.map((entry) => {
                const paper = PAPER_BY_ID[entry.paperId];
                if (!paper) return null;
                const mins = state.studyLogs
                  .filter((l) => l.paperId === entry.paperId)
                  .reduce((sum, l) => sum + l.durationMinutes, 0);
                const goalHours = state.paperPrep[entry.paperId]?.targetHours || 40;
                return (
                  <div key={entry.paperId} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium truncate pr-2">{paper.name}</span>
                      <span className="tabular-nums-expressive shrink-0 font-semibold">
                        {formatDurationCompact(mins)} / {goalHours}h
                      </span>
                    </div>
                    <ExpressiveProgress value={mins / 60} max={goalHours} height={6} />
                  </div>
                );
              })}
            </div>
          )}

          {/* Study entries list */}
          <div className="space-y-2">
            {state.studyLogs.map((log) => {
              const paper = PAPER_BY_ID[log.paperId];
              return (
                <div
                  key={log.id}
                  className="rounded-[20px] p-3.5 flex items-start justify-between gap-2"
                  style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] tabular-nums-expressive" style={{color: 'var(--m3-on-surface-variant)'}}>
                      {formatDisplayDate(log.date)} · {log.startTime} ·{' '}
                      {log.source === 'focus' ? 'Focus' : 'Manual'}
                    </div>
                    <div className="text-[13px] font-semibold mt-0.5 truncate">
                      {paper?.shortName || log.paperId} ·{' '}
                      {log.kind === 'chapter'
                        ? `Ch ${log.chapterNo} (${log.chapterPart === 'contents' ? 'Contents' : log.chapterPart === 'interactive' ? 'IQ' : 'Self-Test'})`
                        : log.kind === 'pastPaper'
                        ? `Past paper: ${log.pastPaperSession}`
                        : log.kind === 'caseStudy'
                        ? `Case: ${log.pastPaperSession || 'Practice'}`
                        : 'Study'}
                    </div>
                    {log.note && (
                      <p className="text-[11px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                        {log.note}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className="text-[13px] font-bold tabular-nums-expressive"
                      style={{color: 'var(--m3-primary)'}}
                    >
                      {formatDurationCompact(log.durationMinutes)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditLog(log)}
                        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label="Edit log"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLog(log.id)}
                        className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
                        aria-label="Delete log"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lock Screen Notification Preview */}
      <PhoneBottomSheet
        open={lockPreviewOpen}
        onClose={() => setLockPreviewOpen(false)}
        title="Lock screen notification"
        subtitle="Foreground service keeps running while locked"
      >
        <div
          className="rounded-[26px] p-5 space-y-4 text-white"
          style={{
            background: 'linear-gradient(155deg, #2B1012 0%, #150B0B 100%)',
          }}
        >
          <div className="text-center pt-1 pb-2">
            <div className="text-[11px] opacity-70">Sunday, 27 Dec</div>
            <div className="text-[48px] font-light tracking-tight leading-none tabular-nums-expressive">
              22:18
            </div>
          </div>
          <div
            className="rounded-[22px] p-3.5 space-y-2.5"
            style={{backgroundColor: 'rgba(255,255,255,0.12)'}}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> CA Tracker · Focus Timer
              </span>
              <span className="opacity-75 tabular-nums-expressive">
                {ft.running ? 'Running' : 'Paused'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[14px] font-bold">{activeFocusPaper.name}</div>
                <div className="text-[11px] opacity-80">
                  {ft.kind === 'chapter' ? `Chapter ${ft.chapterNo || 1}` : ft.pastPaperSession || 'Past Paper'}
                </div>
              </div>
              <div className="text-[22px] font-bold tabular-nums-expressive">
                {formatClock(displayMs)}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onStartPause}
                className="flex-1 h-8 rounded-full text-[11px] font-semibold"
                style={{backgroundColor: 'rgba(255,255,255,0.2)'}}
              >
                {ft.running ? 'Pause' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveFocus();
                  setLockPreviewOpen(false);
                }}
                className="flex-1 h-8 rounded-full text-[11px] font-semibold"
                style={{backgroundColor: '#FFB4AB', color: '#690008'}}
              >
                Finish & Save
              </button>
            </div>
          </div>
        </div>
      </PhoneBottomSheet>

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
              className="text-left p-2.5 rounded-xl border"
              style={{backgroundColor: 'var(--m3-surface-container-high)', borderColor: 'var(--m3-outline-variant)'}}
            >
              <span className="text-[10px] block" style={{color: 'var(--m3-on-surface-variant)'}}>Date</span>
              <span className="text-[12px] font-semibold tabular-nums-expressive">
                {draftDate.slice(5)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPickingLogTime(true)}
              className="text-left p-2.5 rounded-xl border"
              style={{backgroundColor: 'var(--m3-surface-container-high)', borderColor: 'var(--m3-outline-variant)'}}
            >
              <span className="text-[10px] block" style={{color: 'var(--m3-on-surface-variant)'}}>Start</span>
              <span className="text-[12px] font-semibold tabular-nums-expressive">{draftTime}</span>
            </button>
            <button
              type="button"
              onClick={() => setPickingLogDuration(true)}
              className="text-left p-2.5 rounded-xl border"
              style={{backgroundColor: 'var(--m3-surface-container-high)', borderColor: 'var(--m3-outline-variant)'}}
            >
              <span className="text-[10px] block" style={{color: 'var(--m3-on-surface-variant)'}}>Duration</span>
              <span className="text-[12px] font-semibold tabular-nums-expressive">
                {formatDurationCompact(draftDuration)}
              </span>
            </button>
          </div>

          <select
            value={draftPaperId}
            onChange={(e) => setDraftPaperId(e.target.value)}
            className="w-full h-10 px-3 rounded-xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
              color: 'var(--m3-on-surface)',
            }}
          >
            {studyablePapers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={draftKind}
              onChange={(e) => setDraftKind(e.target.value as StudyEntryKind)}
              className="h-10 px-3 rounded-xl text-[12px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
                color: 'var(--m3-on-surface)',
              }}
            >
              <option value="chapter">Chapter</option>
              <option value="pastPaper">Past paper</option>
              <option value="caseStudy">Case study</option>
            </select>

            {draftKind === 'chapter' ? (
              <select
                value={draftPart}
                onChange={(e) => setDraftPart(e.target.value as ChapterPart)}
                className="h-10 px-3 rounded-xl text-[12px] border outline-none"
                style={{
                  backgroundColor: 'var(--m3-surface-container-lowest)',
                  borderColor: 'var(--m3-outline-variant)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                <option value="contents">Contents</option>
                <option value="interactive">Interactive Q</option>
                <option value="selfTest">Self-Test</option>
              </select>
            ) : (
              <select
                value={draftPastSession}
                onChange={(e) => setDraftPastSession(e.target.value)}
                className="h-10 px-3 rounded-xl text-[12px] border outline-none"
                style={{
                  backgroundColor: 'var(--m3-surface-container-lowest)',
                  borderColor: 'var(--m3-outline-variant)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                {state.pastPaperSessions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>

          {draftKind === 'chapter' && (
            <select
              value={draftChapterNo}
              onChange={(e) => setDraftChapterNo(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl text-[12px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
                color: 'var(--m3-on-surface)',
              }}
            >
              {draftPaper.chapters.map((ch) => (
                <option key={ch.no} value={ch.no}>
                  Ch {ch.no}: {ch.title}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            value={draftNote}
            onChange={(e) => setDraftNote(e.target.value)}
            placeholder="Session notes..."
            className="w-full h-10 px-3 rounded-xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
        </div>
      </PhoneBottomSheet>

      {/* Built-in M3 Expressive Date, Time, and Duration Pickers */}
      <M3DurationPickerSheet
        open={focusDurOpen}
        onClose={() => setFocusDurOpen(false)}
        title="Focus session length"
        minutes={ft.targetMinutes}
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
    </div>
  );
}
