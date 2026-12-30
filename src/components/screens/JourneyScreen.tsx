import {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Pencil,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {triggerHaptic} from '../../utils/haptics';
import {AppTab, PaperLevel, TrackerState} from '../../types/icab';
import {
  canBeActiveUpcomingSession,
  comparePapersByLevelAndOrder,
  computeArticleshipSummary,
  computePaperProgress,
  computePaperStatuses,
  formatDisplayDate,
  formatDurationCompact,
  formatShortDate,
  getActiveUpcomingSession,
  getPastPaperEligibleSessions,
  getSuggestedUpcomingSessions,
  getUpcomingSessionCountdown,
  hasSessionEnded,
  todayISO,
} from '../../utils/calculations';
import {
  M3RadialProgress,
  PhoneBottomSheet,
  WavyProgress,
} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';
import {M3AppIcon} from '../m3/M3Icon';
import {StudyRhythmCard} from '../m3/StudyRhythmCard';

interface JourneyScreenProps {
  state: TrackerState;
  onNavigate: (tab: AppTab) => void;
  onOpenPapersLevel: (level: PaperLevel) => void;
  onOpenPaperChecklist: (paperId: string) => void;
  onUpdateArticleship: (start: string, end: string, firmName?: string) => void;
  onToggleArticleshipConfirm: (confirmed: boolean) => void;
  onUpdateSessionDate: (sessionId: string, startDate: string) => void;
  onUpdateSession: (
    sessionId: string,
    patch: {name?: string; startDate?: string; endDate?: string; isUpcoming?: boolean}
  ) => void;
  onCreateUpcomingSession: (name: string, startDate: string) => void;
  onSetActiveUpcoming: (sessionId: string) => boolean;
  onOpenSessionsResults: () => void;
}

export function JourneyScreen({
  state,
  onNavigate,
  onOpenPapersLevel,
  onOpenPaperChecklist,
  onUpdateArticleship,
  onToggleArticleshipConfirm,
  onUpdateSessionDate,
  onUpdateSession,
  onCreateUpcomingSession,
  onSetActiveUpcoming,
  onOpenSessionsResults,
}: JourneyScreenProps) {
  const [now, setNow] = useState(() => new Date());
  const [editingArticleship, setEditingArticleship] = useState(false);
  const [firmDraft, setFirmDraft] = useState(state.articleship.firmName);
  const [startDraft, setStartDraft] = useState(state.articleship.startDate);
  const [endDraft, setEndDraft] = useState(state.articleship.endDate);
  const [pickingDate, setPickingDate] = useState<
    null | 'artStart' | 'artEnd' | 'session' | 'newSession'
  >(null);
  const [editingUpcomingOpen, setEditingUpcomingOpen] = useState(false);
  const [upcomingNameDraft, setUpcomingNameDraft] = useState('');
  const [upcomingStartDraft, setUpcomingStartDraft] = useState('');
  const [creatingUpcomingOpen, setCreatingUpcomingOpen] = useState(false);
  const [newUpcomingName, setNewUpcomingName] = useState('');
  const [newUpcomingDate, setNewUpcomingDate] = useState('');
  const [quickDateError, setQuickDateError] = useState<string | null>(null);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [regCopied, setRegCopied] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const statuses = useMemo(() => computePaperStatuses(state.sessions), [state.sessions]);
  const passedCount = useMemo(
    () => ICAB_PAPERS.filter((p) => statuses[p.id]?.isPassed).length,
    [statuses]
  );
  const totalPapers = ICAB_PAPERS.length; // 17
  const overallPct = (passedCount / totalPapers) * 100;

  const levelBreakdown = useMemo(
    () =>
      (['Certificate', 'Professional', 'Advanced'] as PaperLevel[]).map((lvl) => {
        const list = ICAB_PAPERS.filter((p) => p.level === lvl);
        const done = list.filter((p) => statuses[p.id]?.isPassed).length;
        return {level: lvl, done, total: list.length};
      }),
    [statuses]
  );

  const artSummary = computeArticleshipSummary(state.articleship, now);
  const upcomingSession = useMemo(
    () => getActiveUpcomingSession(state.sessions, now),
    [state.sessions, now]
  );
  const existingFutureSessions = useMemo(
    () => state.sessions.filter((s) => canBeActiveUpcomingSession(s, now)),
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
  const countdown = upcomingSession
    ? getUpcomingSessionCountdown(upcomingSession.startDate, now)
    : null;
  const upcomingEnded = upcomingSession ? hasSessionEnded(upcomingSession, now) : false;

  const sortedUpcomingEntries = useMemo(
    () =>
      upcomingSession
        ? [...upcomingSession.entries].sort((a, b) =>
            comparePapersByLevelAndOrder(a.paperId, b.paperId)
          )
        : [],
    [upcomingSession]
  );

  const totalTargetStudyMinutes = useMemo(
    () =>
      state.studyLogs
        .filter(
          (l) =>
            l.kind !== 'additional' &&
            upcomingSession?.entries.some((e) => e.paperId === l.paperId)
        )
        .reduce((sum, l) => sum + l.durationMinutes, 0),
    [state.studyLogs, upcomingSession]
  );

  const totalTargetGoalHours = useMemo(
    () =>
      sortedUpcomingEntries.reduce(
        (sum, e) => sum + (state.paperPrep[e.paperId]?.targetHours || 0),
        0
      ),
    [sortedUpcomingEntries, state.paperPrep]
  );
  const totalGoalProgressPct =
    totalTargetGoalHours > 0
      ? Math.min(100, (totalTargetStudyMinutes / 60 / totalTargetGoalHours) * 100)
      : 0;

  const openEditArticleship = () => {
    setFirmDraft(state.articleship.firmName);
    setStartDraft(state.articleship.startDate);
    setEndDraft(state.articleship.endDate);
    setEditingArticleship(true);
  };

  const fullName = state.articleship.fullName?.trim() || '';
  const todayLabel = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const handleCopyReg = () => {
    const reg = state.articleship.icabRegNo?.trim();
    if (!reg) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(reg).catch(() => {});
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = reg;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // ignore
      }
    }
    triggerHaptic('confirm');
    setRegCopied(true);
    setTimeout(() => setRegCopied(false), 1800);
  };

  const canConfirmInsideEdit =
    artSummary.status === 'endedPending' || artSummary.status === 'completed';
  const datesInverted = Boolean(startDraft && endDraft && endDraft < startDraft);

  const heroValue =
    artSummary.status === 'unset'
      ? '—'
      : artSummary.status === 'upcoming'
      ? artSummary.daysUntilStart
      : artSummary.daysLeft;
  const heroUnit =
    artSummary.status === 'unset'
      ? 'dates not set'
      : artSummary.status === 'completed'
      ? 'Complete'
      : artSummary.status === 'upcoming'
      ? 'days to start'
      : artSummary.status === 'endedPending'
      ? 'end reached'
      : 'days left';

  return (
    <div className="space-y-4 pb-28">
      {/* Material 3 Expressive Welcome Header — Name Shown Once, Compact Credential Strip */}
      <header className="space-y-3.5 pt-2 px-0.5">
        {/* Open canvas greeting row */}
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p
              className="text-[12px] font-medium truncate"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              {fullName ? `Welcome back · ${todayLabel}` : todayLabel}
            </p>
            <h1
              className="text-[26px] font-extrabold tracking-tight leading-[1.14] font-display mt-0.5 break-words"
              style={{color: 'var(--m3-on-surface)', textWrap: 'balance'}}
            >
              {fullName || 'Welcome to CA Tracker'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              setProfileSheetOpen(true);
            }}
            aria-label="Open candidate profile"
            className="shrink-0 rounded-[16px] press-scale transition-transform motion-spring"
          >
            <M3AppIcon size={46} shape="squircle" />
          </button>
        </div>

        {/* Single-surface credential ribbon (no duplicate name, no cramped 2x2 grid) */}
        {(state.articleship.firmName ||
          state.articleship.principalName ||
          state.articleship.icabRegNo) ? (
          <div
            className="rounded-[24px] px-4 py-3 flex items-center justify-between gap-4"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              color: 'var(--m3-on-surface)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap');
                setProfileSheetOpen(true);
              }}
              className="min-w-0 flex-1 text-left space-y-0.5"
            >
              {state.articleship.firmName && (
                <div className="text-[13.5px] font-bold leading-snug break-words">
                  {state.articleship.firmName}
                </div>
              )}
              {state.articleship.principalName && (
                <div
                  className="text-[11.5px] font-medium leading-snug break-words"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Principal · {state.articleship.principalName}
                </div>
              )}
            </button>

            {state.articleship.icabRegNo && (
              <button
                type="button"
                onClick={handleCopyReg}
                aria-label="Copy ICAB registration number"
                className="shrink-0 min-h-[44px] px-3 py-1.5 rounded-[16px] text-right flex flex-col justify-center transition-colors press-scale"
                style={{
                  backgroundColor: regCopied
                    ? 'var(--m3-success-container)'
                    : 'var(--m3-surface-container-high)',
                  color: regCopied
                    ? 'var(--m3-on-success-container)'
                    : 'var(--m3-on-surface)',
                }}
              >
                <span
                  className="text-[10px] font-semibold leading-tight"
                  style={{
                    color: regCopied
                      ? 'var(--m3-on-success-container)'
                      : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {regCopied ? 'Copied' : 'ICAB Reg'}
                </span>
                <span
                  className="text-[15px] font-extrabold font-display leading-tight tabular-nums-expressive mt-0.5"
                  style={{
                    color: regCopied ? 'var(--m3-on-success-container)' : 'var(--m3-primary)',
                  }}
                >
                  {state.articleship.icabRegNo}
                </span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="w-full rounded-[22px] px-4 py-3 text-left text-[12.5px] font-medium press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            Add your firm, principal &amp; ICAB registration in Settings
          </button>
        )}
      </header>

      {/* 1ST HERO: Redesigned Architectural Articleship Milestone Card */}
      <section
        className="rounded-[32px] p-5 space-y-5 relative overflow-hidden"
        style={{
          backgroundColor:
            artSummary.status === 'completed'
              ? 'var(--m3-success-container)'
              : 'var(--m3-primary-container)',
          color:
            artSummary.status === 'completed'
              ? 'var(--m3-on-success-container)'
              : 'var(--m3-on-primary-container)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11.5px] font-semibold opacity-75">
              Articleship · Requirement 1 of 2
            </p>
            <div className="flex items-baseline gap-2.5 mt-1.5">
              <span className="text-[54px] font-extrabold leading-none tracking-tight tabular-nums-expressive font-display">
                {heroValue}
              </span>
              <span className="text-[15px] font-semibold opacity-80">{heroUnit}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={openEditArticleship}
            className="h-9 px-3.5 rounded-full text-[11.5px] font-semibold press-scale shrink-0"
            style={{backgroundColor: 'rgba(255,255,255,0.46)'}}
          >
            Edit dates
          </button>
        </div>

        {/* Expressive horizontal milestone timeline (Start → Y1 → Y2 → End) */}
        <div className="space-y-2.5">
          <div className="relative">
            <div
              className="h-4 w-full rounded-full overflow-hidden"
              style={{backgroundColor: 'rgba(255,255,255,0.42)'}}
            >
              <div
                className="h-full rounded-full transition-[width] duration-700 ease-out"
                style={{
                  width: artSummary.progressPct > 0 ? `${Math.max(4, artSummary.progressPct)}%` : '0%',
                  backgroundColor:
                    artSummary.status === 'completed' ? 'var(--m3-success)' : 'var(--m3-primary)',
                }}
              />
            </div>

            {/* Subtle year divider ticks inside track */}
            {[33.3, 66.6].map((mark) => (
              <span
                key={mark}
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                style={{
                  left: `${mark}%`,
                  backgroundColor:
                    artSummary.progressPct >= mark
                      ? 'rgba(255,255,255,0.85)'
                      : 'rgba(0,0,0,0.2)',
                }}
              />
            ))}
          </div>

          <div className="flex items-center justify-between text-[11.5px] font-semibold tabular-nums-expressive opacity-85">
            <span>{formatShortDate(state.articleship.startDate)}</span>
            <span>{Math.round(artSummary.progressPct)}% elapsed</span>
            <span>{formatDisplayDate(state.articleship.endDate)}</span>
          </div>
        </div>

        {/* Quiet 2-column milestone summary */}
        <div
          className="grid grid-cols-2 gap-2.5 pt-2 border-t"
          style={{borderColor: 'rgba(0,0,0,0.08)'}}
        >
          <div className="text-[11.5px]">
            <span className="opacity-70 block">Elapsed days</span>
            <span className="text-[15px] font-bold tabular-nums-expressive">
              {artSummary.elapsedDays} / {artSummary.totalDays}
            </span>
          </div>
          <div className="text-[11.5px] text-right">
            <span className="opacity-70 block">Status</span>
            <span className="text-[15px] font-bold">
              {artSummary.status === 'unset'
                ? 'Set dates'
                : artSummary.status === 'completed'
                ? 'Completed'
                : artSummary.status === 'upcoming'
                ? 'Upcoming'
                : artSummary.status === 'endedPending'
                ? 'Awaiting confirm'
                : 'In progress'}
            </span>
          </div>
        </div>
      </section>

      {/* 2ND HERO: Expressive Papers Passed Bento Showcase */}
      <section
        className="rounded-[32px] p-5 space-y-4 relative overflow-hidden"
        style={{
          backgroundColor: 'var(--m3-surface-container-low)',
          color: 'var(--m3-on-surface)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11.5px] font-semibold" style={{color: 'var(--m3-on-surface-variant)'}}>
              Papers passed · Requirement 2 of 2
            </p>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-[48px] font-extrabold leading-none tracking-tight tabular-nums-expressive font-display">
                {passedCount}
              </span>
              <span
                className="text-[22px] font-bold tabular-nums-expressive"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                / {totalPapers}
              </span>
              <span
                className="ml-1 text-[11.5px] font-bold px-2.5 py-1 rounded-full tabular-nums-expressive"
                style={{
                  backgroundColor:
                    passedCount === totalPapers
                      ? 'var(--m3-success-container)'
                      : 'var(--m3-primary-container)',
                  color:
                    passedCount === totalPapers
                      ? 'var(--m3-on-success-container)'
                      : 'var(--m3-on-primary-container)',
                }}
              >
                {Math.round(overallPct)}%
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 10);
              onOpenSessionsResults();
            }}
            className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale shrink-0"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            Log pass
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <WavyProgress
          value={overallPct}
          color={passedCount === totalPapers ? 'var(--m3-success)' : 'var(--m3-primary)'}
          trackColor="var(--m3-surface-container-highest)"
        />

        <div className="grid grid-cols-3 gap-2.5 pt-0.5">
          {levelBreakdown.map((item) => {
            const lvlPct = item.total > 0 ? (item.done / item.total) * 100 : 0;
            const complete = item.done === item.total && item.total > 0;
            return (
              <button
                key={item.level}
                type="button"
                onClick={() => {
                  triggerHaptic('tap', 10);
                  onOpenPapersLevel(item.level);
                }}
                className="rounded-[24px] p-3 flex flex-col items-center text-center gap-2 press-scale transition-all"
                style={{
                  backgroundColor: complete
                    ? 'var(--m3-success-container)'
                    : 'var(--m3-surface-container-high)',
                  color: complete ? 'var(--m3-on-success-container)' : 'var(--m3-on-surface)',
                }}
              >
                <M3RadialProgress
                  value={lvlPct}
                  size={44}
                  strokeWidth={5}
                  color={complete ? 'var(--m3-success)' : 'var(--m3-primary)'}
                  trackColor={
                    complete
                      ? 'rgba(255,255,255,0.45)'
                      : 'var(--m3-surface-container-highest)'
                  }
                >
                  <span className="text-[11px] font-extrabold tabular-nums-expressive">
                    {item.done}/{item.total}
                  </span>
                </M3RadialProgress>
                <div className="text-[11px] font-bold leading-tight truncate w-full">
                  {item.level}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Next Exam Session Hero — matches Sessions active card (dynamic primary-container) */}
      {upcomingSession && countdown && (
        <section
          className="rounded-[32px] p-5 space-y-4 relative overflow-hidden shadow-sm"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div
                className="text-[11px] font-bold tracking-tight opacity-85 mb-0.5"
                style={{color: 'var(--m3-on-primary-container)'}}
              >
                {upcomingEnded ? 'Session started' : 'Next exam session'}
              </div>
              <h2 className="text-[24px] font-extrabold tracking-tight font-display leading-tight truncate">
                {upcomingSession.name}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap', 8);
                  setPickingDate('session');
                }}
                className="h-8 px-3 rounded-full text-[11px] font-bold flex items-center gap-1.5 press-scale shrink-0 tabular-nums-expressive"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--m3-surface-container-lowest) 62%, var(--m3-primary-container))',
                  color: 'var(--m3-on-surface)',
                }}
                aria-label="Edit session start date"
              >
                <Calendar className="w-3.5 h-3.5" />
                {formatShortDate(upcomingSession.startDate)}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap', 8);
                  setUpcomingNameDraft(upcomingSession.name);
                  setUpcomingStartDraft(upcomingSession.startDate);
                  setEditingUpcomingOpen(true);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center press-scale shrink-0"
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--m3-surface-container-lowest) 62%, var(--m3-primary-container))',
                  color: 'var(--m3-on-surface)',
                }}
                aria-label="Edit upcoming session"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!upcomingEnded ? (
            countdown.isToday ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-[36px] font-extrabold leading-none tracking-tight font-display">
                    Exam day
                  </span>
                </div>
                <span
                  className="rounded-full px-3.5 py-1.5 text-[12px] font-bold"
                  style={{
                    backgroundColor: 'var(--m3-primary)',
                    color: 'var(--m3-on-primary)',
                  }}
                >
                  Today
                </span>
              </div>
            ) : (
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-baseline gap-2.5 tabular-nums-expressive">
                  <span className="text-[52px] font-extrabold leading-none tracking-tight font-display">
                    {countdown.days}
                  </span>
                  <span className="text-[14px] font-bold opacity-85">
                    {countdown.days === 1 ? 'day left' : 'days left'}
                  </span>
                </div>
                <div
                  className="rounded-[20px] px-3.5 py-2 flex items-baseline gap-1.5 tabular-nums-expressive"
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--m3-primary) 14%, transparent)',
                  }}
                >
                  <span className="text-[16px] font-extrabold font-display leading-none">
                    {countdown.hours}h
                  </span>
                  <span className="text-[16px] font-extrabold font-display leading-none">
                    {countdown.minutes}m
                  </span>
                </div>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('confirm', 12);
                onOpenSessionsResults();
              }}
              className="w-full h-12 rounded-full text-[13.5px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <CheckCircle2 className="w-4 h-4" />
              Tap to log result
            </button>
          )}

          <div className="space-y-2.5 pt-1 border-t border-current/12">
            <div className="flex items-center justify-between text-[12px] px-0.5 pt-2">
              <span className="font-bold opacity-85">
                Target papers ({sortedUpcomingEntries.length})
              </span>
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="font-extrabold underline-offset-2 hover:underline"
                style={{color: 'var(--m3-on-primary-container)'}}
              >
                Manage
              </button>
            </div>
            {sortedUpcomingEntries.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="w-full rounded-[20px] p-3.5 text-left text-[12.5px] font-semibold press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-low)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                No target papers picked yet. Tap Manage to add papers.
              </button>
            ) : (
              <div className="space-y-[3px]">
                {sortedUpcomingEntries.map((entry, idx) => {
                  const p = PAPER_BY_ID[entry.paperId];
                  if (!p) return null;
                  const totalCount = sortedUpcomingEntries.length;
                  const rowRadius =
                    totalCount === 1
                      ? 'rounded-[22px]'
                      : idx === 0
                      ? 'rounded-t-[22px] rounded-b-[10px]'
                      : idx === totalCount - 1
                      ? 'rounded-t-[10px] rounded-b-[22px]'
                      : 'rounded-[10px]';
                  const prep = state.paperPrep[p.id];
                  const eligiblePastSessions = getPastPaperEligibleSessions(
                    state.pastPaperSessions,
                    state.sessions,
                    now,
                    prep.pastPapers
                  );
                  const breakdown = computePaperProgress(
                    p,
                    prep,
                    eligiblePastSessions,
                    state.studyLogs,
                    0
                  );
                  const studyMins = state.studyLogs
                    .filter((l) => l.paperId === p.id && l.kind !== 'additional')
                    .reduce((sum, l) => sum + l.durationMinutes, 0);
                  const hasFlag = Boolean(entry.provisional || entry.eligibilityOverrideReason);
                  const ringColor = hasFlag
                    ? 'var(--m3-error)'
                    : breakdown.totalPct >= 100
                    ? 'var(--m3-success)'
                    : 'var(--m3-primary)';
                  const attempts = statuses[p.id]?.attempts || 0;

                  return (
                    <button
                      key={entry.paperId}
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 10);
                        onOpenPaperChecklist(entry.paperId);
                      }}
                      className={`w-full text-left ${rowRadius} p-3 flex items-center gap-3 press-scale transition-all`}
                      style={{
                        backgroundColor: 'var(--m3-surface-container-low)',
                        color: 'var(--m3-on-surface)',
                      }}
                    >
                      <M3RadialProgress
                        value={p.studyComingSoon ? 0 : breakdown.totalPct}
                        size={42}
                        strokeWidth={4.5}
                        color={ringColor}
                        trackColor="var(--m3-surface-container-highest)"
                      >
                        <span className="text-[9.5px] font-extrabold tabular-nums-expressive">
                          {p.studyComingSoon ? '—' : `${Math.round(breakdown.totalPct)}%`}
                        </span>
                      </M3RadialProgress>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-[13.5px] font-bold leading-snug break-words">
                          {p.name}
                        </div>
                        <div
                          className="text-[11px] font-medium flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums-expressive"
                          style={{color: 'var(--m3-on-surface-variant)'}}
                        >
                          <span>{p.level}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {entry.examDate ? formatShortDate(entry.examDate) : 'Date TBA'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {studyMins > 0
                              ? `${formatDurationCompact(studyMins)} studied`
                              : '0m studied'}
                          </span>
                          {attempts > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{attempts} att.</span>
                            </>
                          )}
                        </div>
                      </div>

                      <ChevronRight
                        className="w-4 h-4 opacity-55 shrink-0"
                        style={{color: 'var(--m3-on-surface-variant)'}}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Attention-Seeking Prompt When Next Exam Session Is Not Set */}
      {!upcomingSession && (
        <section
          className="rounded-[32px] p-5 space-y-4 relative overflow-hidden animate-m3-attention"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)',
            boxShadow: 'inset 0 0 0 2px color-mix(in srgb, var(--m3-primary) 42%, transparent)',
          }}
        >
          <div className="flex items-start gap-3.5">
            <div
              className="w-12 h-12 rounded-[18px] flex items-center justify-center shrink-0 animate-m3-breathe"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[11px] font-bold opacity-80">Action needed</div>
              <h2 className="text-[19px] font-extrabold font-display leading-tight">
                Select your next exam session
              </h2>
              <p className="text-[12.5px] font-medium leading-snug opacity-85">
                Set your upcoming ICAB sitting to activate your live countdown, widget tracker, and target paper checklist.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('confirm', 12);
                const firstSuggestion = suggestedUpcoming[0];
                const fallbackYear = now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);
                setNewUpcomingName(firstSuggestion?.name || '');
                setNewUpcomingDate(firstSuggestion?.startDate || `${fallbackYear}-05-01`);
                setQuickDateError(null);
                setCreatingUpcomingOpen(true);
              }}
              className="flex-1 h-12 rounded-full text-[13.5px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Set next exam session
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                onNavigate('sessions');
              }}
              className="h-12 px-4 rounded-full text-[12.5px] font-bold press-scale shrink-0"
              style={{
                backgroundColor: 'var(--m3-surface-container-low)',
                color: 'var(--m3-on-surface)',
              }}
            >
              Sessions
            </button>
          </div>
        </section>
      )}

      {/* Expressive Study Hours Hub */}
      {(() => {
        const todayStr = todayISO();
        const todayMins = state.studyLogs
          .filter((l) => l.date === todayStr)
          .reduce((sum, l) => sum + l.durationMinutes, 0);
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        const weekCutoff = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;
        const weekMins = state.studyLogs
          .filter((l) => l.date >= weekCutoff)
          .reduce((sum, l) => sum + l.durationMinutes, 0);

        const paperTones = [
          {bg: 'var(--m3-primary)', soft: 'var(--m3-primary-container)', fg: 'var(--m3-on-primary-container)'},
          {bg: 'var(--m3-secondary)', soft: 'var(--m3-secondary-container)', fg: 'var(--m3-on-secondary-container)'},
          {bg: 'var(--m3-tertiary)', soft: 'var(--m3-tertiary-container)', fg: 'var(--m3-on-tertiary-container)'},
        ];

        const paperRows = sortedUpcomingEntries
          .map((entry, idx) => {
            const p = PAPER_BY_ID[entry.paperId];
            if (!p) return null;
            const mins = state.studyLogs
              .filter((l) => l.paperId === p.id && l.kind !== 'additional')
              .reduce((sum, l) => sum + l.durationMinutes, 0);
            const goalHours = state.paperPrep[p.id]?.targetHours || 0;
            const tone = paperTones[idx % paperTones.length];
            const sharePct =
              totalTargetStudyMinutes > 0 ? (mins / totalTargetStudyMinutes) * 100 : 0;
            const goalPct =
              goalHours > 0 ? Math.min(100, (mins / 60 / goalHours) * 100) : sharePct;
            const hitGoal = goalHours > 0 && mins / 60 >= goalHours;
            return {p, mins, goalHours, tone, sharePct, goalPct, hitGoal};
          })
          .filter(Boolean) as Array<{
          p: NonNullable<(typeof PAPER_BY_ID)[string]>;
          mins: number;
          goalHours: number;
          tone: {bg: string; soft: string; fg: string};
          sharePct: number;
          goalPct: number;
          hitGoal: boolean;
        }>;

        const remainingGoalHours = Math.max(
          0,
          Math.round((totalTargetGoalHours - totalTargetStudyMinutes / 60) * 10) / 10
        );

        return (
          <section
            className="rounded-[32px] p-5 space-y-4"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              color: 'var(--m3-on-surface)',
            }}
          >
            {/* Header + quick Focus CTA */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className="text-[11.5px] font-semibold"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Study hours · {upcomingSession?.name || 'Upcoming sitting'}
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span
                    className="text-[40px] font-extrabold leading-none tracking-tight tabular-nums-expressive font-display"
                    style={{color: 'var(--m3-primary)'}}
                  >
                    {formatDurationCompact(totalTargetStudyMinutes)}
                  </span>
                  <span
                    className="text-[12.5px] font-semibold tabular-nums-expressive"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {totalTargetGoalHours > 0 ? `/ ${totalTargetGoalHours}h goal` : 'logged'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('confirm', 10);
                  onNavigate('study');
                }}
                className="h-10 px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 press-scale shadow-xs"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                <Clock className="w-3.5 h-3.5" />
                Focus
              </button>
            </div>

            {/* 3-Metric Tonal Strip */}
            <div className="grid grid-cols-3 gap-2">
              <div
                className="rounded-[18px] px-3 py-2.5 text-center"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="text-[15px] font-extrabold font-display tabular-nums-expressive leading-tight">
                  {formatDurationCompact(todayMins)}
                </div>
                <div
                  className="text-[10.5px] font-medium mt-0.5"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Today
                </div>
              </div>
              <div
                className="rounded-[18px] px-3 py-2.5 text-center"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="text-[15px] font-extrabold font-display tabular-nums-expressive leading-tight">
                  {formatDurationCompact(weekMins)}
                </div>
                <div
                  className="text-[10.5px] font-medium mt-0.5"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  Last 7d
                </div>
              </div>
              <div
                className="rounded-[18px] px-3 py-2.5 text-center"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="text-[15px] font-extrabold font-display tabular-nums-expressive leading-tight">
                  {totalTargetGoalHours > 0
                    ? `${Math.round(totalGoalProgressPct)}%`
                    : `${paperRows.length}`}
                </div>
                <div
                  className="text-[10.5px] font-medium mt-0.5"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {totalTargetGoalHours > 0 ? `${remainingGoalHours}h left` : 'Targets'}
                </div>
              </div>
            </div>

            {/* Proportional Stacked Share Bar */}
            {paperRows.length > 0 && (
              <div className="space-y-1.5">
                <div
                  className="h-3 w-full rounded-full overflow-hidden flex gap-[2px] p-[2px]"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  {totalTargetStudyMinutes > 0 ? (
                    paperRows
                      .filter((r) => r.mins > 0)
                      .map((r) => (
                        <div
                          key={r.p.id}
                          className="h-full rounded-full transition-[width] duration-500"
                          style={{
                            width: `${Math.max(4, r.sharePct)}%`,
                            backgroundColor: r.hitGoal ? 'var(--m3-success)' : r.tone.bg,
                          }}
                          title={`${r.p.shortName}: ${formatDurationCompact(r.mins)}`}
                        />
                      ))
                  ) : (
                    <div
                      className="h-full w-full rounded-full opacity-35"
                      style={{
                        background:
                          'repeating-linear-gradient(90deg, var(--m3-outline-variant) 0px, var(--m3-outline-variant) 8px, transparent 8px, transparent 14px)',
                      }}
                    />
                  )}
                </div>
                <div
                  className="flex items-center justify-between text-[10.5px] font-medium px-0.5"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  <span>
                    {totalTargetStudyMinutes > 0
                      ? 'Study time share across target papers'
                      : 'Log your first focus session to light up your split'}
                  </span>
                </div>
              </div>
            )}

            {/* Target Paper Breakdown Rows */}
            {paperRows.length > 0 ? (
              <div className="space-y-1.5">
                {paperRows.map(({p, mins, goalHours, tone, goalPct, hitGoal}) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', 8);
                      onOpenPaperChecklist(p.id);
                    }}
                    className="w-full text-left rounded-[22px] p-3 flex items-center gap-3 press-scale transition-colors"
                    style={{backgroundColor: 'var(--m3-surface-container-high)'}}
                  >
                    <div
                      className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 text-[10.5px] font-extrabold font-display tracking-tight"
                      style={{
                        backgroundColor: hitGoal ? 'var(--m3-success-container)' : tone.soft,
                        color: hitGoal ? 'var(--m3-on-success-container)' : tone.fg,
                      }}
                    >
                      {p.code || p.shortName.slice(0, 3).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="font-bold truncate">{p.shortName}</span>
                        <span
                          className="font-bold tabular-nums-expressive shrink-0"
                          style={{
                            color: hitGoal
                              ? 'var(--m3-success)'
                              : mins > 0
                              ? 'var(--m3-on-surface)'
                              : 'var(--m3-on-surface-variant)',
                          }}
                        >
                          {formatDurationCompact(mins)}
                          {goalHours > 0 ? ` / ${goalHours}h` : ''}
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full overflow-hidden"
                        style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-out"
                          style={{
                            width: goalPct > 0 ? `${Math.max(4, goalPct)}%` : '0%',
                            backgroundColor: hitGoal ? 'var(--m3-success)' : tone.bg,
                          }}
                        />
                      </div>
                    </div>

                    <ChevronRight
                      className="w-4 h-4 opacity-45 shrink-0"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <div
                className="rounded-[20px] p-3.5 text-[12px] leading-snug"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface-variant)',
                }}
              >
                Add target papers to your upcoming session to track combined study hours here.
              </div>
            )}
          </section>
        );
      })()}

      {/* 7-day study rhythm & streak card */}
      <StudyRhythmCard logs={state.studyLogs} compact />

      {/* Edit Articleship Dates Sheet */}
      <PhoneBottomSheet
        open={editingArticleship}
        onClose={() => setEditingArticleship(false)}
        title="Articleship dates"
        subtitle="Personal info can be edited anytime in Settings"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingArticleship(false)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={datesInverted}
              onClick={() => {
                if (datesInverted) return;
                onUpdateArticleship(
                  startDraft,
                  endDraft,
                  firmDraft.trim() || state.articleship.firmName
                );
                setEditingArticleship(false);
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale disabled:opacity-45"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Save dates
            </button>
          </>
        }
      >
        <div className="space-y-4 py-1">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPickingDate('artStart')}
              className="text-left p-3.5 rounded-[20px] transition-colors press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <span
                className="text-[11px] font-medium block"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                Start date
              </span>
              <span className="text-[14px] font-bold mt-0.5 block tabular-nums-expressive">
                {formatDisplayDate(startDraft)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPickingDate('artEnd')}
              className="text-left p-3.5 rounded-[20px] transition-colors press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <span
                className="text-[11px] font-medium block"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                End date
              </span>
              <span className="text-[14px] font-bold mt-0.5 block tabular-nums-expressive">
                {formatDisplayDate(endDraft)}
              </span>
            </button>
          </div>

          {datesInverted && (
            <div
              className="rounded-[20px] p-3.5 text-[12px] font-semibold"
              style={{
                backgroundColor: 'var(--m3-error-container)',
                color: 'var(--m3-on-error-container)',
              }}
            >
              End date must be on or after the start date.
            </div>
          )}

          <div
            className="rounded-[20px] p-3.5 flex items-start gap-2.5 text-[12px]"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" style={{color: 'var(--m3-primary)'}} />
            <span>
              Days left never go below zero before your start date or after your end date.
              {canConfirmInsideEdit ? ' Your end date has elapsed.' : ''}
            </span>
          </div>

          {canConfirmInsideEdit && (
            <button
              type="button"
              onClick={() => onToggleArticleshipConfirm(!state.articleship.confirmedComplete)}
              className="w-full h-11 rounded-full text-[13px] font-semibold press-scale"
              style={{
                backgroundColor: state.articleship.confirmedComplete
                  ? 'var(--m3-success-container)'
                  : 'var(--m3-primary-container)',
                color: state.articleship.confirmedComplete
                  ? 'var(--m3-on-success-container)'
                  : 'var(--m3-on-primary-container)',
              }}
            >
              {state.articleship.confirmedComplete
                ? 'Articleship marked complete (tap to undo)'
                : 'Mark articleship complete'}
            </button>
          )}
        </div>
      </PhoneBottomSheet>

      <M3DatePickerSheet
        open={pickingDate === 'artStart'}
        onClose={() => setPickingDate(null)}
        title="Articleship start date"
        value={startDraft}
        onConfirm={(iso) => setStartDraft(iso)}
      />
      <M3DatePickerSheet
        open={pickingDate === 'artEnd'}
        onClose={() => setPickingDate(null)}
        title="Articleship end date"
        value={endDraft}
        onConfirm={(iso) => setEndDraft(iso)}
      />
      <M3DatePickerSheet
        open={pickingDate === 'session'}
        onClose={() => setPickingDate(null)}
        title={`${upcomingSession?.name || 'Exam'} start date`}
        value={editingUpcomingOpen ? upcomingStartDraft : upcomingSession?.startDate || todayISO()}
        onConfirm={(iso) => {
          if (editingUpcomingOpen) {
            setUpcomingStartDraft(iso);
            return;
          }
          if (!upcomingSession) return;
          if (!canBeActiveUpcomingSession({name: upcomingSession.name, startDate: iso}, now)) {
            triggerHaptic('reject', [16, 24, 16]);
            setUpcomingNameDraft(upcomingSession.name);
            setUpcomingStartDraft(iso);
            setEditingUpcomingOpen(true);
            return;
          }
          onUpdateSessionDate(upcomingSession.id, iso);
        }}
      />
      <M3DatePickerSheet
        open={pickingDate === 'newSession'}
        onClose={() => setPickingDate(null)}
        title="Next exam session start date"
        value={newUpcomingDate || todayISO()}
        onConfirm={(iso) => setNewUpcomingDate(iso)}
      />

      {/* Quick Create Upcoming Session Sheet from Journey Attention Prompt */}
      {(() => {
        const newDateInvalid =
          Boolean(newUpcomingDate) &&
          !canBeActiveUpcomingSession(
            {name: newUpcomingName || 'Upcoming', startDate: newUpcomingDate},
            now
          );
        const editDateInvalid =
          Boolean(upcomingStartDraft) &&
          !canBeActiveUpcomingSession(
            {name: upcomingNameDraft || upcomingSession?.name || 'Upcoming', startDate: upcomingStartDraft},
            now
          );
        return (
          <>
            <PhoneBottomSheet
              open={creatingUpcomingOpen}
              onClose={() => setCreatingUpcomingOpen(false)}
              title="Set next exam session"
              subtitle="Syncs across Journey, Sessions, and Home Widgets"
              footer={
                <>
                  <button
                    type="button"
                    onClick={() => setCreatingUpcomingOpen(false)}
                    className="px-4 py-2 text-sm font-medium rounded-full"
                    style={{color: 'var(--m3-primary)'}}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!newUpcomingName.trim() || !newUpcomingDate || newDateInvalid}
                    onClick={() => {
                      if (!newUpcomingName.trim() || !newUpcomingDate || newDateInvalid) {
                        setQuickDateError('Pick today or a future date for your active upcoming sitting.');
                        return;
                      }
                      triggerHaptic('confirm', 12);
                      onCreateUpcomingSession(newUpcomingName.trim(), newUpcomingDate);
                      setQuickDateError(null);
                      setCreatingUpcomingOpen(false);
                    }}
                    className="px-5 py-2 text-sm font-bold rounded-full press-scale disabled:opacity-45"
                    style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                  >
                    Save session
                  </button>
                </>
              }
            >
              <div className="space-y-3 py-1">
                {existingFutureSessions.length > 0 && (
                  <div className="space-y-1.5">
                    <div
                      className="text-[11px] font-semibold px-1"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Your future sessions
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {existingFutureSessions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            if (onSetActiveUpcoming(s.id)) {
                              setCreatingUpcomingOpen(false);
                            }
                          }}
                          className="h-9 px-3.5 rounded-full text-[12px] font-bold press-scale"
                          style={{
                            backgroundColor: 'var(--m3-secondary-container)',
                            color: 'var(--m3-on-secondary-container)',
                          }}
                        >
                          Use {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {suggestedUpcoming.length > 0 && (
                  <div className="space-y-1.5">
                    <div
                      className="text-[11px] font-semibold px-1"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Quick pick (current schedule · or enter custom below)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedUpcoming.map((preset) => {
                        const selected =
                          newUpcomingName.trim().toLowerCase() === preset.name.toLowerCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tap', 8);
                              setNewUpcomingName(preset.name);
                              setNewUpcomingDate(preset.startDate);
                              setQuickDateError(null);
                            }}
                            className="h-9 px-3.5 rounded-full text-[12px] font-bold press-scale"
                            style={{
                              backgroundColor: selected
                                ? 'var(--m3-primary)'
                                : 'var(--m3-surface-container-highest)',
                              color: selected
                                ? 'var(--m3-on-primary)'
                                : 'var(--m3-on-surface)',
                            }}
                          >
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    className="text-[11px] font-semibold px-1 block"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    Session name (custom allowed anytime)
                  </label>
                  <input
                    type="text"
                    value={newUpcomingName}
                    onChange={(e) => setNewUpcomingName(e.target.value)}
                    placeholder="e.g., May 2027 or Nov 2028"
                    className="w-full h-11 px-4 rounded-[18px] text-[13.5px] font-semibold outline-none"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 8);
                    setPickingDate('newSession');
                  }}
                  className="w-full text-left p-3.5 rounded-[20px] flex items-center justify-between press-scale"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  <div>
                    <span className="text-[10.5px] block" style={{color: 'var(--m3-on-surface-variant)'}}>
                      Session start date
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums-expressive">
                      {newUpcomingDate ? formatDisplayDate(newUpcomingDate) : 'Pick start date'}
                    </span>
                  </div>
                  <Calendar className="w-4 h-4 opacity-70" />
                </button>
                {(newDateInvalid || quickDateError) && (
                  <div
                    className="rounded-[18px] p-3 text-[12px] font-semibold"
                    style={{
                      backgroundColor: 'var(--m3-error-container)',
                      color: 'var(--m3-on-error-container)',
                    }}
                  >
                    {quickDateError || 'Past dates cannot be set as your active upcoming session.'}
                  </div>
                )}
              </div>
            </PhoneBottomSheet>

            {/* Always-Editable Active Upcoming Session Sheet (Start Date Only) */}
            <PhoneBottomSheet
              open={editingUpcomingOpen && Boolean(upcomingSession)}
              onClose={() => setEditingUpcomingOpen(false)}
              title="Edit upcoming session"
              subtitle="Linked directly with your Sessions tab"
              footer={
                <>
                  <button
                    type="button"
                    onClick={() => setEditingUpcomingOpen(false)}
                    className="px-4 py-2 text-sm font-medium rounded-full"
                    style={{color: 'var(--m3-primary)'}}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!upcomingNameDraft.trim() || editDateInvalid}
                    onClick={() => {
                      if (!upcomingSession || !upcomingNameDraft.trim() || editDateInvalid) return;
                      triggerHaptic('confirm', 12);
                      onUpdateSession(upcomingSession.id, {
                        name: upcomingNameDraft.trim(),
                        startDate: upcomingStartDraft,
                        endDate: '',
                        isUpcoming: true,
                      });
                      setEditingUpcomingOpen(false);
                    }}
                    className="px-5 py-2 text-sm font-semibold rounded-full press-scale disabled:opacity-45"
                    style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                  >
                    Save
                  </button>
                </>
              }
            >
              <div className="space-y-3 py-1">
                <div className="space-y-1">
                  <label
                    className="text-[11px] font-semibold px-1 block"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    Session name
                  </label>
                  <input
                    type="text"
                    value={upcomingNameDraft}
                    onChange={(e) => setUpcomingNameDraft(e.target.value)}
                    placeholder="e.g., May 2027"
                    className="w-full h-11 px-4 rounded-[18px] text-[13.5px] font-semibold outline-none"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 8);
                    setPickingDate('session');
                  }}
                  className="w-full text-left p-3.5 rounded-[20px] flex items-center justify-between press-scale"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                >
                  <div>
                    <span className="text-[10.5px] block" style={{color: 'var(--m3-on-surface-variant)'}}>
                      Session start date
                    </span>
                    <span className="text-[13.5px] font-bold tabular-nums-expressive">
                      {formatDisplayDate(upcomingStartDraft)}
                    </span>
                  </div>
                  <Calendar className="w-4 h-4 opacity-70" />
                </button>
                {editDateInvalid && (
                  <div
                    className="rounded-[18px] p-3 text-[12px] font-semibold"
                    style={{
                      backgroundColor: 'var(--m3-error-container)',
                      color: 'var(--m3-on-error-container)',
                    }}
                  >
                    This date has already passed. Choose today or a future date to keep it active.
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingUpcomingOpen(false);
                    onNavigate('sessions');
                  }}
                  className="w-full h-10 rounded-full text-[12px] font-bold press-scale"
                  style={{
                    backgroundColor: 'var(--m3-primary-container)',
                    color: 'var(--m3-on-primary-container)',
                  }}
                >
                  Manage target papers
                </button>
              </div>
            </PhoneBottomSheet>
          </>
        );
      })()}

      {/* Quick Candidate Profile Sheet */}
      <PhoneBottomSheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        title="Candidate profile"
        subtitle="ICAB articleship identity"
        footer={
          <>
            <button
              type="button"
              onClick={() => setProfileSheetOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                setProfileSheetOpen(false);
                onNavigate('settings');
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full flex items-center gap-1.5 press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              <Settings2 className="w-4 h-4" />
              Edit in Settings
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">
          <div
            className="rounded-[20px] p-4 flex items-center gap-3.5"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <M3AppIcon size={48} shape="squircle" />
            <div className="min-w-0">
              <div className="text-[16px] font-bold font-display truncate">
                {state.articleship.fullName || 'Unnamed candidate'}
              </div>
              <div
                className="text-[12.5px] font-medium tabular-nums-expressive mt-0.5"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {state.articleship.icabRegNo
                  ? `ICAB Reg ${state.articleship.icabRegNo}`
                  : 'Registration number not set'}
              </div>
            </div>
          </div>

          <div
            className="rounded-[20px] p-4 space-y-3 text-[13px]"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <div className="flex items-center justify-between gap-3">
              <span style={{color: 'var(--m3-on-surface-variant)'}}>Firm</span>
              <span className="font-semibold text-right truncate">
                {state.articleship.firmName || 'Not set'}
              </span>
            </div>
            <div
              className="flex items-center justify-between gap-3 pt-2.5 border-t"
              style={{borderColor: 'var(--m3-outline-variant)'}}
            >
              <span style={{color: 'var(--m3-on-surface-variant)'}}>Principal</span>
              <span className="font-semibold text-right truncate">
                {state.articleship.principalName || 'Not set'}
              </span>
            </div>
            <div
              className="flex items-center justify-between gap-3 pt-2.5 border-t"
              style={{borderColor: 'var(--m3-outline-variant)'}}
            >
              <span style={{color: 'var(--m3-on-surface-variant)'}}>Articleship</span>
              <span className="font-semibold text-right tabular-nums-expressive">
                {formatShortDate(state.articleship.startDate)} –{' '}
                {formatDisplayDate(state.articleship.endDate)}
              </span>
            </div>
          </div>

          {state.articleship.icabRegNo && (
            <button
              type="button"
              onClick={handleCopyReg}
              className="w-full h-11 rounded-full text-[13px] font-semibold flex items-center justify-center gap-2 press-scale"
              style={{
                backgroundColor: regCopied
                  ? 'var(--m3-success-container)'
                  : 'var(--m3-secondary-container)',
                color: regCopied
                  ? 'var(--m3-on-success-container)'
                  : 'var(--m3-on-secondary-container)',
              }}
            >
              {regCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {regCopied ? 'Registration number copied' : 'Copy ICAB registration number'}
            </button>
          )}
        </div>
      </PhoneBottomSheet>
    </div>
  );
}
