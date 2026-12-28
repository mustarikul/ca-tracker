import {useEffect, useState} from 'react';
import {
  ArrowUpRight,
  Calendar,
  Flame,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {GRADE_DEFS, ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {AppTab, PaperLevel, TrackerState} from '../../types/icab';
import {
  computeArticleshipSummary,
  computePaperStatuses,
  formatClock,
  formatDisplayDate,
  formatShortDate,
  getUpcomingSessionCountdown,
} from '../../utils/calculations';
import {ExpressiveProgress} from '../m3/M3Controls';
import {M3AppIcon} from '../m3/M3Icon';

interface WidgetsShowcaseProps {
  state: TrackerState;
  onNavigatePhone: (tab: AppTab) => void;
  onStartPauseTimer: () => void;
  onResetTimer: () => void;
}

export function WidgetsShowcase({
  state,
  onNavigatePhone,
  onStartPauseTimer,
  onResetTimer,
}: WidgetsShowcaseProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const artSummary = computeArticleshipSummary(state.articleship, now);
  const statuses = computePaperStatuses(state.sessions);
  const passedCount = ICAB_PAPERS.filter((p) => statuses[p.id]?.isPassed).length;
  const upcoming = state.sessions.find((s) => s.isUpcoming);
  const countdown = upcoming ? getUpcomingSessionCountdown(upcoming.startDate, now) : null;

  const shameCount = state.sessions.reduce(
    (sum, s) =>
      sum +
      s.entries.filter((e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame)
        .length,
    0
  );

  const ft = state.focusTimer;
  const elapsedMs =
    ft.accumulatedMs + (ft.running && ft.startedAt ? Math.max(0, now.getTime() - ft.startedAt) : 0);
  const targetMs = ft.targetMinutes * 60 * 1000;
  const timerDisplay = ft.mode === 'stopwatch' ? elapsedMs : Math.max(0, targetMs - elapsedMs);
  const activePaper = PAPER_BY_ID[ft.paperId];

  const levelBreakdown = (['Certificate', 'Professional', 'Advanced'] as PaperLevel[]).map((lvl) => {
    const list = ICAB_PAPERS.filter((p) => p.level === lvl);
    const done = list.filter((p) => statuses[p.id]?.isPassed).length;
    return {level: lvl, done, total: list.length};
  });

  const milestones = [
    {label: 'Start', pct: 0},
    {label: 'Year 1', pct: 33.3},
    {label: 'Year 2', pct: 66.6},
    {label: 'Finish', pct: 100},
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-[19px] font-bold font-display tracking-tight">Home screen widgets</h2>
          <p className="text-[12px]" style={{color: 'var(--m3-on-surface-variant)'}}>
            Synced live with CA Tracker · Android 17
          </p>
        </div>
        <span
          className="text-[11px] font-medium shrink-0"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          Tap any widget to jump
        </span>
      </div>

      {/* Primary Hero Widget Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
        {/* Widget 1: Architectural Articleship Milestone Card (matches JourneyScreen hero) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('journey')}
          className="sm:col-span-2 text-left rounded-[32px] p-6 space-y-5 transition-all hover:scale-[1.008] press-scale shadow-sm"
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
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold opacity-75">Articleship</p>
              <h3 className="text-[22px] font-extrabold font-display tracking-tight leading-snug mt-0.5 truncate">
                {state.articleship.firmName || 'ICAB Training Period'}
              </h3>
              <p className="text-[12.5px] opacity-80 mt-0.5 tabular-nums-expressive">
                {formatShortDate(state.articleship.startDate)} – {formatDisplayDate(state.articleship.endDate)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[48px] font-extrabold font-display leading-none tracking-tight tabular-nums-expressive">
                {artSummary.status === 'upcoming'
                  ? artSummary.daysUntilStart
                  : artSummary.daysLeft}
              </div>
              <div className="text-[11.5px] font-semibold mt-1 opacity-80">
                {artSummary.status === 'completed'
                  ? 'Completed'
                  : artSummary.status === 'upcoming'
                  ? 'days to start'
                  : artSummary.status === 'endedPending'
                  ? 'end reached'
                  : 'days left'}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div
              className="relative h-3.5 rounded-full overflow-hidden"
              style={{backgroundColor: 'rgba(255,255,255,0.42)'}}
            >
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.max(4, Math.min(100, artSummary.progressPct))}%`,
                  backgroundColor:
                    artSummary.status === 'completed' ? 'var(--m3-success)' : 'var(--m3-primary)',
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
              {milestones.map((m) => {
                const reached = artSummary.progressPct >= m.pct;
                return (
                  <span key={m.label} className={reached ? 'opacity-100' : 'opacity-50'}>
                    {m.label}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[12px] font-semibold pt-1 border-t border-current/15 tabular-nums-expressive">
              <span>{Math.round(artSummary.progressPct)}% elapsed</span>
              <span>
                {artSummary.elapsedDays} / {artSummary.totalDays} days
              </span>
            </div>
          </div>
        </button>

        {/* Widget 2: Next Session Countdown */}
        <button
          type="button"
          onClick={() => onNavigatePhone('sessions')}
          className="text-left rounded-[28px] p-5 flex flex-col justify-between gap-4 transition-all hover:scale-[1.01] press-scale"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                Next ICAB session
              </div>
              <div className="text-[18px] font-bold font-display tracking-tight mt-0.5">
                {upcoming?.name || 'No session set'}
              </div>
            </div>
            <div
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m3-tertiary-container)',
                color: 'var(--m3-on-tertiary-container)',
              }}
            >
              <Calendar className="w-4 h-4" />
            </div>
          </div>

          {countdown && (
            <div className="flex items-baseline gap-2.5 tabular-nums-expressive">
              <div>
                <span className="text-[36px] font-extrabold font-display leading-none">
                  {countdown.days}
                </span>
                <span className="text-[12px] font-semibold ml-1 opacity-70">d</span>
              </div>
              <div>
                <span className="text-[22px] font-bold leading-none">{countdown.hours}</span>
                <span className="text-[11px] font-semibold ml-0.5 opacity-70">h</span>
              </div>
              <div>
                <span className="text-[22px] font-bold leading-none">{countdown.minutes}</span>
                <span className="text-[11px] font-semibold ml-0.5 opacity-70">m</span>
              </div>
            </div>
          )}

          <div
            className="text-[11px] flex items-center justify-between pt-2 border-t"
            style={{
              color: 'var(--m3-on-surface-variant)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          >
            <span>{upcoming?.entries.length || 0} target papers</span>
            <span>Starts {upcoming ? formatShortDate(upcoming.startDate) : 'Not set'}</span>
          </div>
        </button>

        {/* Widget 3: Overall 17 Papers Progress */}
        <button
          type="button"
          onClick={() => onNavigatePhone('papers')}
          className="text-left rounded-[28px] p-5 flex flex-col justify-between gap-3 transition-all hover:scale-[1.01] press-scale"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                Papers passed
              </div>
              <div className="flex items-baseline gap-1 mt-0.5 tabular-nums-expressive">
                <span className="text-[32px] font-extrabold font-display leading-none">
                  {passedCount}
                </span>
                <span className="text-[16px] font-semibold opacity-60">/ 17</span>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 opacity-50" />
          </div>

          <div className="space-y-2">
            {levelBreakdown.map((item) => (
              <div key={item.level} className="space-y-1">
                <div className="flex justify-between text-[11px] tabular-nums-expressive">
                  <span style={{color: 'var(--m3-on-surface-variant)'}}>{item.level}</span>
                  <span className="font-semibold">
                    {item.done}/{item.total}
                  </span>
                </div>
                <ExpressiveProgress
                  value={item.done}
                  max={item.total}
                  height={6}
                  tone={item.done === item.total ? 'success' : 'primary'}
                />
              </div>
            ))}
          </div>

          <div
            className="text-[11px] flex items-center gap-1.5 pt-0.5"
            style={{color: shameCount > 0 ? 'var(--m3-error)' : 'var(--m3-success)'}}
          >
            <Flame className="w-3.5 h-3.5" />
            <span className="font-semibold">
              {shameCount > 0
                ? `${shameCount} Hall of Shame item${shameCount > 1 ? 's' : ''}`
                : 'No failed attempts'}
            </span>
          </div>
        </button>

        {/* Widget 4: Live Interactive Focus Timer Widget */}
        <div
          className="sm:col-span-2 rounded-[28px] p-5 flex items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--m3-secondary-container)',
            color: 'var(--m3-on-secondary-container)',
          }}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-14 h-14 flex items-center justify-center shrink-0 animate-m3-blob ${
                ft.running ? 'animate-m3-breathe' : ''
              }`}
              style={{
                backgroundColor: ft.running
                  ? 'var(--m3-primary)'
                  : 'var(--m3-surface-container-lowest)',
                color: ft.running ? 'var(--m3-on-primary)' : 'var(--m3-primary)',
              }}
            >
              <span className="text-[13px] font-bold tabular-nums-expressive">
                {formatClock(timerDisplay)}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold opacity-75">
                Quick Focus Widget · {ft.running ? 'Running live' : 'Paused'}
              </div>
              <button
                type="button"
                onClick={() => onNavigatePhone('study')}
                className="text-[15px] font-bold truncate block hover:underline text-left"
              >
                {activePaper?.name || 'Pick a paper to focus'}
              </button>
              <div className="text-[11px] opacity-80">
                {ft.mode === 'pomodoro'
                  ? 'Pomodoro'
                  : ft.mode === 'deepWork'
                  ? 'Deep Flow'
                  : 'Stopwatch'}{' '}
                · keeps running when locked
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onResetTimer}
              className="w-10 h-10 rounded-full flex items-center justify-center press-scale"
              style={{backgroundColor: 'rgba(0,0,0,0.08)'}}
              aria-label="Reset widget timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onStartPauseTimer}
              className="h-11 px-5 rounded-full text-[13px] font-bold flex items-center gap-1.5 press-scale"
              style={{
                backgroundColor: ft.running ? 'var(--m3-tertiary)' : 'var(--m3-primary)',
                color: ft.running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
              }}
            >
              {ft.running ? (
                <>
                  <Pause className="w-4 h-4 fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" /> Focus
                </>
              )}
            </button>
          </div>
        </div>

        {/* Clean Uncropped Adaptive App Icon Preview */}
        <div
          className="sm:col-span-2 rounded-[28px] p-5 flex items-center justify-between gap-4"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div>
            <div className="text-[14px] font-bold">App icon</div>
            <div className="text-[11px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
              Full CA monogram safe-zone · adaptive default, tonal & monochrome
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <M3AppIcon size={48} shape="squircle" variant="default" />
            <M3AppIcon size={48} shape="squircle" variant="tonal" />
            <M3AppIcon size={48} shape="squircle" variant="monochrome" />
          </div>
        </div>
      </div>
    </div>
  );
}
