import {useEffect, useMemo, useState} from 'react';
import {Flame, Pause, Play, RotateCcw} from 'lucide-react';
import {GRADE_DEFS, ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {AppTab, PaperLevel, TrackerState} from '../../types/icab';
import {
  computeArticleshipSummary,
  computePaperStatuses,
  formatClock,
  formatDisplayDate,
  formatDurationCompact,
  formatShortDate,
  getActiveUpcomingSession,
  getUpcomingSessionCountdown,
  todayISO,
} from '../../utils/calculations';
import {ExpressiveProgress} from '../m3/M3Controls';
import {M3AppIcon} from '../m3/M3Icon';

interface WidgetsShowcaseProps {
  state: TrackerState;
  onNavigatePhone: (tab: AppTab) => void;
  onStartPauseTimer: () => void;
  onResetTimer: () => void;
}

function shiftISODate(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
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
  const totalPapers = ICAB_PAPERS.length;
  const overallRatio = totalPapers > 0 ? passedCount / totalPapers : 0;
  const upcoming = getActiveUpcomingSession(state.sessions, now);
  const countdown = upcoming ? getUpcomingSessionCountdown(upcoming.startDate, now) : null;

  const shameCount = state.sessions.reduce(
    (sum, s) =>
      sum +
      s.entries.filter((e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame)
        .length,
    0
  );

  const todayStr = todayISO();
  const rhythm = useMemo(() => {
    const minsByDate = new Map<string, number>();
    for (const log of state.studyLogs) {
      minsByDate.set(log.date, (minsByDate.get(log.date) || 0) + log.durationMinutes);
    }

    const days: {iso: string; label: string; mins: number; isToday: boolean}[] = [];
    let weekMins = 0;
    let activeDays = 0;
    let maxMins = 60;
    for (let i = -6; i <= 0; i++) {
      const iso = shiftISODate(todayStr, i);
      const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const mins = minsByDate.get(iso) || 0;
      weekMins += mins;
      if (mins > 0) activeDays += 1;
      if (mins > maxMins) maxMins = mins;
      days.push({
        iso,
        label: dt.toLocaleDateString('en-US', {weekday: 'narrow'}),
        mins,
        isToday: i === 0,
      });
    }

    let streak = 0;
    let cursor = (minsByDate.get(todayStr) || 0) > 0 ? 0 : -1;
    while (streak < 365) {
      if ((minsByDate.get(shiftISODate(todayStr, cursor)) || 0) > 0) {
        streak += 1;
        cursor -= 1;
      } else {
        break;
      }
    }

    return {
      todayMins: minsByDate.get(todayStr) || 0,
      weekMins,
      activeDays,
      streak,
      maxMins,
      days,
    };
  }, [state.studyLogs, todayStr]);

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

  const ringRadius = 30;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.max(0, Math.min(1, overallRatio)));

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-[18px] font-bold font-display tracking-tight">Home screen widgets</h2>
          <p className="text-[11.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
            Compact adaptive sizing · Android 17 launch morphing
          </p>
        </div>
        <span
          className="text-[11px] font-medium shrink-0"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          Tap to open tab
        </span>
      </div>

      {/* Compact Content-Hugging Widget Stack */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        {/* 1. Articleship Milestone (4x2 compact) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('journey')}
          className="sm:col-span-2 text-left rounded-[28px] px-4 py-3.5 space-y-2.5 transition-all hover:scale-[1.006] press-scale shadow-sm"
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
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold opacity-75">Articleship</p>
              <h3 className="text-[17px] font-extrabold font-display tracking-tight leading-tight truncate">
                {state.articleship.firmName || 'ICAB Training Period'}
              </h3>
              <p className="text-[11px] opacity-80 tabular-nums-expressive">
                {formatShortDate(state.articleship.startDate)} – {formatDisplayDate(state.articleship.endDate)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[32px] font-extrabold font-display leading-none tracking-tight tabular-nums-expressive">
                {artSummary.status === 'upcoming'
                  ? artSummary.daysUntilStart
                  : artSummary.daysLeft}
              </div>
              <div className="text-[10.5px] font-bold opacity-80">
                {artSummary.status === 'completed'
                  ? 'complete'
                  : artSummary.status === 'upcoming'
                  ? 'to start'
                  : artSummary.status === 'endedPending'
                  ? 'ended'
                  : 'days left'}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div
              className="relative h-3 rounded-full overflow-hidden"
              style={{backgroundColor: 'rgba(255,255,255,0.42)'}}
            >
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${Math.max(0, Math.min(100, artSummary.progressPct))}%`,
                  backgroundColor:
                    artSummary.status === 'completed' ? 'var(--m3-success)' : 'var(--m3-primary)',
                }}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-bold opacity-80">
              {milestones.map((m) => (
                <span key={m.label} className={artSummary.progressPct >= m.pct ? 'opacity-100' : 'opacity-50'}>
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold pt-1 border-t border-current/15 tabular-nums-expressive">
              <span>{Math.round(artSummary.progressPct)}% elapsed</span>
              <span>
                {artSummary.elapsedDays} / {artSummary.totalDays} days
              </span>
            </div>
          </div>
        </button>

        {/* 2. Exam Countdown (compact 4x1 horizontal strip) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('sessions')}
          className="sm:col-span-2 text-left rounded-[24px] px-4 py-3 flex items-center justify-between gap-3 transition-all hover:scale-[1.006] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)',
          }}
        >
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-bold opacity-80">
              {countdown?.isPast ? 'Latest exam session' : 'Next exam session'}
            </div>
            <div className="text-[16.5px] font-extrabold font-display tracking-tight truncate leading-tight">
              {upcoming?.name || 'No sitting scheduled'}
            </div>
            <div className="text-[11px] font-semibold opacity-80 tabular-nums-expressive mt-0.5">
              {upcoming?.startDate ? formatShortDate(upcoming.startDate) : 'Date TBA'}
              {' · '}
              {upcoming?.entries.length === 1
                ? '1 target paper'
                : `${upcoming?.entries.length || 0} target papers`}
            </div>
          </div>

          <div
            className="min-w-[74px] px-3 py-1.5 rounded-[18px] text-center shrink-0 tabular-nums-expressive"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--m3-primary) 15%, transparent)',
            }}
          >
            <div className="text-[24px] font-extrabold font-display leading-none">
              {!upcoming
                ? '—'
                : countdown?.isPast
                ? 'Done'
                : countdown && countdown.days <= 0
                ? 'Today'
                : countdown?.days ?? 0}
            </div>
            <div className="text-[10px] font-bold opacity-80 mt-0.5">
              {!upcoming
                ? 'tap to add'
                : countdown?.isPast
                ? 'completed'
                : countdown && countdown.days <= 0
                ? 'exam day'
                : countdown?.days === 1
                ? 'day left'
                : 'days left'}
            </div>
          </div>
        </button>

        {/* 3. Study Rhythm & Streak (compact) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('study')}
          className="text-left rounded-[26px] px-4 py-3 space-y-2 transition-all hover:scale-[1.008] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold" style={{color: 'var(--m3-on-surface-variant)'}}>
                Study rhythm
              </div>
              <div className="text-[17px] font-extrabold font-display tracking-tight tabular-nums-expressive leading-tight">
                {formatDurationCompact(rhythm.todayMins)} today
              </div>
            </div>
            <span
              className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 tabular-nums-expressive"
              style={{
                backgroundColor: 'var(--m3-tertiary-container)',
                color: 'var(--m3-on-tertiary-container)',
              }}
            >
              <Flame className="w-3 h-3" />
              {rhythm.streak}d streak
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 items-end h-[50px]">
            {rhythm.days.map((day) => {
              const ratio = day.mins > 0 ? Math.max(0.2, day.mins / rhythm.maxMins) : 0;
              return (
                <div key={day.iso} className="flex flex-col items-center gap-0.5 h-full justify-end">
                  <div
                    className="w-full max-w-[16px] flex-1 rounded-full flex items-end overflow-hidden"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  >
                    {day.mins > 0 && (
                      <div
                        className="w-full rounded-full transition-all duration-500"
                        style={{
                          height: `${Math.round(ratio * 100)}%`,
                          backgroundColor: day.isToday
                            ? 'var(--m3-primary)'
                            : 'color-mix(in srgb, var(--m3-on-surface-variant) 55%, transparent)',
                        }}
                      />
                    )}
                  </div>
                  <span
                    className="text-[9.5px] font-bold leading-none"
                    style={{
                      color: day.isToday ? 'var(--m3-primary)' : 'var(--m3-on-surface-variant)',
                    }}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10.5px] font-semibold tabular-nums-expressive">
            <span>7d total: {formatDurationCompact(rhythm.weekMins)}</span>
            <span style={{color: 'var(--m3-on-surface-variant)'}}>
              {rhythm.activeDays}/7 active
            </span>
          </div>
        </button>

        {/* 4. CA Qualification Progress (compact radial ring + 3 level bars) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('papers')}
          className="text-left rounded-[26px] px-4 py-3 flex items-center gap-3.5 transition-all hover:scale-[1.008] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="relative w-[74px] h-[74px] shrink-0 flex items-center justify-center">
            <svg width="74" height="74" viewBox="0 0 74 74" className="-rotate-90">
              <circle
                cx="37"
                cy="37"
                r={ringRadius}
                fill="none"
                strokeWidth="7"
                style={{stroke: 'var(--m3-surface-container-highest)'}}
              />
              {overallRatio > 0 && (
                <circle
                  cx="37"
                  cy="37"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-700"
                  style={{
                    stroke:
                      passedCount >= totalPapers ? 'var(--m3-success)' : 'var(--m3-primary)',
                  }}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums-expressive">
              <span className="text-[15.5px] font-extrabold font-display leading-none">
                {passedCount}/{totalPapers}
              </span>
              <span
                className="text-[9px] font-bold mt-0.5"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                passed
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[12.5px] font-extrabold font-display tracking-tight truncate">
                CA qualification
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 tabular-nums-expressive"
                style={{
                  backgroundColor:
                    passedCount >= totalPapers || shameCount === 0
                      ? 'var(--m3-success-container)'
                      : 'var(--m3-tertiary-container)',
                  color:
                    passedCount >= totalPapers || shameCount === 0
                      ? 'var(--m3-on-success-container)'
                      : 'var(--m3-on-tertiary-container)',
                }}
              >
                {passedCount >= totalPapers
                  ? 'Qualified'
                  : shameCount === 0
                  ? 'Clean'
                  : shameCount === 1
                  ? '1 retake'
                  : `${shameCount} retakes`}
              </span>
            </div>

            <div className="space-y-1.5">
              {levelBreakdown.map((item) => (
                <div key={item.level} className="flex items-center gap-2 text-[10px]">
                  <span
                    className="w-[62px] font-semibold shrink-0"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {item.level}
                  </span>
                  <div className="flex-1 min-w-0">
                    <ExpressiveProgress
                      value={item.done}
                      max={item.total}
                      height={6}
                      tone={item.done === item.total ? 'success' : 'primary'}
                    />
                  </div>
                  <span className="w-[24px] text-right font-bold tabular-nums-expressive shrink-0">
                    {item.done}/{item.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </button>

        {/* Compact Quick Focus Timer Bar */}
        <div
          className="sm:col-span-2 rounded-[24px] px-4 py-3 flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--m3-secondary-container)',
            color: 'var(--m3-on-secondary-container)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 flex items-center justify-center shrink-0 animate-m3-blob ${
                ft.running ? 'animate-m3-breathe' : ''
              }`}
              style={{
                backgroundColor: ft.running
                  ? 'var(--m3-primary)'
                  : 'var(--m3-surface-container-lowest)',
                color: ft.running ? 'var(--m3-on-primary)' : 'var(--m3-primary)',
              }}
            >
              <span className="text-[11px] font-bold tabular-nums-expressive">
                {formatClock(timerDisplay)}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold opacity-75">
                Quick Focus · {ft.running ? 'Running' : 'Paused'}
              </div>
              <button
                type="button"
                onClick={() => onNavigatePhone('study')}
                className="text-[13.5px] font-bold truncate block hover:underline text-left"
              >
                {activePaper?.name || 'Pick a paper to focus'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onResetTimer}
              className="w-9 h-9 rounded-full flex items-center justify-center press-scale"
              style={{backgroundColor: 'rgba(0,0,0,0.08)'}}
              aria-label="Reset widget timer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onStartPauseTimer}
              className="h-9 px-3.5 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale"
              style={{
                backgroundColor: ft.running ? 'var(--m3-tertiary)' : 'var(--m3-primary)',
                color: ft.running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
              }}
            >
              {ft.running ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" /> Focus
                </>
              )}
            </button>
          </div>
        </div>

        {/* Adaptive App Icon Preview */}
        <div
          className="sm:col-span-2 rounded-[24px] px-4 py-3 flex items-center justify-between gap-4"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div>
            <div className="text-[13px] font-bold">App icon</div>
            <div className="text-[10.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Adaptive default, tonal &amp; monochrome
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <M3AppIcon size={40} shape="squircle" variant="default" />
            <M3AppIcon size={40} shape="squircle" variant="tonal" />
            <M3AppIcon size={40} shape="squircle" variant="monochrome" />
          </div>
        </div>
      </div>
    </div>
  );
}
