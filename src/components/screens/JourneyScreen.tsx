import {useEffect, useState} from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  Play,
  ShieldCheck,
} from 'lucide-react';
import {ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {AppTab, PaperLevel, TrackerState} from '../../types/icab';
import {
  computeArticleshipSummary,
  computePaperStatuses,
  formatDisplayDate,
  formatDurationCompact,
  formatShortDate,
  getUpcomingSessionCountdown,
} from '../../utils/calculations';
import {AnimatedScallopShape, ExpressiveProgress, PhoneBottomSheet, WavyProgress} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';

interface JourneyScreenProps {
  state: TrackerState;
  onNavigate: (tab: AppTab) => void;
  onUpdateArticleship: (start: string, end: string, firmName?: string) => void;
  onToggleArticleshipConfirm: (confirmed: boolean) => void;
  onUpdateSessionDate: (sessionId: string, startDate: string) => void;
  onStartQuickFocus: () => void;
}

export function JourneyScreen({
  state,
  onNavigate,
  onUpdateArticleship,
  onToggleArticleshipConfirm,
  onUpdateSessionDate,
  onStartQuickFocus,
}: JourneyScreenProps) {
  const [now, setNow] = useState(() => new Date());
  const [editingArticleship, setEditingArticleship] = useState(false);
  const [firmDraft, setFirmDraft] = useState(state.articleship.firmName);
  const [startDraft, setStartDraft] = useState(state.articleship.startDate);
  const [endDraft, setEndDraft] = useState(state.articleship.endDate);
  const [pickingDate, setPickingDate] = useState<null | 'artStart' | 'artEnd' | 'session'>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const statuses = computePaperStatuses(state.sessions);
  const passedCount = ICAB_PAPERS.filter((p) => statuses[p.id]?.isPassed).length;
  const totalPapers = ICAB_PAPERS.length; // 17
  const overallPct = (passedCount / totalPapers) * 100;

  const levelBreakdown = (['Certificate', 'Professional', 'Advanced'] as PaperLevel[]).map((lvl) => {
    const list = ICAB_PAPERS.filter((p) => p.level === lvl);
    const done = list.filter((p) => statuses[p.id]?.isPassed).length;
    return {level: lvl, done, total: list.length};
  });

  const artSummary = computeArticleshipSummary(state.articleship, now);
  const upcomingSession = state.sessions.find((s) => s.isUpcoming);
  const countdown = upcomingSession
    ? getUpcomingSessionCountdown(upcomingSession.startDate, now)
    : null;

  const totalTargetStudyMinutes = state.studyLogs
    .filter((l) => upcomingSession?.entries.some((e) => e.paperId === l.paperId))
    .reduce((sum, l) => sum + l.durationMinutes, 0);

  const openEditArticleship = () => {
    setFirmDraft(state.articleship.firmName);
    setStartDraft(state.articleship.startDate);
    setEndDraft(state.articleship.endDate);
    setEditingArticleship(true);
  };

  const firstName = state.articleship.fullName?.trim().split(/\s+/)[0] || '';
  const canConfirmInsideEdit = artSummary.status === 'endedPending' || artSummary.status === 'completed';

  return (
    <div className="space-y-4 pb-28 pt-1.5">
      {/* Personal Welcome Header with Name, ICAB Reg No., Firm & Principal */}
      <header className="px-1 pb-0.5 space-y-2">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight leading-tight">
            {firstName ? `Welcome, ${firstName}` : 'Welcome'}
          </h1>
          <p className="text-[12px] mt-0.5 font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
            {state.articleship.fullName || 'Set your name in Settings'}
            {state.articleship.icabRegNo ? ` · Reg ${state.articleship.icabRegNo}` : ''}
          </p>
        </div>

        {(state.articleship.firmName || state.articleship.principalName) && (
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] pt-1.5 border-t"
            style={{
              color: 'var(--m3-on-surface-variant)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          >
            {state.articleship.firmName && (
              <span>
                Firm: <strong style={{color: 'var(--m3-on-surface)'}}>{state.articleship.firmName}</strong>
              </span>
            )}
            {state.articleship.principalName && (
              <span>
                Principal:{' '}
                <strong style={{color: 'var(--m3-on-surface)'}}>
                  {state.articleship.principalName}
                </strong>
              </span>
            )}
          </div>
        )}
      </header>

      {/* Requirement 1: Overall ICAB Papers Progress (17 total) with animated wavy bar */}
      <section
        className="rounded-[28px] p-5 space-y-4"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
              Papers passed · Requirement 1 of 2
            </p>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-[40px] font-bold leading-none tabular-nums-expressive">
                {passedCount}
              </span>
              <span
                className="text-[20px] font-semibold tabular-nums-expressive"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                / {totalPapers}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sessions')}
            className="h-10 px-4 rounded-full text-[12px] font-semibold flex items-center gap-1.5 press-scale transition-transform shrink-0"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            Log pass
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <WavyProgress value={overallPct} />

        <div className="grid grid-cols-3 gap-2.5 pt-0.5">
          {levelBreakdown.map((item) => (
            <button
              key={item.level}
              type="button"
              onClick={() => onNavigate('papers')}
              className="text-left rounded-[18px] p-2.5 transition-colors hover:opacity-90"
              style={{backgroundColor: 'var(--m3-surface-container-high)'}}
            >
              <div className="text-[11px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                {item.level}
              </div>
              <div className="text-[16px] font-bold mt-0.5 tabular-nums-expressive">
                {item.done}/{item.total}
              </div>
              <ExpressiveProgress
                value={item.done}
                max={item.total}
                height={5}
                tone={item.done === item.total ? 'success' : 'primary'}
                className="mt-1.5"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Requirement 2: Redesigned Symmetric 12-Lobe Sundial Hero Card (no Confirm Done button) */}
      <section
        className="rounded-[30px] p-5"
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
        <div className="flex items-center gap-4">
          <AnimatedScallopShape
            size={128}
            progressPct={artSummary.progressPct}
            fill="rgba(255,255,255,0.42)"
            accent={
              artSummary.status === 'completed' ? 'var(--m3-success)' : 'var(--m3-primary)'
            }
            active={artSummary.status === 'active'}
          >
            <span className="text-[32px] font-bold leading-none tracking-tight tabular-nums-expressive">
              {artSummary.status === 'upcoming'
                ? artSummary.daysUntilStart
                : artSummary.daysLeft}
            </span>
            <span className="text-[10px] font-semibold mt-1 leading-tight opacity-80">
              {artSummary.status === 'completed'
                ? 'complete'
                : artSummary.status === 'upcoming'
                ? 'to start'
                : artSummary.status === 'endedPending'
                ? 'ended'
                : 'days left'}
            </span>
          </AnimatedScallopShape>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <p className="text-[11px] font-semibold opacity-70">
                Articleship · Req 2 of 2
              </p>
              <div className="text-[18px] font-bold leading-tight mt-0.5 tabular-nums-expressive">
                {artSummary.status === 'completed'
                  ? 'Completed'
                  : artSummary.status === 'upcoming'
                  ? 'Starts soon'
                  : artSummary.status === 'endedPending'
                  ? 'End reached'
                  : `${Math.round(artSummary.progressPct)}% elapsed`}
              </div>
              <p className="text-[12px] opacity-80 mt-0.5 tabular-nums-expressive">
                {formatShortDate(state.articleship.startDate)} – {formatDisplayDate(state.articleship.endDate)}
              </p>
            </div>

            <button
              type="button"
              onClick={openEditArticleship}
              className="h-8 px-3.5 rounded-full text-[11px] font-semibold press-scale"
              style={{backgroundColor: 'rgba(255,255,255,0.44)'}}
            >
              Edit dates
            </button>
          </div>
        </div>
      </section>

      {/* Upcoming Session Countdown Card */}
      {upcomingSession && countdown && (
        <section
          className="rounded-[28px] p-5 space-y-3.5"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[12px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                Next exam session
              </p>
              <h2 className="text-[18px] font-bold tracking-tight">{upcomingSession.name}</h2>
            </div>
            <button
              type="button"
              onClick={() => setPickingDate('session')}
              className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface)',
              }}
            >
              <Calendar className="w-3.5 h-3.5" />
              {formatShortDate(upcomingSession.startDate)}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              {val: countdown.days, label: 'Days'},
              {val: countdown.hours, label: 'Hours'},
              {val: countdown.minutes, label: 'Minutes'},
            ].map((u) => (
              <div
                key={u.label}
                className="rounded-[20px] py-3 text-center"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="text-[26px] font-bold leading-none tabular-nums-expressive">
                  {u.val}
                </div>
                <div
                  className="text-[11px] font-medium mt-1"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {u.label}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                Target papers ({upcomingSession.entries.length})
              </span>
              <button
                type="button"
                onClick={() => onNavigate('sessions')}
                className="font-semibold"
                style={{color: 'var(--m3-primary)'}}
              >
                Manage
              </button>
            </div>
            {upcomingSession.entries.length === 0 ? (
              <p className="text-[12px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                No target papers picked yet.
              </p>
            ) : (
              <div className="divide-y" style={{borderColor: 'var(--m3-outline-variant)'}}>
                {upcomingSession.entries.map((entry) => {
                  const p = PAPER_BY_ID[entry.paperId];
                  if (!p) return null;
                  return (
                    <div
                      key={entry.paperId}
                      className="py-2 flex items-center justify-between gap-2 text-[13px]"
                      style={{borderColor: 'var(--m3-outline-variant)'}}
                    >
                      <div className="min-w-0">
                        <span className="font-medium truncate block">{p.name}</span>
                        <span
                          className="text-[11px]"
                          style={{color: 'var(--m3-on-surface-variant)'}}
                        >
                          {entry.examDate ? formatShortDate(entry.examDate) : 'Date TBA'}
                          {entry.provisional ? ' · Provisional' : ''}
                          {entry.eligibilityOverrideReason ? ' · Eligibility override' : ''}
                        </span>
                      </div>
                      <span
                        className="text-[11px] font-semibold shrink-0 tabular-nums-expressive"
                        style={{color: 'var(--m3-on-surface-variant)'}}
                      >
                        {statuses[p.id]?.attempts || 0} att.
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Study Focus Quick Launch */}
      <section
        className="rounded-[28px] p-4 flex items-center justify-between gap-3"
        style={{backgroundColor: 'var(--m3-secondary-container)', color: 'var(--m3-on-secondary-container)'}}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-[16px] flex items-center justify-center shrink-0"
            style={{backgroundColor: 'var(--m3-surface-container-lowest)', color: 'var(--m3-primary)'}}
          >
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-bold truncate">
              {formatDurationCompact(totalTargetStudyMinutes)} logged
            </div>
            <div className="text-[11px] opacity-80 truncate">
              For {upcomingSession?.name || 'upcoming'} targets
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onStartQuickFocus}
          className="h-10 px-4 rounded-full text-[12px] font-semibold flex items-center gap-1.5 press-scale shrink-0"
          style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {state.focusTimer.running ? 'Open timer' : 'Focus'}
        </button>
      </section>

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
              onClick={() => {
                onUpdateArticleship(startDraft, endDraft, firmDraft.trim() || state.articleship.firmName);
                setEditingArticleship(false);
              }}
              className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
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
              className="text-left p-3.5 rounded-2xl border transition-colors"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            >
              <span className="text-[11px] font-medium block" style={{color: 'var(--m3-on-surface-variant)'}}>
                Start date
              </span>
              <span className="text-[14px] font-semibold mt-0.5 block tabular-nums-expressive">
                {formatDisplayDate(startDraft)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPickingDate('artEnd')}
              className="text-left p-3.5 rounded-2xl border transition-colors"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            >
              <span className="text-[11px] font-medium block" style={{color: 'var(--m3-on-surface-variant)'}}>
                End date
              </span>
              <span className="text-[14px] font-semibold mt-0.5 block tabular-nums-expressive">
                {formatDisplayDate(endDraft)}
              </span>
            </button>
          </div>

          <div
            className="rounded-2xl p-3.5 flex items-start gap-2.5 text-[12px]"
            style={{backgroundColor: 'var(--m3-surface-container-high)', color: 'var(--m3-on-surface-variant)'}}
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
              className="w-full h-11 rounded-2xl text-[13px] font-semibold press-scale"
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

      {/* Built-in M3 Expressive Date Pickers */}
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
        value={upcomingSession?.startDate || '2027-05-01'}
        onConfirm={(iso) => upcomingSession && onUpdateSessionDate(upcomingSession.id, iso)}
      />
    </div>
  );
}
