import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatGradeFull,
  GRADE_DEFS,
  GRADE_ORDER,
  ICAB_PAPERS,
  PAPER_BY_ID,
} from '../../data/icabCurriculum';
import {triggerHaptic} from '../../utils/haptics';
import {ICABGrade, SessionEntryStatus, TrackerState} from '../../types/icab';
import {
  canBeActiveUpcomingSession,
  checkEligibility,
  comparePapersByLevelAndOrder,
  computePaperStatuses,
  formatDisplayDate,
  formatShortDate,
  getActiveUpcomingSession,
  getSuggestedUpcomingSessions,
  getUpcomingSessionCountdown,
  hasSessionEnded,
  inferSessionStartDateFromName,
  isUnknownSessionLabel,
  todayISO,
} from '../../utils/calculations';
import {M3RadialProgress, M3SegmentedTabs, PhoneBottomSheet} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';
import {M3ConfirmDialog, M3PickerField, M3SelectOption, M3SelectSheet} from '../m3/M3Pickers';
import {M3EmptyState} from '../m3/M3EmptyState';

interface SessionsScreenProps {
  state: TrackerState;
  initialTab?: 'upcoming' | 'results' | 'failures';
  onClearInitialTab?: () => void;
  onUpdateSessionDate: (sessionId: string, startDate: string) => void;
  onUpdateSession: (
    sessionId: string,
    patch: {
      name?: string;
      startDate?: string;
      endDate?: string;
      isUpcoming?: boolean;
    }
  ) => void;
  onUpsertEntry: (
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
  ) => void;
  onRemoveEntry: (sessionId: string, paperId: string) => void;
  onAddSession: (
    name: string,
    startDate: string,
    isUpcoming?: boolean,
    extras?: {endDate?: string}
  ) => string;
  onAddSessionLabel?: (label: string) => void;
  onSetActiveUpcoming: (sessionId: string) => void;
  onAddImprovement: (sessionId: string, paperId: string, text: string) => void;
  onToggleImprovement: (sessionId: string, paperId: string, pointId: string) => void;
  onDeleteImprovement: (sessionId: string, paperId: string, pointId: string) => void;
  onOpenPaperChecklist: (paperId: string) => void;
}

