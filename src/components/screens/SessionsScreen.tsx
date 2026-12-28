import {useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  FileText,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  GRADE_DEFS,
  GRADE_ORDER,
  ICAB_NOTICE_URL,
  ICAB_PAPERS,
  PAPER_BY_ID,
} from '../../data/icabCurriculum';
import {ICABGrade, SessionEntryStatus, TrackerState} from '../../types/icab';
import {
  checkEligibility,
  computePaperStatuses,
  formatShortDate,
  getUpcomingSessionCountdown,
  parseLegacyResultSheet,
} from '../../utils/calculations';
import {PhoneBottomSheet} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';

interface SessionsScreenProps {
  state: TrackerState;
  onUpdateSessionDate: (sessionId: string, startDate: string) => void;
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
  onAddSession: (name: string, startDate: string) => string;
  onAdvanceToNov2027: () => void;
  onAddImprovement: (sessionId: string, paperId: string, text: string) => void;
  onToggleImprovement: (sessionId: string, paperId: string, pointId: string) => void;
  onDeleteImprovement: (sessionId: string, paperId: string, pointId: string) => void;
}

export function SessionsScreen({
  state,
  onUpdateSessionDate,
  onUpsertEntry,
  onRemoveEntry,
  onAddSession,
  onAdvanceToNov2027,
  onAddImprovement,
  onToggleImprovement,
  onDeleteImprovement,
}: SessionsScreenProps) {
  const [tab, setTab] = useState<'upcoming' | 'results' | 'shame'>('upcoming');
  const [now, setNow] = useState(() => new Date());

  const [pickingSessionDateId, setPickingSessionDateId] = useState<string | null>(null);
  const [pickingPaperDate, setPickingPaperDate] = useState<{sessionId: string; paperId: string; value: string} | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [eligibilityWarn, setEligibilityWarn] = useState<{
    paperId: string;
    reasons: string[];
    provisional: boolean;
  } | null>(null);

  const [activeResultSessionId, setActiveResultSessionId] = useState<string>(
    () => state.sessions.find((s) => s.id === 'nov-2026')?.id || state.sessions[state.sessions.length - 1]?.id || ''
  );
  const [gradeModal, setGradeModal] = useState<{sessionId: string; paperId: string} | null>(null);
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const [importText, setImportText] = useState('Business Strategy: B\nTax Planning & Compliance: ex');
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [newSessionDate, setNewSessionDate] = useState('2027-11-01');
  const [pickingNewSessionDate, setPickingNewSessionDate] = useState(false);

  const [shameDrafts, setShameDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const statuses = computePaperStatuses(state.sessions);
  const upcoming = state.sessions.find((s) => s.isUpcoming);
  const countdown = upcoming ? getUpcomingSessionCountdown(upcoming.startDate, now) : null;
  const selectedIds = upcoming ? upcoming.entries.map((e) => e.paperId) : [];

  const handleToggleTargetPaper = (paperId: string) => {
    if (!upcoming) return;
    const exists = upcoming.entries.some((e) => e.paperId === paperId);
    if (exists) {
      onRemoveEntry(upcoming.id, paperId);
      return;
    }

    const st = statuses[paperId];
    const provisional = Boolean(st?.hasPendingResult);
    const elig = checkEligibility(paperId, statuses, selectedIds);

    if (!elig.eligible) {
      setEligibilityWarn({paperId, reasons: elig.missingReasons, provisional});
      return;
    }

    onUpsertEntry(upcoming.id, paperId, {status: 'planned', provisional});
  };

  // Hall of Shame entries: STRICTLY C, D, or E (never F!)
  const shameEntries = state.sessions.flatMap((session) =>
    session.entries
      .filter((e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame)
      .map((entry) => ({session, entry}))
  );

  const activeResultSession =
    state.sessions.find((s) => s.id === activeResultSessionId) || state.sessions[0];

  const parsedPreview = parseLegacyResultSheet(importText);

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1 flex items-start justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Sessions</h1>
          <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
            Targets, ICAB grades & Hall of Shame
          </p>
        </div>
        <button
          type="button"
          onClick={() => setImportSheetOpen(true)}
          className="h-9 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale shrink-0"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <FileText className="w-3.5 h-3.5" />
          Import sheet
        </button>
      </div>

      {/* Sub-tab switch */}
      <div
        className="flex p-1 rounded-full gap-1"
        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
      >
        {(
          [
            {id: 'upcoming', label: upcoming?.name.replace(' 202', " '2") || 'Upcoming'},
            {id: 'results', label: 'Results'},
            {id: 'shame', label: `Shame (${shameEntries.length})`},
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="flex-1 h-8 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all"
              style={{
                backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* UPCOMING TAB */}
      {tab === 'upcoming' && upcoming && countdown && (
        <div className="space-y-3.5">
          <div
            className="rounded-[26px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-primary-container)', color: 'var(--m3-on-primary-container)'}}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold opacity-80">Active upcoming session</p>
                <h2 className="text-[20px] font-bold">{upcoming.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPickingSessionDateId(upcoming.id)}
                className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1"
                style={{backgroundColor: 'rgba(255,255,255,0.38)'}}
              >
                <Calendar className="w-3.5 h-3.5" />
                {formatShortDate(upcoming.startDate)}
              </button>
            </div>
            <div className="flex items-center gap-4 text-[13px] font-semibold tabular-nums-expressive">
              <span>{countdown.days}d</span>
              <span>{countdown.hours}h</span>
              <span>{countdown.minutes}m remaining</span>
            </div>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="h-9 px-4 rounded-full text-[12px] font-semibold flex items-center gap-1.5 press-scale"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                <Plus className="w-3.5 h-3.5" />
                Choose target papers
              </button>
              {upcoming.name === 'May 2027' && (
                <button
                  type="button"
                  onClick={onAdvanceToNov2027}
                  className="h-9 px-3.5 rounded-full text-[11px] font-semibold flex items-center gap-1 press-scale"
                  style={{backgroundColor: 'rgba(0,0,0,0.08)'}}
                >
                  Move to Nov 2027
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            {upcoming.entries.length === 0 ? (
              <div
                className="rounded-2xl p-5 text-center text-[12px]"
                style={{backgroundColor: 'var(--m3-surface-container-low)', color: 'var(--m3-on-surface-variant)'}}
              >
                Tap "Choose target papers" to build your {upcoming.name} exam schedule.
              </div>
            ) : (
              upcoming.entries.map((entry) => {
                const paper = PAPER_BY_ID[entry.paperId];
                if (!paper) return null;
                return (
                  <div
                    key={entry.paperId}
                    className="rounded-[20px] p-3.5 space-y-2"
                    style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                          {paper.code} · {paper.level}
                          {entry.provisional ? ' · Provisional (pending result)' : ''}
                        </div>
                        <div className="text-[14px] font-semibold leading-snug">{paper.name}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveEntry(upcoming.id, entry.paperId)}
                        className="p-1.5 rounded-full opacity-60 hover:opacity-100"
                        aria-label={`Remove ${paper.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {entry.eligibilityOverrideReason && (
                      <div
                        className="rounded-xl px-2.5 py-1.5 text-[11px] flex items-start gap-1.5"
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
                            sessionId: upcoming.id,
                            paperId: entry.paperId,
                            value: entry.examDate || upcoming.startDate,
                          })
                        }
                        className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5"
                        style={{
                          backgroundColor: 'var(--m3-surface-container-high)',
                          color: 'var(--m3-on-surface)',
                        }}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {entry.examDate ? `Exam: ${formatShortDate(entry.examDate)}` : 'Set exam date'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setGradeModal({sessionId: upcoming.id, paperId: entry.paperId})}
                        className="h-8 px-3 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--m3-secondary-container)',
                          color: 'var(--m3-on-secondary-container)',
                        }}
                      >
                        {entry.status === 'pending'
                          ? 'Result pending'
                          : entry.status === 'graded' && entry.grade
                          ? `Grade: ${entry.grade}`
                          : 'Planned · Log grade'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* RESULTS TAB */}
      {tab === 'results' && activeResultSession && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto phone-scroll pb-1">
            {state.sessions.map((s) => {
              const active = s.id === activeResultSession.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveResultSessionId(s.id)}
                  className="h-8 px-3 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--m3-primary)' : 'var(--m3-surface-container-high)',
                    color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                  }}
                >
                  {s.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setNewSessionOpen(true)}
              className="h-8 px-3 rounded-full text-[11px] font-semibold shrink-0 flex items-center gap-1"
              style={{
                backgroundColor: 'var(--m3-secondary-container)',
                color: 'var(--m3-on-secondary-container)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Session
            </button>
          </div>

          <div
            className="rounded-[24px] p-4 space-y-2"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold">{activeResultSession.name}</h3>
              <span className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                {activeResultSession.entries.length} paper(s)
              </span>
            </div>
            <div className="divide-y" style={{borderColor: 'var(--m3-outline-variant)'}}>
              {ICAB_PAPERS.map((paper) => {
                const entry = activeResultSession.entries.find((e) => e.paperId === paper.id);
                const overallSt = statuses[paper.id];
                return (
                  <div
                    key={paper.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                    style={{borderColor: 'var(--m3-outline-variant)'}}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium truncate">{paper.name}</div>
                      <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                        {paper.code} · {overallSt?.attempts || 0} att.
                        {overallSt?.isPassed ? ` · Locked pass (${overallSt.passedByGrade})` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {entry?.grade === 'cn' && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpsertEntry(activeResultSession.id, paper.id, {
                              grade: 'cn',
                              status: 'graded',
                              conversionCompleted: !entry.conversionCompleted,
                            })
                          }
                          className="h-7 px-2 rounded-full text-[10px] font-semibold"
                          style={{
                            backgroundColor: entry.conversionCompleted
                              ? 'var(--m3-success-container)'
                              : 'var(--m3-tertiary-container)',
                            color: entry.conversionCompleted
                              ? 'var(--m3-on-success-container)'
                              : 'var(--m3-on-tertiary-container)',
                          }}
                        >
                          {entry.conversionCompleted ? 'Conv. done' : 'Mark conv.'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setGradeModal({sessionId: activeResultSession.id, paperId: paper.id})
                        }
                        className="h-8 px-3 rounded-full text-[11px] font-semibold min-w-[66px]"
                        style={{
                          backgroundColor:
                            entry?.status === 'graded' && entry.grade
                              ? GRADE_DEFS[entry.grade].tone === 'success'
                                ? 'var(--m3-success-container)'
                                : GRADE_DEFS[entry.grade].tone === 'danger'
                                ? 'var(--m3-error-container)'
                                : GRADE_DEFS[entry.grade].tone === 'warning'
                                ? 'var(--m3-tertiary-container)'
                                : 'var(--m3-surface-container-high)'
                              : entry?.status === 'pending'
                              ? 'var(--m3-tertiary-container)'
                              : 'var(--m3-surface-container-high)',
                          color:
                            entry?.status === 'graded' && entry.grade
                              ? GRADE_DEFS[entry.grade].tone === 'success'
                                ? 'var(--m3-on-success-container)'
                                : GRADE_DEFS[entry.grade].tone === 'danger'
                                ? 'var(--m3-on-error-container)'
                                : GRADE_DEFS[entry.grade].tone === 'warning'
                                ? 'var(--m3-on-tertiary-container)'
                                : 'var(--m3-on-surface)'
                              : 'var(--m3-on-surface)',
                        }}
                      >
                        {entry?.status === 'graded' && entry.grade
                          ? entry.grade
                          : entry?.status === 'pending'
                          ? 'Pending'
                          : entry?.status === 'planned'
                          ? 'Planned'
                          : '+ Log'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* HALL OF SHAME TAB */}
      {tab === 'shame' && (
        <div className="space-y-3">
          <div
            className="rounded-2xl p-3.5 text-[12px] leading-relaxed"
            style={{backgroundColor: 'var(--m3-surface-container-low)', color: 'var(--m3-on-surface-variant)'}}
          >
            Only failed attempts (<strong style={{color: 'var(--m3-on-surface)'}}>C, D, E</strong>)
            appear here. Grade <strong style={{color: 'var(--m3-on-surface)'}}>F</strong> (Not
            appeared) is never a fail and stays out of the Hall of Shame.
          </div>

          {shameEntries.length === 0 ? (
            <div
              className="rounded-[24px] p-6 text-center text-[13px]"
              style={{backgroundColor: 'var(--m3-surface-container-low)', color: 'var(--m3-on-surface-variant)'}}
            >
              No failed attempts logged. Keep it spotless!
            </div>
          ) : (
            shameEntries.map(({session, entry}) => {
              const paper = PAPER_BY_ID[entry.paperId];
              if (!paper || !entry.grade) return null;
              const draftKey = `${session.id}-${entry.paperId}`;
              return (
                <div
                  key={draftKey}
                  className="rounded-[24px] p-4 space-y-3"
                  style={{backgroundColor: 'var(--m3-surface-container-low)'}}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                        {session.name} · {paper.code}
                      </div>
                      <h3 className="text-[15px] font-bold leading-snug">{paper.name}</h3>
                    </div>
                    <span
                      className="h-8 px-3 rounded-full text-[12px] font-bold flex items-center"
                      style={{
                        backgroundColor: 'var(--m3-error-container)',
                        color: 'var(--m3-on-error-container)',
                      }}
                    >
                      Grade {entry.grade}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {entry.improvementPoints.map((pt) => (
                      <div
                        key={pt.id}
                        className="flex items-start gap-2.5 px-3 py-2 rounded-xl"
                        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
                      >
                        <button
                          type="button"
                          onClick={() => onToggleImprovement(session.id, entry.paperId, pt.id)}
                          className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                          style={{
                            backgroundColor: pt.done
                              ? 'var(--m3-success)'
                              : 'var(--m3-surface-container-lowest)',
                            color: pt.done ? 'var(--m3-on-success)' : 'transparent',
                          }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <span
                          className={`flex-1 text-[12px] leading-snug ${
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
                      placeholder="Add improvement point for next attempt..."
                      className="flex-1 h-9 px-3 rounded-xl text-[12px] border outline-none"
                      style={{
                        backgroundColor: 'var(--m3-surface-container-lowest)',
                        borderColor: 'var(--m3-outline-variant)',
                      }}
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
                      className="h-9 px-3.5 rounded-full text-[12px] font-semibold press-scale shrink-0"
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

      {/* Target Paper Picker Sheet (with live ICAB eligibility checks) */}
      <PhoneBottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={`Pick ${upcoming?.name || ''} papers`}
        subtitle="Provisional papers with pending results are allowed"
      >
        <div className="space-y-1.5 pb-2">
          <a
            href={ICAB_NOTICE_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-semibold underline block mb-2"
            style={{color: 'var(--m3-primary)'}}
          >
            View ICAB Enrolment Notice (22 July 2025)
          </a>
          {ICAB_PAPERS.map((paper) => {
            const st = statuses[paper.id];
            const picked = selectedIds.includes(paper.id);
            const elig = checkEligibility(paper.id, statuses, selectedIds);
            return (
              <button
                key={paper.id}
                type="button"
                onClick={() => handleToggleTargetPaper(paper.id)}
                className="w-full text-left p-3 rounded-2xl border flex items-start justify-between gap-2 transition-colors"
                style={{
                  backgroundColor: picked
                    ? 'var(--m3-primary-container)'
                    : 'var(--m3-surface-container-lowest)',
                  borderColor: picked ? 'var(--m3-primary)' : 'var(--m3-outline-variant)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-snug">
                    {paper.code} · {paper.name}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                    {st?.isPassed
                      ? `Already passed (${st.passedByGrade})`
                      : st?.hasPendingResult
                      ? 'Result pending · can select as provisional'
                      : elig.eligible
                      ? 'Eligible'
                      : elig.missingReasons[0]}
                  </div>
                </div>
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: picked
                      ? 'var(--m3-primary)'
                      : 'var(--m3-surface-container-high)',
                    color: picked ? 'var(--m3-on-primary)' : 'transparent',
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })}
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
                if (upcoming && eligibilityWarn) {
                  onUpsertEntry(upcoming.id, eligibilityWarn.paperId, {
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
          className="rounded-2xl p-4 space-y-2 text-[13px]"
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
          <p className="text-[11px] opacity-85 pt-1">
            You can still add this paper to your session targets if you expect exemptions or
            pending results to clear first.
          </p>
        </div>
      </PhoneBottomSheet>

      {/* Log Grade / Status Sheet */}
      <PhoneBottomSheet
        open={Boolean(gradeModal)}
        onClose={() => setGradeModal(null)}
        title={gradeModal ? PAPER_BY_ID[gradeModal.paperId]?.name || 'Log grade' : ''}
        subtitle="A/B/ex/ep lock as passed permanently"
      >
        {gradeModal && (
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
                className="h-10 rounded-2xl text-[12px] font-semibold"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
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
                className="h-10 rounded-2xl text-[12px] font-semibold"
                style={{
                  backgroundColor: 'var(--m3-tertiary-container)',
                  color: 'var(--m3-on-tertiary-container)',
                }}
              >
                Result pending
              </button>
            </div>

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
                    className="w-full text-left px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 transition-colors hover:opacity-90"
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
                    <div>
                      <span className="text-[14px] font-bold mr-2">{meta.label}</span>
                      <span className="text-[12px]">{meta.meaning}</span>
                    </div>
                    <span className="text-[10px] font-semibold shrink-0 opacity-80">
                      {meta.goesToHallOfShame
                        ? 'Hall of Shame'
                        : meta.countsAsPassed
                        ? 'Passed'
                        : meta.code === 'F'
                        ? 'No attempt'
                        : 'Pending conv.'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </PhoneBottomSheet>

      {/* Legacy Result Sheet Importer */}
      <PhoneBottomSheet
        open={importSheetOpen}
        onClose={() => setImportSheetOpen(false)}
        title="Import old result sheet"
        subtitle="Auto-maps legacy names like Business Strategy"
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportSheetOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!activeResultSession) return;
                for (const row of parsedPreview) {
                  if (row.paper && row.grade) {
                    onUpsertEntry(activeResultSession.id, row.paper.id, {
                      status: 'graded',
                      grade: row.grade,
                    });
                  }
                }
                setImportSheetOpen(false);
                setTab('results');
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Import matched
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            className="w-full p-3 rounded-2xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
          <div className="space-y-1.5 text-[11px]">
            {parsedPreview.map((r, i) => (
              <div
                key={i}
                className="px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <span className="truncate">
                  {r.paper ? r.paper.name : `Unmatched: ${r.rawLine}`}
                  {r.wasAlias ? ' (mapped)' : ''}
                </span>
                {r.grade && <strong className="shrink-0">{r.grade}</strong>}
              </div>
            ))}
          </div>
        </div>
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
              onClick={() => {
                if (newSessionName.trim()) {
                  const id = onAddSession(newSessionName.trim(), newSessionDate);
                  setActiveResultSessionId(id);
                  setNewSessionName('');
                  setNewSessionOpen(false);
                }
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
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
            placeholder="Session name (e.g., March 2025)"
            className="w-full h-11 px-3.5 rounded-2xl text-sm border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
          <button
            type="button"
            onClick={() => setPickingNewSessionDate(true)}
            className="w-full text-left p-3.5 rounded-2xl border"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          >
            <span className="text-[11px] block" style={{color: 'var(--m3-on-surface-variant)'}}>
              Session start date
            </span>
            <span className="text-sm font-semibold">{formatShortDate(newSessionDate)} ({newSessionDate.slice(0, 4)})</span>
          </button>
        </div>
      </PhoneBottomSheet>

      {/* M3 Expressive Date Pickers */}
      <M3DatePickerSheet
        open={Boolean(pickingSessionDateId)}
        onClose={() => setPickingSessionDateId(null)}
        title="Exam session start date"
        value={upcoming?.startDate || '2027-05-01'}
        onConfirm={(iso) => pickingSessionDateId && onUpdateSessionDate(pickingSessionDateId, iso)}
      />
      <M3DatePickerSheet
        open={Boolean(pickingPaperDate)}
        onClose={() => setPickingPaperDate(null)}
        title="Paper timetable date"
        value={pickingPaperDate?.value || upcoming?.startDate || '2027-05-01'}
        onConfirm={(iso) => {
          if (pickingPaperDate) {
            onUpsertEntry(pickingPaperDate.sessionId, pickingPaperDate.paperId, {examDate: iso});
          }
        }}
        onClear={() => {
          if (pickingPaperDate) {
            onUpsertEntry(pickingPaperDate.sessionId, pickingPaperDate.paperId, {examDate: undefined});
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
    </div>
  );
}
