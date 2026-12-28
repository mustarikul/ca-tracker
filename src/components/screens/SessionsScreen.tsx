import {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  Flame,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  formatGradeFull,
  GRADE_DEFS,
  GRADE_ORDER,
  ICAB_PAPERS,
  PAPER_BY_ID,
} from '../../data/icabCurriculum';
import {triggerHaptic} from '../../store/useTrackerStore';
import {ICABGrade, SessionEntryStatus, TrackerState} from '../../types/icab';
import {
  checkEligibility,
  computePaperStatuses,
  formatDisplayDate,
  formatShortDate,
  getUpcomingSessionCountdown,
} from '../../utils/calculations';
import {M3RadialProgress, PhoneBottomSheet} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';
import {M3ConfirmDialog} from '../m3/M3Pickers';

interface SessionsScreenProps {
  state: TrackerState;
  onUpdateSessionDate: (sessionId: string, startDate: string) => void;
  onUpdateSession: (
    sessionId: string,
    patch: {name?: string; startDate?: string; isUpcoming?: boolean}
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
    }
  ) => void;
  onRemoveEntry: (sessionId: string, paperId: string) => void;
  onAddSession: (name: string, startDate: string, isUpcoming?: boolean) => string;
  onSetActiveUpcoming: (sessionId: string) => void;
  onAddImprovement: (sessionId: string, paperId: string, text: string) => void;
  onToggleImprovement: (sessionId: string, paperId: string, pointId: string) => void;
  onDeleteImprovement: (sessionId: string, paperId: string, pointId: string) => void;
  onOpenPaperChecklist: (paperId: string) => void;
}