export function SessionsScreen({
  state,
  initialTab,
  onClearInitialTab,
  onUpdateSessionDate,
  onUpdateSession,
  onUpsertEntry,
  onRemoveEntry,
  onAddSession,
  onAddSessionLabel,
  onSetActiveUpcoming,
  onAddImprovement,
  onToggleImprovement,
  onDeleteImprovement,
  onOpenPaperChecklist,
}: SessionsScreenProps) {
  const [tab, setTab] = useState<'upcoming' | 'results' | 'failures'>('upcoming');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      onClearInitialTab?.();
    }
  }, [initialTab, onClearInitialTab]);

  const [pickingSessionDateId, setPickingSessionDateId] = useState<string | null>(null);
  const [pickingPaperDate, setPickingPaperDate] = useState<{
    sessionId: string;
    paperId: string;
    value: string;
  } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [eligibilityWarn, setEligibilityWarn] = useState<{
    paperId: string;
    reasons: string[];
    provisional: boolean;
  } | null>(null);

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    () =>
      getActiveUpcomingSession(state.sessions)?.id ||
      state.sessions[state.sessions.length - 1]?.id ||
      ''
  );
  const [resultsFilter, setResultsFilter] = useState<string>('all');
  const [gradeModal, setGradeModal] = useState<{sessionId: string; paperId: string} | null>(null);
  const [modalMode, setModalMode] = useState<'planned' | 'pending' | 'graded'>('graded');
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionDate, setNewSessionDate] = useState(() => todayISO());
  const [newSessionEndDate, setNewSessionEndDate] = useState('');
  const [newSessionUpcoming, setNewSessionUpcoming] = useState(
    () => !getActiveUpcomingSession(state.sessions)
  );
  const [pickingNewSessionField, setPickingNewSessionField] = useState<
    null | 'start' | 'end'
  >(null);
  const [confirmRemoveEntry, setConfirmRemoveEntry] = useState<{
    sessionId: string;
    paperId: string;
    paperName: string;
    sessionName: string;
  } | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editSessionName, setEditSessionName] = useState('');
  const [editSessionDate, setEditSessionDate] = useState(() => todayISO());
  const [editSessionEndDate, setEditSessionEndDate] = useState('');
  const [editSessionUpcoming, setEditSessionUpcoming] = useState(false);
  const [pickingEditSessionField, setPickingEditSessionField] = useState<
    null | 'start' | 'end'
  >(null);
  const [failureDrafts, setFailureDrafts] = useState<Record<string, string>>({});
  const [confirmDeletePoint, setConfirmDeletePoint] = useState<{
    sessionId: string;
    paperId: string;
    pointId: string;
    text: string;
  } | null>(null);

  // Anytime "Log past result / failure" sheet
  const [logPastOpen, setLogPastOpen] = useState(false);
  const [logPastMode, setLogPastMode] = useState<'any' | 'failure'>('any');
  const [pastSessionLabel, setPastSessionLabel] = useState(
    state.pastPaperSessions[0] || 'Unknown Session'
  );
  const [pastPaperId, setPastPaperId] = useState('');
  const [pastGradeChoice, setPastGradeChoice] = useState<ICABGrade | 'pending' | ''>('');
  const [pastNoteInput, setPastNoteInput] = useState('');
  const [pastNotes, setPastNotes] = useState<string[]>([]);
  const [pastPicker, setPastPicker] = useState<null | 'session' | 'paper' | 'grade'>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Ensure activeUpcoming NEVER falls back to an expired/past session
  const activeUpcoming = useMemo(
    () => getActiveUpcomingSession(state.sessions, now),
    [state.sessions, now]
  );
  const suggestedUpcoming = useMemo(
    () =>
      getSuggestedUpcomingSessions(
        now,
        state.sessions.map((s) => s.name),
        4
      ),
    [state.sessions, now]
  );
  const viewedSession =
    state.sessions.find((s) => s.id === selectedSessionId) ||
    activeUpcoming ||
    state.sessions[state.sessions.length - 1];

  useEffect(() => {
    if (resultsFilter === 'all') return;
    const match = state.sessions.find((s) => s.id === resultsFilter);
    if (!match || match.entries.length === 0) {
      setResultsFilter('all');
    }
  }, [state.sessions, resultsFilter]);

  const statuses = useMemo(() => computePaperStatuses(state.sessions), [state.sessions]);
  const countdown =
    activeUpcoming ? getUpcomingSessionCountdown(activeUpcoming.startDate, now) : null;
  const selectedIds = viewedSession ? viewedSession.entries.map((e) => e.paperId) : [];

  const handleToggleTargetPaper = (paperId: string) => {
    if (!viewedSession) return;
    const exists = viewedSession.entries.some((e) => e.paperId === paperId);
    if (exists) {
      const p = PAPER_BY_ID[paperId];
      setPickerOpen(false);
      setConfirmRemoveEntry({
        sessionId: viewedSession.id,
        paperId,
        paperName: p?.name || 'paper',
        sessionName: viewedSession.name,
      });
      return;
    }

    const st = statuses[paperId];
    const provisional = Boolean(st?.hasPendingResult);
    const elig = checkEligibility(paperId, statuses, selectedIds);

    if (!elig.eligible) {
      setEligibilityWarn({paperId, reasons: elig.missingReasons, provisional});
      return;
    }

    onUpsertEntry(viewedSession.id, paperId, {status: 'planned', provisional});
  };

  // Failures strictly C, D, E (never F!) — ordered by Level then canonical paper order
  const failureEntries = useMemo(
    () =>
      state.sessions
        .flatMap((session) =>
          session.entries
            .filter((e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame)
            .map((entry) => ({session, entry}))
        )
        .sort((a, b) => comparePapersByLevelAndOrder(a.entry.paperId, b.entry.paperId)),
    [state.sessions]
  );

  const openPaperSheet = (sessionId: string, paperId: string) => {
    const entry = state.sessions
      .find((s) => s.id === sessionId)
      ?.entries.find((e) => e.paperId === paperId);
    setModalMode(entry?.status || 'planned');
    setGradeModal({sessionId, paperId});
  };

  const sortedViewedEntries = useMemo(
    () =>
      viewedSession
        ? [...viewedSession.entries].sort((a, b) =>
            comparePapersByLevelAndOrder(a.paperId, b.paperId)
          )
        : [],
    [viewedSession]
  );

  const viewedEnded = viewedSession ? hasSessionEnded(viewedSession, now) : false;
  const viewedCanActivate = viewedSession ? canBeActiveUpcomingSession(viewedSession, now) : false;
  const viewedIsActiveUpcoming = Boolean(viewedSession && activeUpcoming?.id === viewedSession.id);

  const viewedStats = useMemo(() => {
    if (!viewedSession) return {passed: 0, failed: 0, pending: 0, planned: 0};
    let passed = 0;
    let failed = 0;
    let pending = 0;
    let planned = 0;
    for (const e of viewedSession.entries) {
      if (e.status === 'pending') pending++;
      else if (e.status === 'planned') planned++;
      else if (e.status === 'graded' && e.grade) {
        if (GRADE_DEFS[e.grade].countsAsPassed || (e.grade === 'cn' && e.conversionCompleted)) {
          passed++;
        } else if (GRADE_DEFS[e.grade].goesToHallOfShame) {
          failed++;
        }
      }
    }
    return {passed, failed, pending, planned};
  }, [viewedSession]);

  return (
    <div className="space-y-4 pb-28">
      <header className="pt-1">
        <h1 className="text-[24px] font-bold tracking-tight font-display">Sessions</h1>
        <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
          Explore sessions, results &amp; failures
        </p>
      </header>

      {/* Expressive sliding sub-tab switch */}
      <M3SegmentedTabs
        options={[
          {id: 'upcoming', label: 'Explore'},
          {id: 'results', label: 'Results'},
          {id: 'failures', label: `Failures (${failureEntries.length})`},
        ]}
        value={tab}
        onChange={(id) => setTab(id)}
        variant="primary"
      />

      {/* Session Timeline Rail (Explore tab only — Results has its own All + session filter rail) */}
      {tab === 'upcoming' && state.sessions.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto phone-scroll pb-0.5">
          {state.sessions.map((s) => {
            const active = viewedSession?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  triggerHaptic('tap', 8);
                  setSelectedSessionId(s.id);
                }}
                className="h-9 px-3.5 rounded-full text-[12px] font-semibold shrink-0 whitespace-nowrap flex items-center gap-1.5 press-scale transition-all"
                style={{
                  backgroundColor: active
                    ? 'var(--m3-primary)'
                    : 'var(--m3-surface-container-high)',
                  color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                }}
              >
                {s.name}
                {s.id === activeUpcoming?.id && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: active ? 'var(--m3-on-primary)' : 'var(--m3-primary)',
                    }}
                  />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              const shouldDefaultUpcoming = !activeUpcoming;
              setNewSessionUpcoming(shouldDefaultUpcoming);
              if (shouldDefaultUpcoming && suggestedUpcoming[0]) {
                setNewSessionName(suggestedUpcoming[0].name);
                setNewSessionDate(suggestedUpcoming[0].startDate);
              } else {
                setNewSessionName('');
                setNewSessionDate(todayISO());
              }
              setNewSessionEndDate('');
              setNewSessionOpen(true);
            }}
            className="h-9 px-3.5 rounded-full text-[12px] font-semibold shrink-0 flex items-center gap-1 press-scale"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>
      )}

      {/* Empty state when starting fresh with zero sessions */}
      {tab === 'upcoming' && state.sessions.length === 0 && (
        <M3EmptyState
          icon={<Calendar className="w-6 h-6" />}
          title="No exam sessions yet"
          description="Add your upcoming or past ICAB sitting to plan target papers and track exam results."
          actionLabel="Add exam session"
          actionIcon={<Plus className="w-4 h-4" />}
          onAction={() => {
            const shouldDefaultUpcoming = !activeUpcoming;
            setNewSessionUpcoming(shouldDefaultUpcoming);
            if (shouldDefaultUpcoming && suggestedUpcoming[0]) {
              setNewSessionName(suggestedUpcoming[0].name);
              setNewSessionDate(suggestedUpcoming[0].startDate);
            }
            setNewSessionOpen(true);
          }}
        />
      )}

      {/* EXPLORE / SESSION OVERVIEW TAB */}
      {tab === 'upcoming' && viewedSession && (
        <div className="space-y-3.5">
          <div
            className="rounded-[28px] p-5 space-y-3.5"
            style={{
              backgroundColor: viewedIsActiveUpcoming
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-low)',
              color: viewedIsActiveUpcoming
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold opacity-75">
                  {viewedIsActiveUpcoming
                    ? 'Active upcoming session · synced with Journey'
                    : viewedCanActivate
                    ? 'Future sitting'
                    : 'Past sitting'}
                </p>
                <h2 className="text-[22px] font-bold font-display leading-tight">
                  {viewedSession.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPickingSessionDateId(viewedSession.id)}
                className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1 press-scale shrink-0 tabular-nums-expressive"
                style={{
                  backgroundColor: viewedIsActiveUpcoming
                    ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 62%, var(--m3-primary-container))'
                    : 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                <Calendar className="w-3.5 h-3.5" />
                {isUnknownSessionLabel(viewedSession.name)
                  ? 'Date unknown'
                  : formatDisplayDate(viewedSession.startDate)}
              </button>
            </div>

            {viewedIsActiveUpcoming && countdown ? (
              countdown.isToday ? (
                <div className="flex items-center gap-2">
                  <span className="text-[28px] font-extrabold leading-none font-display">
                    Exam day
                  </span>
                </div>
              ) : (
                <div className="flex items-baseline gap-3 tabular-nums-expressive">
                  <div>
                    <span className="text-[32px] font-extrabold leading-none font-display">
                      {countdown.days}
                    </span>
                    <span className="text-[12px] font-semibold ml-1 opacity-75">
                      {countdown.days === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[20px] font-bold leading-none">{countdown.hours}</span>
                    <span className="text-[11px] font-semibold ml-0.5 opacity-75">h</span>
                  </div>
                  <div>
                    <span className="text-[20px] font-bold leading-none">{countdown.minutes}</span>
                    <span className="text-[11px] font-semibold ml-0.5 opacity-75">m</span>
                  </div>
                </div>
              )
            ) : (
              <div className="grid grid-cols-3 gap-2 text-center tabular-nums-expressive">
                {[
                  {label: 'Passed', val: viewedStats.passed},
                  {label: 'Failed', val: viewedStats.failed},
                  {label: 'Planned', val: viewedStats.planned + viewedStats.pending},
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-2xl py-2"
                    style={{backgroundColor: 'var(--m3-surface-container-high)'}}
                  >
                    <div className="text-[18px] font-bold font-display leading-none">{s.val}</div>
                    <div
                      className="text-[10.5px] font-medium mt-0.5"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                <Plus className="w-4 h-4" />
                Add / edit papers
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap', 8);
                  setEditingSessionId(viewedSession.id);
                  setEditSessionName(viewedSession.name);
                  setEditSessionDate(viewedSession.startDate);
                  setEditSessionEndDate(viewedSession.endDate || '');
                  setEditSessionUpcoming(viewedIsActiveUpcoming);
                }}
                className="h-10 px-3.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 press-scale"
                style={{
                  backgroundColor: viewedIsActiveUpcoming
                    ? 'color-mix(in srgb, var(--m3-surface-container-lowest) 62%, var(--m3-primary-container))'
                    : 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit session
              </button>

              {!viewedIsActiveUpcoming && viewedCanActivate && (
                <button
                  type="button"
                  onClick={() => onSetActiveUpcoming(viewedSession.id)}
                  className="h-10 px-3.5 rounded-full text-[11.5px] font-semibold press-scale"
                  style={{
                    backgroundColor: 'var(--m3-secondary-container)',
                    color: 'var(--m3-on-secondary-container)',
                  }}
                >
                  Set as active upcoming
                </button>
              )}
            </div>

            {!viewedIsActiveUpcoming && !viewedCanActivate && (
              <p
                className="text-[11px] font-medium pt-0.5"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                This sitting has already passed, so it cannot be set as your active upcoming session.
              </p>
            )}
          </div>

          {/* Interactive Session Paper Cards */}
          <div className="space-y-2.5">
            {viewedSession.entries.length === 0 ? (
              <M3EmptyState
                compact
                tone="secondary"
                icon={<BookOpen className="w-5 h-5" />}
                title={`No papers added to ${viewedSession.name}`}
                description="Pick target papers to plan attempts, track readiness, or log exam results."
                actionLabel="Pick papers"
                actionIcon={<Plus className="w-3.5 h-3.5" />}
                onAction={() => setPickerOpen(true)}
              />
            ) : (
              sortedViewedEntries.map((entry) => {
                const paper = PAPER_BY_ID[entry.paperId];
                if (!paper) return null;
                const gradeMeta = entry.grade ? GRADE_DEFS[entry.grade] : null;
                return (
                  <div
                    key={entry.paperId}
                    className="rounded-[24px] p-4 space-y-2.5"
                    style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 10);
                        openPaperSheet(viewedSession.id, entry.paperId);
                      }}
                      className="w-full text-left flex items-start justify-between gap-2 press-scale"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                          {paper.level} Level
                          {entry.provisional ? ' · Provisional' : ''}
                        </div>
                        <div className="text-[15px] font-bold leading-snug mt-0.5">
                          {paper.name}
                        </div>
                        <div
                          className="text-[11.5px] font-semibold mt-1"
                          style={{
                            color:
                              entry.status === 'graded' && gradeMeta
                                ? gradeMeta.tone === 'success'
                                  ? 'var(--m3-success)'
                                  : gradeMeta.tone === 'danger'
                                  ? 'var(--m3-error)'
                                  : 'var(--m3-tertiary)'
                                : entry.status === 'pending'
                                ? 'var(--m3-tertiary)'
                                : 'var(--m3-primary)',
                          }}
                        >
                          {entry.status === 'graded' && gradeMeta
                            ? formatGradeFull(entry.grade!)
                            : entry.status === 'pending'
                            ? 'Result pending'
                            : viewedEnded
                            ? 'Session ended · Tap to log result'
                            : 'Planned'}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 opacity-45 shrink-0 mt-1" />
                    </button>

                    {entry.eligibilityOverrideReason && (
                      <div
                        className="rounded-2xl px-3 py-2 text-[11px] flex items-start gap-1.5"
                        style={{
                          backgroundColor: 'var(--m3-tertiary-container)',
                          color: 'var(--m3-on-tertiary-container)',
                        }}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <span>Override: {entry.eligibilityOverrideReason}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPickingPaperDate({
                            sessionId: viewedSession.id,
                            paperId: entry.paperId,
                            value: entry.examDate || viewedSession.startDate,
                          })
                        }
                        className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale"
                        style={{
                          backgroundColor: 'var(--m3-surface-container-high)',
                          color: 'var(--m3-on-surface)',
                        }}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {entry.examDate ? formatShortDate(entry.examDate) : 'Set exam date'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenPaperChecklist(paper.id)}
                          className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1 press-scale"
                          style={{
                            backgroundColor: 'var(--m3-secondary-container)',
                            color: 'var(--m3-on-secondary-container)',
                          }}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Study
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap', 8);
                            setConfirmRemoveEntry({
                              sessionId: viewedSession.id,
                              paperId: entry.paperId,
                              paperName: paper.name,
                              sessionName: viewedSession.name,
                            });
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 press-scale"
                          style={{color: 'var(--m3-error)'}}
                          aria-label={`Remove ${paper.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* RESULTS TAB — Material 3 Expressive Bento Summary + Graded Cards + Log Past Result */}
      {tab === 'results' && (() => {
        const sessionsWithEntries = state.sessions.filter((s) => s.entries.length > 0);
        const allRows = sessionsWithEntries.flatMap((session) =>
          session.entries.map((entry) => ({session, entry}))
        );
        const filteredRows = (
          resultsFilter === 'all'
            ? allRows
            : allRows.filter((r) => r.session.id === resultsFilter)
        ).sort((a, b) => comparePapersByLevelAndOrder(a.entry.paperId, b.entry.paperId));

        const passedCount = filteredRows.filter(
          ({entry}) =>
            entry.status === 'graded' &&
            entry.grade &&
            (GRADE_DEFS[entry.grade].countsAsPassed ||
              (entry.grade === 'cn' && entry.conversionCompleted))
        ).length;
        const failedCount = filteredRows.filter(
          ({entry}) =>
            entry.status === 'graded' &&
            entry.grade &&
            GRADE_DEFS[entry.grade].goesToHallOfShame
        ).length;
        const pendingCount = filteredRows.filter(
          ({entry}) => entry.status === 'pending'
        ).length;

        const openLogPast = (presetGrade: ICABGrade | 'pending' | '' = '') => {
          triggerHaptic('tap', 10);
          setLogPastMode('any');
          setPastSessionLabel(state.pastPaperSessions[0] || 'Unknown Session');
          setPastPaperId('');
          setPastGradeChoice(presetGrade);
          setPastNoteInput('');
          setPastNotes([]);
          setLogPastOpen(true);
        };

        return (
          <div className="space-y-3.5">
            {/* Expressive bento summary strip */}
            <div className="grid grid-cols-3 gap-2.5">
              <div
                className="rounded-[24px] p-3.5 text-center space-y-0.5"
                style={{
                  backgroundColor: 'var(--m3-success-container)',
                  color: 'var(--m3-on-success-container)',
                }}
              >
                <div className="text-[22px] font-extrabold font-display leading-none tabular-nums-expressive">
                  {passedCount}
                </div>
                <div className="text-[10.5px] font-bold opacity-85">Passed</div>
              </div>
              <div
                className="rounded-[24px] p-3.5 text-center space-y-0.5"
                style={{
                  backgroundColor: 'var(--m3-error-container)',
                  color: 'var(--m3-on-error-container)',
                }}
              >
                <div className="text-[22px] font-extrabold font-display leading-none tabular-nums-expressive">
                  {failedCount}
                </div>
                <div className="text-[10.5px] font-bold opacity-85">Failed</div>
              </div>
              <div
                className="rounded-[24px] p-3.5 text-center space-y-0.5"
                style={{
                  backgroundColor: 'var(--m3-tertiary-container)',
                  color: 'var(--m3-on-tertiary-container)',
                }}
              >
                <div className="text-[22px] font-extrabold font-display leading-none tabular-nums-expressive">
                  {pendingCount}
                </div>
                <div className="text-[10.5px] font-bold opacity-85">Pending</div>
              </div>
            </div>

            {/* Anytime Log Past Result CTA */}
            <button
              type="button"
              onClick={() => openLogPast('')}
              className="w-full h-12 rounded-[22px] text-[13px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Log past result or attempt
            </button>

            {/* Tap-to-filter pill bar: All + sessions with logged papers */}
            {sessionsWithEntries.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto phone-scroll pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 8);
                    setResultsFilter('all');
                  }}
                  className="h-9 px-3.5 rounded-full text-[12px] font-semibold shrink-0 whitespace-nowrap press-scale transition-all"
                  style={{
                    backgroundColor:
                      resultsFilter === 'all'
                        ? 'var(--m3-primary-container)'
                        : 'var(--m3-surface-container-high)',
                    color:
                      resultsFilter === 'all'
                        ? 'var(--m3-on-primary-container)'
                        : 'var(--m3-on-surface)',
                  }}
                >
                  All ({allRows.length})
                </button>
                {sessionsWithEntries.map((s) => {
                  const active = resultsFilter === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setResultsFilter(s.id);
                      }}
                      className="h-9 px-3.5 rounded-full text-[12px] font-semibold shrink-0 whitespace-nowrap press-scale transition-all"
                      style={{
                        backgroundColor: active
                          ? 'var(--m3-primary-container)'
                          : 'var(--m3-surface-container-high)',
                        color: active
                          ? 'var(--m3-on-primary-container)'
                          : 'var(--m3-on-surface)',
                      }}
                    >
                      {s.name} ({s.entries.length})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Expressive Result Cards */}
            {filteredRows.length === 0 ? (
              <div
                className="rounded-[28px] py-10 px-5 text-center space-y-2"
                style={{
                  backgroundColor: 'var(--m3-surface-container-low)',
                  color: 'var(--m3-on-surface-variant)',
                }}
              >
                <Award className="w-8 h-8 mx-auto opacity-45" />
                <div className="text-[15px] font-bold font-display" style={{color: 'var(--m3-on-surface)'}}>
                  No logged results yet
                </div>
                <div className="text-[12px]">
                  Log any passed, failed, or pending exam attempt anytime using the button above.
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRows.map(({session, entry}) => {
                  const paper = PAPER_BY_ID[entry.paperId];
                  if (!paper) return null;
                  const gradeMeta = entry.grade ? GRADE_DEFS[entry.grade] : null;
                  const isSuccess =
                    entry.status === 'graded' &&
                    gradeMeta &&
                    (gradeMeta.tone === 'success' ||
                      (entry.grade === 'cn' && entry.conversionCompleted));
                  const isDanger = entry.status === 'graded' && gradeMeta?.tone === 'danger';
                  const isWarning =
                    entry.status === 'pending' ||
                    (entry.status === 'graded' && gradeMeta?.tone === 'warning');

                  const badgeBg = isSuccess
                    ? 'var(--m3-success)'
                    : isDanger
                    ? 'var(--m3-error)'
                    : isWarning
                    ? 'var(--m3-tertiary)'
                    : 'var(--m3-primary)';
                  const badgeFg = isSuccess
                    ? 'var(--m3-on-success)'
                    : isDanger
                    ? 'var(--m3-on-error)'
                    : isWarning
                    ? 'var(--m3-on-tertiary)'
                    : 'var(--m3-on-primary)';
                  const cardBg = isSuccess
                    ? 'color-mix(in srgb, var(--m3-success-container) 62%, var(--m3-surface-container-low))'
                    : isDanger
                    ? 'color-mix(in srgb, var(--m3-error-container) 62%, var(--m3-surface-container-low))'
                    : isWarning
                    ? 'color-mix(in srgb, var(--m3-tertiary-container) 55%, var(--m3-surface-container-low))'
                    : 'var(--m3-surface-container-low)';

                  return (
                    <div
                      key={`${session.id}-${entry.paperId}`}
                      className="rounded-[24px] p-3.5 flex items-center gap-3"
                      style={{backgroundColor: cardBg}}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap', 10);
                          openPaperSheet(session.id, entry.paperId);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left press-scale"
                      >
                        <div
                          className="w-11 h-11 rounded-[16px] flex items-center justify-center shrink-0 font-display font-extrabold text-[15px]"
                          style={{backgroundColor: badgeBg, color: badgeFg}}
                        >
                          {entry.status === 'graded' && gradeMeta ? (
                            gradeMeta.code
                          ) : entry.status === 'pending' ? (
                            <Clock className="w-5 h-5" />
                          ) : (
                            <Calendar className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="text-[14px] font-bold leading-snug break-words">
                            {paper.name}
                          </div>
                          <div
                            className="text-[11.5px] font-medium"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {session.name} · {paper.level}
                          </div>
                          <div
                            className="text-[11.5px] font-bold"
                            style={{color: badgeBg}}
                          >
                            {entry.status === 'graded' && gradeMeta
                              ? entry.grade === 'cn' && entry.conversionCompleted
                                ? 'Converted (cn)'
                                : formatGradeFull(entry.grade!)
                              : entry.status === 'pending'
                              ? 'Result pending'
                              : 'Planned'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap', 8);
                          setConfirmRemoveEntry({
                            sessionId: session.id,
                            paperId: entry.paperId,
                            paperName: paper.name,
                            sessionName: session.name,
                          });
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 opacity-75 hover:opacity-100 press-scale"
                        style={{color: 'var(--m3-error)'}}
                        aria-label={`Delete ${paper.name} result`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* FAILURES TAB — ordered by Level then canonical paper order, with Delete on every attempt */}
      {tab === 'failures' && (
        <div className="space-y-3">
          <div
            className="rounded-[22px] p-4 text-[12px] leading-relaxed"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            Failed attempts appear here with your future improvement notes. Papers marked{' '}
            <strong style={{color: 'var(--m3-on-surface)'}}>Not appeared</strong> never count as
            a failure.
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 10);
              setLogPastMode('failure');
              setPastSessionLabel(state.pastPaperSessions[0] || 'Unknown Session');
              setPastPaperId('');
              setPastGradeChoice('');
              setPastNoteInput('');
              setPastNotes([]);
              setLogPastOpen(true);
            }}
            className="w-full h-11 rounded-[20px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-error-container)',
              color: 'var(--m3-on-error-container)',
            }}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Log past failed attempt &amp; improvement notes
          </button>

          {failureEntries.length === 0 ? (
            <div
              className="rounded-[26px] p-7 text-center space-y-1.5"
              style={{
                backgroundColor: 'var(--m3-surface-container-low)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              <Flame className="w-7 h-7 mx-auto opacity-45" />
              <div className="text-[15px] font-bold" style={{color: 'var(--m3-on-surface)'}}>
                Spotless record
              </div>
              <div className="text-[12px]">No failed attempts logged yet.</div>
            </div>
          ) : (
            failureEntries.map(({session, entry}) => {
              const paper = PAPER_BY_ID[entry.paperId];
              if (!paper || !entry.grade) return null;
              const draftKey = `${session.id}-${entry.paperId}`;
              const donePts = entry.improvementPoints.filter((p) => p.done).length;
              const totalPts = entry.improvementPoints.length;
              const pct = totalPts > 0 ? (donePts / totalPts) * 100 : 0;

              return (
                <div
                  key={draftKey}
                  className="rounded-[26px] p-4 space-y-3"
                  style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 10);
                        openPaperSheet(session.id, entry.paperId);
                      }}
                      className="min-w-0 flex-1 text-left press-scale"
                    >
                      <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                        {paper.level} Level · {session.name}
                      </div>
                      <h3 className="text-[15px] font-bold leading-snug mt-0.5">{paper.name}</h3>
                      <div className="text-[11.5px] font-bold mt-0.5" style={{color: 'var(--m3-error)'}}>
                        {formatGradeFull(entry.grade)}
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <M3RadialProgress
                        value={pct}
                        size={42}
                        strokeWidth={4.5}
                        color="var(--m3-error)"
                        trackColor="var(--m3-error-container)"
                      >
                        <span className="text-[10px] font-bold tabular-nums-expressive">
                          {donePts}/{totalPts}
                        </span>
                      </M3RadialProgress>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap', 8);
                          setConfirmRemoveEntry({
                            sessionId: session.id,
                            paperId: entry.paperId,
                            paperName: paper.name,
                            sessionName: session.name,
                          });
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center press-scale"
                        style={{
                          backgroundColor: 'var(--m3-error-container)',
                          color: 'var(--m3-on-error-container)',
                        }}
                        aria-label={`Delete failed attempt for ${paper.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {entry.improvementPoints.map((pt) => (
                      <div
                        key={pt.id}
                        className="flex items-start gap-2.5 px-3 py-2.5 rounded-[16px]"
                        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleImprovement(session.id, entry.paperId, pt.id)}
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                          style={{
                            backgroundColor: pt.done
                              ? 'var(--m3-success)'
                              : 'var(--m3-surface-container-lowest)',
                            color: pt.done ? 'var(--m3-on-success)' : 'transparent',
                          }}
                        >
                          <Check className="w-3 h-3 stroke-[2.6]" />
                        </button>
                        <span
                          className={`flex-1 text-[12.5px] leading-snug ${
                            pt.done ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {pt.text}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap', 8);
                            setConfirmDeletePoint({
                              sessionId: session.id,
                              paperId: entry.paperId,
                              pointId: pt.id,
                              text: pt.text,
                            });
                          }}
                          className="p-1 opacity-65 hover:opacity-100 press-scale"
                          style={{color: 'var(--m3-error)'}}
                          aria-label="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={failureDrafts[draftKey] || ''}
                      onChange={(e) =>
                        setFailureDrafts((d) => ({...d, [draftKey]: e.target.value}))
                      }
                      placeholder="Add future improvement note..."
                      className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
                      style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = failureDrafts[draftKey] || '';
                        if (txt.trim()) {
                          onAddImprovement(session.id, entry.paperId, txt);
                          setFailureDrafts((d) => ({...d, [draftKey]: ''}));
                        }
                      }}
                      className="h-10 px-4 rounded-full text-[12px] font-bold press-scale shrink-0"
                      style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                    >
                      Add
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Target Paper Picker Sheet — hides already completed/passed papers for upcoming sessions */}
      <PhoneBottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Pick ${viewedSession?.name || ''} papers`}
        subtitle="Already completed papers are excluded"
      >
        <div className="space-y-1.5 pb-2">
          {(() => {
            const availablePapers = ICAB_PAPERS.filter((paper) => {
              const st = statuses[paper.id];
              const alreadyPickedInThisSession = selectedIds.includes(paper.id);
              // Always allow viewing/removing papers already picked in THIS session;
              // hide papers already passed/completed when picking for upcoming sessions.
              if (viewedIsActiveUpcoming && st?.isPassed && !alreadyPickedInThisSession) {
                return false;
              }
              return true;
            });
            if (availablePapers.length === 0) {
              return (
                <div
                  className="rounded-[20px] py-8 px-4 text-center text-[13px]"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-low)',
                    color: 'var(--m3-on-surface-variant)',
                  }}
                >
                  All 17 ICAB papers are already completed.
                </div>
              );
            }
            return availablePapers.map((paper) => {
              const st = statuses[paper.id];
              const picked = selectedIds.includes(paper.id);
              const elig = checkEligibility(paper.id, statuses, selectedIds);
              return (
                <button
                  key={paper.id}
                  type="button"
                  onClick={() => handleToggleTargetPaper(paper.id)}
                  className="w-full text-left p-3.5 rounded-[20px] flex items-start justify-between gap-2 transition-colors press-scale"
                  style={{
                    backgroundColor: picked
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-lowest)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold leading-snug">{paper.name}</div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      {st?.isPassed && st.passedByGrade
                        ? `Completed: ${formatGradeFull(st.passedByGrade)}`
                        : st?.hasPendingResult
                        ? 'Result pending · can select as provisional'
                        : elig.eligible
                        ? `${paper.level} Level · Eligible`
                        : elig.missingReasons[0]}
                    </div>
                  </div>
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor: picked
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-highest)',
                      color: picked ? 'var(--m3-on-primary)' : 'transparent',
                    }}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                  </span>
                </button>
              );
            });
          })()}
        </div>
      </PhoneBottomSheet>

      {/* Eligibility Warning Override Sheet */}
      <PhoneBottomSheet
        open={Boolean(eligibilityWarn)}
        onClose={() => setEligibilityWarn(null)}
        title="Eligibility warning"
        subtitle={eligibilityWarn ? PAPER_BY_ID[eligibilityWarn.paperId]?.name : ''}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEligibilityWarn(null)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (viewedSession && eligibilityWarn) {
                  onUpsertEntry(viewedSession.id, eligibilityWarn.paperId, {
                    status: 'planned',
                    provisional: eligibilityWarn.provisional,
                    eligibilityOverrideReason: eligibilityWarn.reasons[0],
                  });
                }
                setEligibilityWarn(null);
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-tertiary)', color: 'var(--m3-on-tertiary)'}}
            >
              Choose anyway
            </button>
          </>
        }
      >
        <div
          className="rounded-[22px] p-4 space-y-2 text-[13px]"
          style={{
            backgroundColor: 'var(--m3-tertiary-container)',
            color: 'var(--m3-on-tertiary-container)',
          }}
        >
          <p className="font-semibold">Not yet eligible per ICAB notice:</p>
          <ul className="list-disc pl-5 space-y-1 text-[12px]">
            {eligibilityWarn?.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      </PhoneBottomSheet>

      {/* Streamlined Material 3 Expressive Paper Action Sheet (used by Explore, Results, Failures) */}
      <PhoneBottomSheet
        open={Boolean(gradeModal)}
        onClose={() => setGradeModal(null)}
        title={gradeModal ? PAPER_BY_ID[gradeModal.paperId]?.name || 'Paper details' : ''}
        subtitle={
          gradeModal
            ? `${PAPER_BY_ID[gradeModal.paperId]?.level || ''} Level · ${
                state.sessions.find((s) => s.id === gradeModal.sessionId)?.name || ''
              }`
            : ''
        }
      >
        {gradeModal && (() => {
          const session = state.sessions.find((s) => s.id === gradeModal.sessionId);
          const entry = session?.entries.find((e) => e.paperId === gradeModal.paperId);
          const gradeMeta = entry?.grade ? GRADE_DEFS[entry.grade] : null;
          const statusLabel =
            entry?.status === 'graded' && gradeMeta
              ? entry.grade === 'cn' && entry.conversionCompleted
                ? 'Converted (cn)'
                : formatGradeFull(entry.grade!)
              : entry?.status === 'pending'
              ? 'Result pending'
              : 'Planned';
          const statusBg =
            entry?.status === 'graded' && gradeMeta
              ? gradeMeta.tone === 'success' || (entry.grade === 'cn' && entry.conversionCompleted)
                ? 'var(--m3-success-container)'
                : gradeMeta.tone === 'danger'
                ? 'var(--m3-error-container)'
                : gradeMeta.tone === 'warning'
                ? 'var(--m3-tertiary-container)'
                : 'var(--m3-surface-container-high)'
              : entry?.status === 'pending'
              ? 'var(--m3-tertiary-container)'
              : 'var(--m3-primary-container)';
          const statusFg =
            entry?.status === 'graded' && gradeMeta
              ? gradeMeta.tone === 'success' || (entry.grade === 'cn' && entry.conversionCompleted)
                ? 'var(--m3-on-success-container)'
                : gradeMeta.tone === 'danger'
                ? 'var(--m3-on-error-container)'
                : gradeMeta.tone === 'warning'
                ? 'var(--m3-on-tertiary-container)'
                : 'var(--m3-on-surface)'
              : entry?.status === 'pending'
              ? 'var(--m3-on-tertiary-container)'
              : 'var(--m3-on-primary-container)';

          return (
            <div className="space-y-4 pb-2">
              {/* Calm current status hero */}
              <div
                className="rounded-[22px] px-4 py-3 flex items-center justify-between gap-3"
                style={{backgroundColor: statusBg, color: statusFg}}
              >
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold opacity-75">Current status</div>
                  <div className="text-[15px] font-extrabold font-display leading-tight mt-0.5 truncate">
                    {statusLabel}
                  </div>
                </div>
                {entry?.status === 'graded' && gradeMeta && (
                  <span className="text-[16px] font-extrabold font-display px-3 py-1 rounded-[14px] bg-white/40 dark:bg-black/20 shrink-0">
                    {gradeMeta.code}
                  </span>
                )}
              </div>

              {/* Clean 3-way segmented status switcher */}
              <M3SegmentedTabs<'planned' | 'pending' | 'graded'>
                options={[
                  {id: 'planned', label: 'Planned'},
                  {id: 'pending', label: 'Pending'},
                  {id: 'graded', label: 'Graded'},
                ]}
                value={modalMode}
                onChange={(next) => {
                  setModalMode(next);
                  if (next === 'planned' || next === 'pending') {
                    onUpsertEntry(gradeModal.sessionId, gradeModal.paperId, {
                      status: next,
                      grade: undefined,
                    });
                    setGradeModal(null);
                  }
                }}
                variant="primary"
              />

              {/* Compact 2-column expressive grade grid (only when Graded is active) */}
              {modalMode === 'graded' && (
                <div className="grid grid-cols-2 gap-2">
                  {GRADE_ORDER.map((g) => {
                    const meta = GRADE_DEFS[g];
                    const selected = entry?.status === 'graded' && entry?.grade === g;
                    const bg =
                      meta.tone === 'success'
                        ? 'var(--m3-success-container)'
                        : meta.tone === 'danger'
                        ? 'var(--m3-error-container)'
                        : meta.tone === 'warning'
                        ? 'var(--m3-tertiary-container)'
                        : 'var(--m3-surface-container-high)';
                    const fg =
                      meta.tone === 'success'
                        ? 'var(--m3-on-success-container)'
                        : meta.tone === 'danger'
                        ? 'var(--m3-on-error-container)'
                        : meta.tone === 'warning'
                        ? 'var(--m3-on-tertiary-container)'
                        : 'var(--m3-on-surface)';
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          onUpsertEntry(gradeModal.sessionId, gradeModal.paperId, {
                            status: 'graded',
                            grade: g,
                          });
                          setGradeModal(null);
                        }}
                        className="rounded-[18px] px-3 py-2.5 text-left flex items-center gap-2.5 press-scale transition-all"
                        style={{
                          backgroundColor: bg,
                          color: fg,
                          boxShadow: selected ? 'inset 0 0 0 2px currentColor' : 'none',
                        }}
                      >
                        <span className="w-8 h-8 rounded-[12px] flex items-center justify-center text-[12px] font-extrabold font-display bg-white/45 dark:bg-black/20 shrink-0">
                          {meta.code}
                        </span>
                        <span className="text-[11.5px] font-bold leading-tight">
                          {meta.meaning}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {entry?.grade === 'cn' && (
                <button
                  type="button"
                  onClick={() => {
                    onUpsertEntry(gradeModal.sessionId, gradeModal.paperId, {
                      grade: 'cn',
                      status: 'graded',
                      conversionCompleted: !entry.conversionCompleted,
                    });
                    setGradeModal(null);
                  }}
                  className="w-full h-11 rounded-full text-[12.5px] font-bold press-scale"
                  style={{
                    backgroundColor: entry.conversionCompleted
                      ? 'var(--m3-success-container)'
                      : 'var(--m3-tertiary-container)',
                    color: entry.conversionCompleted
                      ? 'var(--m3-on-success-container)'
                      : 'var(--m3-on-tertiary-container)',
                  }}
                >
                  {entry.conversionCompleted
                    ? 'Conversion completed (tap to undo)'
                    : 'Mark conversion course completed'}
                </button>
              )}

              {/* Quiet secondary actions row */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const pid = gradeModal.paperId;
                    setGradeModal(null);
                    onOpenPaperChecklist(pid);
                  }}
                  className="flex-1 h-11 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
                  style={{
                    backgroundColor: 'var(--m3-secondary-container)',
                    color: 'var(--m3-on-secondary-container)',
                  }}
                >
                  <BookOpen className="w-4 h-4" />
                  Checklist
                </button>
                {entry && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', 8);
                      const p = PAPER_BY_ID[gradeModal.paperId];
                      setGradeModal(null);
                      setConfirmRemoveEntry({
                        sessionId: gradeModal.sessionId,
                        paperId: gradeModal.paperId,
                        paperName: p?.name || 'paper',
                        sessionName: session?.name || 'this session',
                      });
                    }}
                    className="h-11 px-4 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
                    style={{
                      backgroundColor: 'var(--m3-error-container)',
                      color: 'var(--m3-on-error-container)',
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </PhoneBottomSheet>

      {/* Add Session Sheet */}
      {(() => {
        const newCanBeUpcoming = canBeActiveUpcomingSession(
          {
            name: newSessionName.trim() || 'Upcoming',
            startDate: newSessionDate,
            endDate: newSessionUpcoming ? undefined : newSessionEndDate || undefined,
          },
          now
        );
        const newDuplicate =
          Boolean(newSessionName.trim()) &&
          state.sessions.some(
            (s) => s.name.toLowerCase() === newSessionName.trim().toLowerCase()
          );
        const effectiveNewUpcoming = newSessionUpcoming && newCanBeUpcoming;
        return (
          <PhoneBottomSheet
            open={newSessionOpen}
            onClose={() => setNewSessionOpen(false)}
            title="Add exam session"
            subtitle="Syncs across Journey, Sessions, and Home Widgets"
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setNewSessionOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-full"
                  style={{color: 'var(--m3-primary)'}}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newSessionName.trim() || newDuplicate}
                  onClick={() => {
                    if (!newSessionName.trim() || newDuplicate) return;
                    const id = onAddSession(
                      newSessionName.trim(),
                      newSessionDate,
                      effectiveNewUpcoming,
                      {
                        endDate: effectiveNewUpcoming ? undefined : newSessionEndDate || undefined,
                      }
                    );
                    setSelectedSessionId(id);
                    setNewSessionName('');
                    setNewSessionEndDate('');
                    setNewSessionOpen(false);
                  }}
                  className="px-5 py-2 text-sm font-semibold rounded-full press-scale disabled:opacity-45"
                  style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                >
                  Add session
                </button>
              </>
            }
          >
            <div className="space-y-3 py-1">
              {suggestedUpcoming.length > 0 && (
                <div className="space-y-1.5">
                  <div
                    className="text-[11px] font-semibold px-1"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    Upcoming presets (or enter any custom sitting)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedUpcoming.map((preset) => {
                      const active =
                        newSessionName.trim().toLowerCase() === preset.name.toLowerCase();
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tap', 8);
                            setNewSessionName(preset.name);
                            setNewSessionDate(preset.startDate);
                            setNewSessionEndDate('');
                            setNewSessionUpcoming(true);
                          }}
                          className="h-8 px-3 rounded-full text-[11.5px] font-bold press-scale"
                          style={{
                            backgroundColor: active
                              ? 'var(--m3-primary)'
                              : 'var(--m3-surface-container-highest)',
                            color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                          }}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <input
                type="text"
                value={newSessionName}
                onChange={(e) => setNewSessionName(e.target.value)}
                placeholder="Session name (e.g., May 2027 or Nov 2028)"
                className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
                style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
              />
              {newDuplicate && (
                <p className="text-[11.5px] font-semibold px-1" style={{color: 'var(--m3-error)'}}>
                  A session named “{newSessionName.trim()}” already exists. Switch to it from the top bar.
                </p>
              )}
              <div
                className={
                  effectiveNewUpcoming ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'
                }
              >
                <button
                  type="button"
                  onClick={() => setPickingNewSessionField('start')}
                  className="text-left p-3.5 rounded-[20px] press-scale"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  <span
                    className="text-[10.5px] block"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    Session start
                  </span>
                  <span className="text-[13px] font-bold tabular-nums-expressive">
                    {formatDisplayDate(newSessionDate)}
                  </span>
                </button>
                {!effectiveNewUpcoming && (
                  <button
                    type="button"
                    onClick={() => setPickingNewSessionField('end')}
                    className="text-left p-3.5 rounded-[20px] press-scale"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  >
                    <span
                      className="text-[10.5px] block"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Session end
                    </span>
                    <span className="text-[13px] font-bold tabular-nums-expressive">
                      {newSessionEndDate ? formatDisplayDate(newSessionEndDate) : 'Optional'}
                    </span>
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={!newCanBeUpcoming}
                onClick={() => {
                  if (!newCanBeUpcoming) {
                    triggerHaptic('reject', 14);
                    return;
                  }
                  triggerHaptic('tap', 8);
                  setNewSessionUpcoming((v) => !v);
                }}
                className="w-full p-3.5 rounded-[20px] flex items-center justify-between gap-2 text-left press-scale disabled:opacity-55"
                style={{
                  backgroundColor: effectiveNewUpcoming
                    ? 'var(--m3-primary-container)'
                    : 'var(--m3-surface-container-highest)',
                  color: effectiveNewUpcoming
                    ? 'var(--m3-on-primary-container)'
                    : 'var(--m3-on-surface)',
                }}
              >
                <div>
                  <div className="text-[13px] font-bold">Set as active upcoming</div>
                  <div className="text-[11px] opacity-80">
                    {newCanBeUpcoming
                      ? 'Shows live countdown on Journey & Widgets'
                      : 'Unavailable because this date has already passed'}
                  </div>
                </div>
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: effectiveNewUpcoming
                      ? 'var(--m3-primary)'
                      : 'var(--m3-surface-container-lowest)',
                    color: effectiveNewUpcoming ? 'var(--m3-on-primary)' : 'transparent',
                  }}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                </span>
              </button>
            </div>
          </PhoneBottomSheet>
        );
      })()}

      {/* M3 Expressive Date Pickers */}
      <M3DatePickerSheet
        open={Boolean(pickingSessionDateId)}
        onClose={() => setPickingSessionDateId(null)}
        title="Exam session start date"
        value={viewedSession?.startDate || todayISO()}
        onConfirm={(iso) =>
          pickingSessionDateId && onUpdateSessionDate(pickingSessionDateId, iso)
        }
      />
      <M3DatePickerSheet
        open={Boolean(pickingPaperDate)}
        onClose={() => setPickingPaperDate(null)}
        title="Paper timetable date"
        value={pickingPaperDate?.value || viewedSession?.startDate || todayISO()}
        onConfirm={(iso) => {
          if (pickingPaperDate) {
            onUpsertEntry(pickingPaperDate.sessionId, pickingPaperDate.paperId, {examDate: iso});
          }
        }}
        onClear={() => {
          if (pickingPaperDate) {
            onUpsertEntry(pickingPaperDate.sessionId, pickingPaperDate.paperId, {
              examDate: undefined,
            });
          }
        }}
      />
      <M3DatePickerSheet
        open={pickingNewSessionField === 'start'}
        onClose={() => setPickingNewSessionField(null)}
        title="New session start date"
        value={newSessionDate}
        onConfirm={(iso) => {
          setNewSessionDate(iso);
          if (!canBeActiveUpcomingSession({name: newSessionName || 'Upcoming', startDate: iso}, now)) {
            setNewSessionUpcoming(false);
          }
        }}
      />
      <M3DatePickerSheet
        open={pickingNewSessionField === 'end'}
        onClose={() => setPickingNewSessionField(null)}
        title="New session end date"
        value={newSessionEndDate || newSessionDate}
        onConfirm={(iso) => setNewSessionEndDate(iso)}
        onClear={() => setNewSessionEndDate('')}
      />

      {/* Edit Existing Session Sheet (rename + start/end dates + active upcoming) */}
      {(() => {
        const editCanBeUpcoming = canBeActiveUpcomingSession(
          {
            name: editSessionName.trim() || 'Upcoming',
            startDate: editSessionDate,
            endDate: editSessionUpcoming ? undefined : editSessionEndDate || undefined,
          },
          now
        );
        const effectiveEditUpcoming = editSessionUpcoming && editCanBeUpcoming;
        return (
          <PhoneBottomSheet
            open={Boolean(editingSessionId)}
            onClose={() => setEditingSessionId(null)}
            title="Edit exam session"
            subtitle="Changes sync across Journey, Study, and Widgets"
            footer={
              <>
                <button
                  type="button"
                  onClick={() => setEditingSessionId(null)}
                  className="px-4 py-2 text-sm font-medium rounded-full"
                  style={{color: 'var(--m3-primary)'}}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!editSessionName.trim()}
                  onClick={() => {
                    if (editingSessionId && editSessionName.trim()) {
                      onUpdateSession(editingSessionId, {
                        name: editSessionName.trim(),
                        startDate: editSessionDate,
                        endDate: effectiveEditUpcoming ? '' : editSessionEndDate,
                        isUpcoming: effectiveEditUpcoming,
                      });
                      setEditingSessionId(null);
                    }
                  }}
                  className="px-5 py-2 text-sm font-semibold rounded-full press-scale disabled:opacity-45"
                  style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                >
                  Save changes
                </button>
              </>
            }
          >
            <div className="space-y-3 py-1">
              <input
                type="text"
                value={editSessionName}
                onChange={(e) => setEditSessionName(e.target.value)}
                placeholder="Session name (e.g., May 2027)"
                className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
                style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
              />
              <div
                className={
                  effectiveEditUpcoming ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'
                }
              >
                <button
                  type="button"
                  onClick={() => setPickingEditSessionField('start')}
                  className="text-left p-3.5 rounded-[20px] press-scale"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  <span
                    className="text-[10.5px] block"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    Session start
                  </span>
                  <span className="text-[13px] font-bold tabular-nums-expressive">
                    {formatDisplayDate(editSessionDate)}
                  </span>
                </button>
                {!effectiveEditUpcoming && (
                  <button
                    type="button"
                    onClick={() => setPickingEditSessionField('end')}
                    className="text-left p-3.5 rounded-[20px] press-scale"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  >
                    <span
                      className="text-[10.5px] block"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Session end
                    </span>
                    <span className="text-[13px] font-bold tabular-nums-expressive">
                      {editSessionEndDate ? formatDisplayDate(editSessionEndDate) : 'Optional'}
                    </span>
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={!editCanBeUpcoming}
                onClick={() => {
                  if (!editCanBeUpcoming) {
                    triggerHaptic('reject', 14);
                    return;
                  }
                  triggerHaptic('tap', 8);
                  setEditSessionUpcoming((v) => !v);
                }}
                className="w-full p-3.5 rounded-[20px] flex items-center justify-between gap-2 text-left press-scale disabled:opacity-55"
                style={{
                  backgroundColor: effectiveEditUpcoming
                    ? 'var(--m3-primary-container)'
                    : 'var(--m3-surface-container-highest)',
                  color: effectiveEditUpcoming
                    ? 'var(--m3-on-primary-container)'
                    : 'var(--m3-on-surface)',
                }}
              >
                <div>
                  <div className="text-[13px] font-bold">Active upcoming session</div>
                  <div className="text-[11px] opacity-80">
                    {editCanBeUpcoming
                      ? 'Shows live countdown on Journey & Widgets'
                      : 'Past sessions cannot be set as active upcoming'}
                  </div>
                </div>
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: effectiveEditUpcoming
                      ? 'var(--m3-primary)'
                      : 'var(--m3-surface-container-lowest)',
                    color: effectiveEditUpcoming ? 'var(--m3-on-primary)' : 'transparent',
                  }}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                </span>
              </button>
            </div>
          </PhoneBottomSheet>
        );
      })()}

      <M3DatePickerSheet
        open={pickingEditSessionField === 'start'}
        onClose={() => setPickingEditSessionField(null)}
        title="Edit session start date"
        value={editSessionDate}
        onConfirm={(iso) => {
          const oldYear = editSessionDate.slice(0, 4);
          const newYear = iso.slice(0, 4);
          if (oldYear !== newYear && editSessionName.includes(oldYear)) {
            setEditSessionName((prev) => prev.replace(oldYear, newYear));
          }
          setEditSessionDate(iso);
          if (!canBeActiveUpcomingSession({name: editSessionName || 'Upcoming', startDate: iso}, now)) {
            setEditSessionUpcoming(false);
          }
        }}
      />
      <M3DatePickerSheet
        open={pickingEditSessionField === 'end'}
        onClose={() => setPickingEditSessionField(null)}
        title="Edit session end date"
        value={editSessionEndDate || editSessionDate}
        onConfirm={(iso) => setEditSessionEndDate(iso)}
        onClear={() => setEditSessionEndDate('')}
      />

      <M3ConfirmDialog
        open={Boolean(confirmRemoveEntry)}
        onClose={() => setConfirmRemoveEntry(null)}
        onConfirm={() => {
          if (confirmRemoveEntry) {
            onRemoveEntry(confirmRemoveEntry.sessionId, confirmRemoveEntry.paperId);
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title={`Remove ${confirmRemoveEntry?.paperName || 'paper'}?`}
        message={`This removes the logged result and any improvement checklist points for this paper from ${confirmRemoveEntry?.sessionName || 'this session'}.`}
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
      />

      <M3ConfirmDialog
        open={Boolean(confirmDeletePoint)}
        onClose={() => setConfirmDeletePoint(null)}
        onConfirm={() => {
          if (confirmDeletePoint) {
            onDeleteImprovement(
              confirmDeletePoint.sessionId,
              confirmDeletePoint.paperId,
              confirmDeletePoint.pointId
            );
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title="Delete future improvement note?"
        message={`Remove "${confirmDeletePoint?.text || 'this note'}" from your improvement checklist?`}
        confirmLabel="Delete"
        cancelLabel="Keep"
        destructive
      />

      {/* Anytime Log Past Result / Failed Attempt Sheet */}
      {(() => {
        const isFailureGrade =
          pastGradeChoice !== '' &&
          pastGradeChoice !== 'pending' &&
          Boolean(GRADE_DEFS[pastGradeChoice]?.goesToHallOfShame);
        const isNonPassAttemptGrade =
          pastGradeChoice !== '' &&
          pastGradeChoice !== 'pending' &&
          !GRADE_DEFS[pastGradeChoice]?.countsAsPassed &&
          pastGradeChoice !== 'cn';
        const selectedPaperStatus = pastPaperId ? statuses[pastPaperId] : undefined;
        const selectedPaperIsPassed = Boolean(selectedPaperStatus?.isPassed);
        const allowPassedPapers =
          logPastMode === 'failure' || pastGradeChoice === '' || isNonPassAttemptGrade;
        const restrictToFailureGrades = logPastMode === 'failure';
        const restrictToNonPassGrades = !restrictToFailureGrades && selectedPaperIsPassed;

        const matchingExistingSession = state.sessions.find(
          (s) => s.name.trim().toLowerCase() === pastSessionLabel.trim().toLowerCase()
        );
        const existingEntryInSession = pastPaperId
          ? matchingExistingSession?.entries.find((e) => e.paperId === pastPaperId)
          : undefined;
        const wouldOverwritePass = Boolean(
          existingEntryInSession &&
            existingEntryInSession.status === 'graded' &&
            existingEntryInSession.grade &&
            (GRADE_DEFS[existingEntryInSession.grade].countsAsPassed ||
              (existingEntryInSession.grade === 'cn' && existingEntryInSession.conversionCompleted))
        );

        const pastSessionOptions: M3SelectOption[] = (() => {
          const unique = Array.from(
            new Set([
              ...state.pastPaperSessions,
              ...state.sessions.map((s) => s.name),
              'Unknown Session',
            ])
          );
          return unique.map((name) => ({value: name, label: name}));
        })();
        const pastPaperOptions: M3SelectOption[] = ICAB_PAPERS.filter(
          (p) => allowPassedPapers || !statuses[p.id]?.isPassed
        ).map((p) => {
          const passed = Boolean(statuses[p.id]?.isPassed);
          return {
            value: p.id,
            label: p.name,
            subtitle: passed
              ? logPastMode === 'failure'
                ? `${p.level} Level · Passed`
                : `${p.level} Level · Passed (log past failure only)`
              : `${p.level} Level`,
          };
        });
        const availableGradeCodes = restrictToFailureGrades
          ? GRADE_ORDER.filter((g) => GRADE_DEFS[g].goesToHallOfShame)
          : restrictToNonPassGrades
          ? GRADE_ORDER.filter((g) => !GRADE_DEFS[g].countsAsPassed && g !== 'cn')
          : GRADE_ORDER;
        const pastGradeOptions: M3SelectOption<string>[] = [
          ...availableGradeCodes.map((g) => ({
            value: g,
            label: formatGradeFull(g),
            subtitle: GRADE_DEFS[g].goesToHallOfShame
              ? 'Adds to Failures with future improvement notes'
              : GRADE_DEFS[g].countsAsPassed
              ? 'Counts toward papers passed'
              : g === 'F'
              ? 'Recorded without counting as a failure'
              : 'Counts as passed once conversion is complete',
            tone:
              GRADE_DEFS[g].tone === 'success'
                ? ('success' as const)
                : GRADE_DEFS[g].tone === 'danger'
                ? ('danger' as const)
                : GRADE_DEFS[g].tone === 'warning'
                ? ('warning' as const)
                : ('neutral' as const),
          })),
          ...(!restrictToFailureGrades && !restrictToNonPassGrades
            ? [
                {
                  value: 'pending',
                  label: 'Result pending',
                  subtitle: 'Waiting for ICAB official publication',
                  tone: 'warning' as const,
                },
              ]
            : []),
        ];

        const canSavePast = Boolean(pastPaperId && pastGradeChoice && !wouldOverwritePass);

        const handleSavePastResult = () => {
          if (!canSavePast || !pastGradeChoice) return;
          const sessionName = pastSessionLabel.trim() || 'Unknown Session';
          const existing = state.sessions.find(
            (s) => s.name.trim().toLowerCase() === sessionName.toLowerCase()
          );
          const sessionId = existing
            ? existing.id
            : onAddSession(sessionName, inferSessionStartDateFromName(sessionName), false);

          const pendingNote = pastNoteInput.trim();
          const finalNotes = isFailureGrade
            ? [...pastNotes, ...(pendingNote ? [pendingNote] : [])]
            : [];

          onUpsertEntry(sessionId, pastPaperId, {
            status: pastGradeChoice === 'pending' ? 'pending' : 'graded',
            grade: pastGradeChoice === 'pending' ? undefined : pastGradeChoice,
            initialImprovementPoints: finalNotes,
          });
          setPastNoteInput('');
          setPastNotes([]);
          setLogPastOpen(false);
          if (isFailureGrade) {
            setTab('failures');
          } else {
            setTab('results');
          }
        };

        return (
          <>
            <PhoneBottomSheet
              open={logPastOpen}
              onClose={() => setLogPastOpen(false)}
              title={logPastMode === 'failure' ? 'Log past failure' : 'Log past result'}
              subtitle={
                logPastMode === 'failure'
                  ? 'Record a failed attempt — including for papers you later passed'
                  : 'Record a passed, pending, or past failed attempt anytime'
              }
              footer={
                <>
                  <button
                    type="button"
                    onClick={() => setLogPastOpen(false)}
                    className="px-4 py-2 text-sm font-medium rounded-full"
                    style={{color: 'var(--m3-primary)'}}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!canSavePast}
                    onClick={handleSavePastResult}
                    className="px-5 py-2 text-sm font-bold rounded-full press-scale disabled:opacity-45"
                    style={{
                      backgroundColor: isFailureGrade ? 'var(--m3-error)' : 'var(--m3-primary)',
                      color: isFailureGrade ? 'var(--m3-on-error)' : 'var(--m3-on-primary)',
                    }}
                  >
                    Save record
                  </button>
                </>
              }
            >
              <div className="space-y-3 py-1">
                <M3PickerField
                  label="Exam session"
                  value={pastSessionLabel}
                  onClick={() => setPastPicker('session')}
                />
                {wouldOverwritePass && (
                  <div
                    className="rounded-[18px] px-3.5 py-2.5 text-[11.5px] font-medium leading-snug"
                    style={{
                      backgroundColor: 'var(--m3-error-container)',
                      color: 'var(--m3-on-error-container)',
                    }}
                  >
                    This paper is already marked passed in{' '}
                    <strong>{matchingExistingSession?.name}</strong>. Pick the earlier session
                    where this attempt happened.
                  </div>
                )}
                <M3PickerField
                  label="Paper (required)"
                  value={PAPER_BY_ID[pastPaperId]?.name || 'Select paper'}
                  onClick={() => setPastPicker('paper')}
                />
                <M3PickerField
                  label="Result / grade (required)"
                  value={
                    pastGradeChoice === ''
                      ? 'Select grade'
                      : pastGradeChoice === 'pending'
                      ? 'Result pending'
                      : formatGradeFull(pastGradeChoice)
                  }
                  onClick={() => setPastPicker('grade')}
                />
                {selectedPaperIsPassed && !wouldOverwritePass && (
                  <div
                    className="rounded-[18px] px-3.5 py-2.5 text-[11.5px] leading-snug"
                    style={{
                      backgroundColor: 'var(--m3-surface-container-high)',
                      color: 'var(--m3-on-surface-variant)',
                    }}
                  >
                    Already passed
                    {selectedPaperStatus?.passedSessionName
                      ? ` in ${selectedPaperStatus.passedSessionName}`
                      : ''}
                    . Logging this adds to your attempt history without changing its passed status.
                  </div>
                )}

                {isFailureGrade && (
                  <div
                    className="rounded-[22px] p-3.5 space-y-2.5"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--m3-error-container) 50%, var(--m3-surface-container-high))',
                    }}
                  >
                    <div className="text-[12px] font-bold" style={{color: 'var(--m3-error)'}}>
                      Future improvement notes (optional)
                    </div>
                    {pastNotes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {pastNotes.map((n, idx) => (
                          <span
                            key={`${n}-${idx}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold"
                            style={{
                              backgroundColor: 'var(--m3-surface-container-lowest)',
                              color: 'var(--m3-on-surface)',
                            }}
                          >
                            {n}
                            <button
                              type="button"
                              onClick={() =>
                                setPastNotes((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove note"
                            >
                              <X className="w-3 h-3 opacity-65" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={pastNoteInput}
                        onChange={(e) => setPastNoteInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && pastNoteInput.trim()) {
                            triggerHaptic('tap', 8);
                            setPastNotes((prev) => [...prev, pastNoteInput.trim()]);
                            setPastNoteInput('');
                          }
                        }}
                        placeholder="What will you improve next time?"
                        className="flex-1 h-10 px-3 rounded-[14px] text-[12px] outline-none"
                        style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!pastNoteInput.trim()) return;
                          triggerHaptic('tap', 8);
                          setPastNotes((prev) => [...prev, pastNoteInput.trim()]);
                          setPastNoteInput('');
                        }}
                        className="h-10 px-3.5 rounded-full text-[11.5px] font-bold press-scale shrink-0"
                        style={{backgroundColor: 'var(--m3-error)', color: 'var(--m3-on-error)'}}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </PhoneBottomSheet>

            <M3SelectSheet
              open={pastPicker === 'session'}
              onClose={() => setPastPicker(null)}
              title="Pick exam session"
              subtitle="Choose from your universal list or create a new session"
              options={pastSessionOptions}
              value={pastSessionLabel}
              searchable
              allowCustom
              customButtonLabel="Create new session"
              customDialogTitle="New exam session"
              customPlaceholder="e.g., May 2024"
              onAddCustom={(name) => onAddSessionLabel?.(name)}
              onSelect={(val) => setPastSessionLabel(val)}
            />
            <M3SelectSheet
              open={pastPicker === 'paper'}
              onClose={() => setPastPicker(null)}
              title="Pick ICAB paper"
              subtitle={
                pastPaperOptions.length === 0
                  ? 'All 17 papers are already completed'
                  : allowPassedPapers
                  ? 'Passed papers can still be selected to record past failures'
                  : 'Already completed papers are excluded for passing or pending results'
              }
              options={pastPaperOptions}
              value={pastPaperId}
              searchable
              onSelect={(val) => setPastPaperId(val)}
            />
            <M3SelectSheet
              open={pastPicker === 'grade'}
              onClose={() => setPastPicker(null)}
              title="Select result / grade"
              subtitle={
                restrictToFailureGrades
                  ? 'Record a failed attempt grade (C, D, or E)'
                  : restrictToNonPassGrades
                  ? `Already passed${
                      selectedPaperStatus?.passedSessionName
                        ? ` in ${selectedPaperStatus.passedSessionName}`
                        : ''
                    } — log a past failed or not-appeared attempt only`
                  : undefined
              }
              options={pastGradeOptions}
              value={pastGradeChoice}
              onSelect={(val) => setPastGradeChoice(val as ICABGrade | 'pending')}
            />
          </>
        );
      })()}
    </div>
  );
}