export function SessionsScreen({
  state,
  onUpdateSessionDate,
  onUpdateSession,
  onUpsertEntry,
  onRemoveEntry,
  onAddSession,
  onSetActiveUpcoming,
  onAddImprovement,
  onToggleImprovement,
  onDeleteImprovement,
  onOpenPaperChecklist,
}: SessionsScreenProps) {
  const [tab, setTab] = useState<'upcoming' | 'results' | 'shame'>('upcoming');
  const [now, setNow] = useState(() => new Date());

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
      state.sessions.find((s) => s.isUpcoming)?.id ||
      state.sessions[state.sessions.length - 1]?.id ||
      ''
  );
  const [resultsFilter, setResultsFilter] = useState<string>('all');
  const [gradeModal, setGradeModal] = useState<{sessionId: string; paperId: string} | null>(null);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionDate, setNewSessionDate] = useState('2027-05-01');
  const [newSessionUpcoming, setNewSessionUpcoming] = useState(
    () => !state.sessions.some((s) => s.isUpcoming)
  );
  const [pickingNewSessionDate, setPickingNewSessionDate] = useState(false);
  const [confirmRemoveEntry, setConfirmRemoveEntry] = useState<{
    sessionId: string;
    paperId: string;
    paperName: string;
    sessionName: string;
  } | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editSessionName, setEditSessionName] = useState('');
  const [editSessionDate, setEditSessionDate] = useState('2027-05-01');
  const [editSessionUpcoming, setEditSessionUpcoming] = useState(false);
  const [pickingEditSessionDate, setPickingEditSessionDate] = useState(false);
  const [shameDrafts, setShameDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // Ensure selectedSessionId and resultsFilter stay valid if sessions change
  const activeUpcoming = state.sessions.find((s) => s.isUpcoming) || state.sessions[state.sessions.length - 1];
  const viewedSession =
    state.sessions.find((s) => s.id === selectedSessionId) || activeUpcoming;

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
      onRemoveEntry(viewedSession.id, paperId);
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

  // Hall of Shame strictly C, D, E (never F!)
  const shameEntries = state.sessions.flatMap((session) =>
    session.entries
      .filter((e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame)
      .map((entry) => ({session, entry}))
  );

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
          Explore sessions, targets & results
        </p>
      </header>

      {/* Main Sub-tab switch */}
      <div
        className="grid grid-cols-3 p-1 rounded-full gap-1"
        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
      >
        {(
          [
            {id: 'upcoming', label: 'Explore'},
            {id: 'results', label: 'Results'},
            {id: 'shame', label: `Shame (${shameEntries.length})`},
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                setTab(t.id);
              }}
              className="h-9 rounded-full text-[12px] font-semibold whitespace-nowrap transition-all"
              style={{
                backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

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
                {s.isUpcoming && (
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
              setNewSessionUpcoming(!state.sessions.some((s) => s.isUpcoming));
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
            <Calendar className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[16px] font-bold font-display">No exam sessions yet</h3>
            <p
              className="text-[12px] leading-relaxed"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Add your upcoming or past ICAB sitting to plan target papers and track exam results.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setNewSessionUpcoming(!state.sessions.some((s) => s.isUpcoming));
              setNewSessionOpen(true);
            }}
            className="h-11 px-5 rounded-full text-[13px] font-bold inline-flex items-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Plus className="w-4 h-4" />
            Add exam session
          </button>
        </div>
      )}

      {/* EXPLORE / SESSION OVERVIEW TAB */}
      {tab === 'upcoming' && viewedSession && (
        <div className="space-y-3.5">
          <div
            className="rounded-[28px] p-5 space-y-3.5"
            style={{
              backgroundColor: viewedSession.isUpcoming
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-low)',
              color: viewedSession.isUpcoming
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold opacity-75">
                  {viewedSession.isUpcoming ? 'Active upcoming session' : 'Logged session'}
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
                  backgroundColor: viewedSession.isUpcoming
                    ? 'rgba(255,255,255,0.42)'
                    : 'var(--m3-surface-container-high)',
                }}
              >
                <Calendar className="w-3.5 h-3.5" />
                {formatDisplayDate(viewedSession.startDate)}
              </button>
            </div>

            {viewedSession.isUpcoming && countdown ? (
              <div className="flex items-baseline gap-3 tabular-nums-expressive">
                <div>
                  <span className="text-[32px] font-extrabold leading-none font-display">
                    {countdown.days}
                  </span>
                  <span className="text-[12px] font-semibold ml-1 opacity-75">days</span>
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
                  setEditSessionUpcoming(viewedSession.isUpcoming);
                }}
                className="h-10 px-3.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 press-scale"
                style={{
                  backgroundColor: viewedSession.isUpcoming
                    ? 'rgba(255,255,255,0.46)'
                    : 'var(--m3-surface-container-high)',
                  color: viewedSession.isUpcoming
                    ? 'var(--m3-on-primary-container)'
                    : 'var(--m3-on-surface)',
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit session
              </button>

              {!viewedSession.isUpcoming && (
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
          </div>

          {/* Interactive Session Paper Cards */}
          <div className="space-y-2.5">
            {viewedSession.entries.length === 0 ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="w-full rounded-[24px] p-6 text-center space-y-1.5 press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-low)',
                  color: 'var(--m3-on-surface-variant)',
                }}
              >
                <div className="text-[14px] font-bold" style={{color: 'var(--m3-on-surface)'}}>
                  No papers added to {viewedSession.name}
                </div>
                <div className="text-[12px]">Tap here to pick papers, log attempts, or record results.</div>
              </button>
            ) : (
              viewedSession.entries.map((entry) => {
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
                        setGradeModal({sessionId: viewedSession.id, paperId: entry.paperId});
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
                            : 'Planned · Tap to log result'}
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
                        {entry.examDate ? formatShortDate(entry.examDate) : 'Set date'}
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
                            if (entry.status === 'graded' || entry.improvementPoints.length > 0) {
                              setConfirmRemoveEntry({
                                sessionId: viewedSession.id,
                                paperId: entry.paperId,
                                paperName: paper.name,
                                sessionName: viewedSession.name,
                              });
                            } else {
                              onRemoveEntry(viewedSession.id, entry.paperId);
                            }
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 press-scale"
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

      {/* RESULTS TAB — ONLY actually logged papers with All / per-session filter */}
      {tab === 'results' && (() => {
        const sessionsWithEntries = state.sessions.filter((s) => s.entries.length > 0);
        const allRows = sessionsWithEntries.flatMap((session) =>
          session.entries.map((entry) => ({session, entry}))
        );
        const filteredRows =
          resultsFilter === 'all'
            ? allRows
            : allRows.filter((r) => r.session.id === resultsFilter);

        return (
          <div className="space-y-3">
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
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-high)',
                    color:
                      resultsFilter === 'all'
                        ? 'var(--m3-on-primary)'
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
                          ? 'var(--m3-primary)'
                          : 'var(--m3-surface-container-high)',
                        color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                      }}
                    >
                      {s.name} ({s.entries.length})
                    </button>
                  );
                })}
              </div>
            )}

            <div
              className="rounded-[26px] p-4 space-y-2.5"
              style={{backgroundColor: 'var(--m3-surface-container-low)'}}
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[16px] font-bold font-display">
                  {resultsFilter === 'all'
                    ? 'All logged results'
                    : `${state.sessions.find((s) => s.id === resultsFilter)?.name || 'Session'} results`}
                </h3>
                <span className="text-[11.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  {filteredRows.length} {filteredRows.length === 1 ? 'paper' : 'papers'}
                </span>
              </div>

              {filteredRows.length === 0 ? (
                <div
                  className="rounded-[20px] py-8 px-4 text-center space-y-1.5"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    color: 'var(--m3-on-surface-variant)',
                  }}
                >
                  <div className="text-[14px] font-bold" style={{color: 'var(--m3-on-surface)'}}>
                    No logged results yet
                  </div>
                  <div className="text-[12px]">
                    Add papers to a session to log attempts and track your results here.
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredRows.map(({session, entry}) => {
                    const paper = PAPER_BY_ID[entry.paperId];
                    if (!paper) return null;
                    const gradeMeta = entry.grade ? GRADE_DEFS[entry.grade] : null;
                    return (
                      <button
                        key={`${session.id}-${entry.paperId}`}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tap', 10);
                          setGradeModal({sessionId: session.id, paperId: entry.paperId});
                        }}
                        className="w-full text-left p-3.5 rounded-[20px] flex items-center justify-between gap-2.5 press-scale transition-colors"
                        style={{
                          backgroundColor:
                            entry.status === 'graded' && gradeMeta
                              ? gradeMeta.tone === 'success'
                                ? 'color-mix(in srgb, var(--m3-success-container) 55%, var(--m3-surface-container-lowest))'
                                : gradeMeta.tone === 'danger'
                                ? 'color-mix(in srgb, var(--m3-error-container) 55%, var(--m3-surface-container-lowest))'
                                : gradeMeta.tone === 'warning'
                                ? 'color-mix(in srgb, var(--m3-tertiary-container) 55%, var(--m3-surface-container-lowest))'
                                : 'var(--m3-surface-container-lowest)'
                              : 'var(--m3-surface-container-lowest)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-semibold leading-snug">
                            {paper.name}
                          </div>
                          <div
                            className="text-[11px] mt-0.5"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {session.name} · {paper.level}
                          </div>
                        </div>
                        <span
                          className="text-[11.5px] font-bold shrink-0 text-right max-w-[140px] leading-snug"
                          style={{
                            color:
                              entry.status === 'graded' && gradeMeta
                                ? gradeMeta.tone === 'success'
                                  ? 'var(--m3-success)'
                                  : gradeMeta.tone === 'danger'
                                  ? 'var(--m3-error)'
                                  : 'var(--m3-tertiary)'
                                : 'var(--m3-primary)',
                          }}
                        >
                          {entry.status === 'graded' && gradeMeta
                            ? entry.grade === 'cn' && entry.conversionCompleted
                              ? 'Converted (cn)'
                              : formatGradeFull(entry.grade!)
                            : entry.status === 'pending'
                            ? 'Result pending'
                            : 'Planned'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* HALL OF SHAME TAB */}
      {tab === 'shame' && (
        <div className="space-y-3">
          <div
            className="rounded-[22px] p-4 text-[12px] leading-relaxed"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            Failed attempts appear here with your improvement checklist. Papers marked{' '}
            <strong style={{color: 'var(--m3-on-surface)'}}>Not appeared</strong> never count as
            a failure.
          </div>

          {shameEntries.length === 0 ? (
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
            shameEntries.map(({session, entry}) => {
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
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                        {session.name} · {formatGradeFull(entry.grade)}
                      </div>
                      <h3 className="text-[15px] font-bold leading-snug mt-0.5">{paper.name}</h3>
                    </div>
                    <M3RadialProgress
                      value={pct}
                      size={44}
                      strokeWidth={4.5}
                      color="var(--m3-error)"
                      trackColor="var(--m3-error-container)"
                    >
                      <span className="text-[10px] font-bold tabular-nums-expressive">
                        {donePts}/{totalPts}
                      </span>
                    </M3RadialProgress>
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
                          onClick={() => onDeleteImprovement(session.id, entry.paperId, pt.id)}
                          className="p-1 opacity-55 hover:opacity-100"
                          aria-label="Delete point"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shameDrafts[draftKey] || ''}
                      onChange={(e) =>
                        setShameDrafts((d) => ({...d, [draftKey]: e.target.value}))
                      }
                      placeholder="Add improvement point..."
                      className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
                      style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = shameDrafts[draftKey] || '';
                        if (txt.trim()) {
                          onAddImprovement(session.id, entry.paperId, txt);
                          setShameDrafts((d) => ({...d, [draftKey]: ''}));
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
              if (viewedSession?.isUpcoming && st?.isPassed && !alreadyPickedInThisSession) {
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

      {/* Log Grade / Status Sheet (Full forms prominent!) */}
      <PhoneBottomSheet
        open={Boolean(gradeModal)}
        onClose={() => setGradeModal(null)}
        title={gradeModal ? PAPER_BY_ID[gradeModal.paperId]?.name || 'Log result' : ''}
        subtitle={
          gradeModal
            ? `${state.sessions.find((s) => s.id === gradeModal.sessionId)?.name || ''} · Select status or result`
            : ''
        }
      >
        {gradeModal && (() => {
          const entry = state.sessions
            .find((s) => s.id === gradeModal.sessionId)
            ?.entries.find((e) => e.paperId === gradeModal.paperId);
          return (
            <div className="space-y-3 pb-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUpsertEntry(gradeModal.sessionId, gradeModal.paperId, {
                      status: 'planned',
                      grade: undefined,
                    });
                    setGradeModal(null);
                  }}
                  className="h-11 rounded-[18px] text-[12.5px] font-semibold press-scale"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  Planned
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpsertEntry(gradeModal.sessionId, gradeModal.paperId, {
                      status: 'pending',
                      grade: undefined,
                    });
                    setGradeModal(null);
                  }}
                  className="h-11 rounded-[18px] text-[12.5px] font-semibold press-scale"
                  style={{
                    backgroundColor: 'var(--m3-tertiary-container)',
                    color: 'var(--m3-on-tertiary-container)',
                  }}
                >
                  Result pending
                </button>
              </div>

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
                  className="w-full h-11 rounded-[18px] text-[12.5px] font-bold press-scale"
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
                    ? 'Conversion course completed (tap to undo)'
                    : 'Mark conversion course completed'}
                </button>
              )}

              <div className="space-y-1.5">
                {GRADE_ORDER.map((g) => {
                  const meta = GRADE_DEFS[g];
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
                      className="w-full text-left px-4 py-3 rounded-[20px] flex items-center justify-between gap-2 press-scale transition-opacity hover:opacity-90"
                      style={{
                        backgroundColor:
                          meta.tone === 'success'
                            ? 'var(--m3-success-container)'
                            : meta.tone === 'danger'
                            ? 'var(--m3-error-container)'
                            : meta.tone === 'warning'
                            ? 'var(--m3-tertiary-container)'
                            : 'var(--m3-surface-container-high)',
                        color:
                          meta.tone === 'success'
                            ? 'var(--m3-on-success-container)'
                            : meta.tone === 'danger'
                            ? 'var(--m3-on-error-container)'
                            : meta.tone === 'warning'
                            ? 'var(--m3-on-tertiary-container)'
                            : 'var(--m3-on-surface)',
                      }}
                    >
                      <span className="text-[13.5px] font-semibold">{formatGradeFull(g)}</span>
                      <span className="text-[11px] font-semibold shrink-0 opacity-75">
                        {meta.goesToHallOfShame
                          ? 'Shame'
                          : meta.countsAsPassed
                          ? 'Passed'
                          : meta.code === 'F'
                          ? 'No attempt'
                          : 'Conversion'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {entry && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveEntry(gradeModal.sessionId, gradeModal.paperId);
                    setGradeModal(null);
                  }}
                  className="w-full h-10 rounded-full text-[12px] font-semibold press-scale"
                  style={{color: 'var(--m3-error)'}}
                >
                  Remove from {state.sessions.find((s) => s.id === gradeModal.sessionId)?.name}
                </button>
              )}
            </div>
          );
        })()}
      </PhoneBottomSheet>

      {/* Add Session Sheet */}
      <PhoneBottomSheet
        open={newSessionOpen}
        onClose={() => setNewSessionOpen(false)}
        title="Add exam session"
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
              disabled={!newSessionName.trim()}
              onClick={() => {
                if (newSessionName.trim()) {
                  const id = onAddSession(newSessionName.trim(), newSessionDate, newSessionUpcoming);
                  setSelectedSessionId(id);
                  setNewSessionName('');
                  setNewSessionOpen(false);
                }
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
          <input
            type="text"
            value={newSessionName}
            onChange={(e) => setNewSessionName(e.target.value)}
            placeholder="Session name (e.g., May 2027)"
            className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          />
          <button
            type="button"
            onClick={() => setPickingNewSessionDate(true)}
            className="w-full text-left p-3.5 rounded-[20px] press-scale"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          >
            <span className="text-[11px] block" style={{color: 'var(--m3-on-surface-variant)'}}>
              Session start date
            </span>
            <span className="text-[14px] font-bold">
              {formatShortDate(newSessionDate)} ({newSessionDate.slice(0, 4)})
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              setNewSessionUpcoming((v) => !v);
            }}
            className="w-full p-3.5 rounded-[20px] flex items-center justify-between gap-2 text-left press-scale"
            style={{
              backgroundColor: newSessionUpcoming
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-highest)',
              color: newSessionUpcoming
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            <div>
              <div className="text-[13px] font-bold">Set as active upcoming</div>
              <div className="text-[11px] opacity-80">Shows live countdown on Journey</div>
            </div>
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: newSessionUpcoming
                  ? 'var(--m3-primary)'
                  : 'var(--m3-surface-container-lowest)',
                color: newSessionUpcoming ? 'var(--m3-on-primary)' : 'transparent',
              }}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.8]" />
            </span>
          </button>
        </div>
      </PhoneBottomSheet>

      {/* M3 Expressive Date Pickers */}
      <M3DatePickerSheet
        open={Boolean(pickingSessionDateId)}
        onClose={() => setPickingSessionDateId(null)}
        title="Exam session start date"
        value={viewedSession?.startDate || '2027-05-01'}
        onConfirm={(iso) =>
          pickingSessionDateId && onUpdateSessionDate(pickingSessionDateId, iso)
        }
      />
      <M3DatePickerSheet
        open={Boolean(pickingPaperDate)}
        onClose={() => setPickingPaperDate(null)}
        title="Paper timetable date"
        value={pickingPaperDate?.value || viewedSession?.startDate || '2027-05-01'}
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
        open={pickingNewSessionDate}
        onClose={() => setPickingNewSessionDate(false)}
        title="New session start date"
        value={newSessionDate}
        onConfirm={(iso) => setNewSessionDate(iso)}
      />

      {/* Edit Existing Session Sheet (rename + date + active upcoming) */}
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
                    isUpcoming: editSessionUpcoming,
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
          <button
            type="button"
            onClick={() => setPickingEditSessionDate(true)}
            className="w-full text-left p-3.5 rounded-[20px] press-scale"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          >
            <span className="text-[11px] block" style={{color: 'var(--m3-on-surface-variant)'}}>
              Session start date
            </span>
            <span className="text-[14px] font-bold tabular-nums-expressive">
              {formatDisplayDate(editSessionDate)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              setEditSessionUpcoming((v) => !v);
            }}
            className="w-full p-3.5 rounded-[20px] flex items-center justify-between gap-2 text-left press-scale"
            style={{
              backgroundColor: editSessionUpcoming
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-highest)',
              color: editSessionUpcoming
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            <div>
              <div className="text-[13px] font-bold">Active upcoming session</div>
              <div className="text-[11px] opacity-80">Shows live countdown on Journey</div>
            </div>
            <span
              className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: editSessionUpcoming
                  ? 'var(--m3-primary)'
                  : 'var(--m3-surface-container-lowest)',
                color: editSessionUpcoming ? 'var(--m3-on-primary)' : 'transparent',
              }}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.8]" />
            </span>
          </button>
        </div>
      </PhoneBottomSheet>

      <M3DatePickerSheet
        open={pickingEditSessionDate}
        onClose={() => setPickingEditSessionDate(false)}
        title="Edit session start date"
        value={editSessionDate}
        onConfirm={(iso) => {
          const oldYear = editSessionDate.slice(0, 4);
          const newYear = iso.slice(0, 4);
          if (oldYear !== newYear && editSessionName.includes(oldYear)) {
            setEditSessionName((prev) => prev.replace(oldYear, newYear));
          }
          setEditSessionDate(iso);
        }}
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
    </div>
  );
}
