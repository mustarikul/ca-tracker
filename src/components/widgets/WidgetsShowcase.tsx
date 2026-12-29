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
  const upcoming = state.sessions.find((s) => s.isUpcoming);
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

  // Radial ring math (matches native PapersProgressWidgetProvider)
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.max(0, Math.min(1, overallRatio)));

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-[19px] font-bold font-display tracking-tight">Home screen widgets</h2>
          <p className="text-[12px]" style={{color: 'var(--m3-on-surface-variant)'}}>
            Adaptive Light/Dark · Android 17 launch morphing
          </p>
        </div>
        <span
          className="text-[11px] font-medium shrink-0"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          Tap to open tab
        </span>
      </div>

      {/* Refreshed 4-Widget Native Suite */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
        {/* 1. Articleship Milestone (4x2) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('journey')}
          className="sm:col-span-2 text-left rounded-[30px] p-5 sm:p-6 space-y-4 transition-all hover:scale-[1.008] press-scale shadow-sm"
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
              <p className="text-[11px] font-bold opacity-75">Articleship</p>
              <h3 className="text-[20px] sm:text-[22px] font-extrabold font-display tracking-tight leading-snug mt-0.5 truncate">
                {state.articleship.firmName || 'ICAB Training Period'}
              </h3>
              <p className="text-[12px] opacity-80 mt-0.5 tabular-nums-expressive">
                {formatShortDate(state.articleship.startDate)} – {formatDisplayDate(state.articleship.endDate)}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[42px] font-extrabold font-display leading-none tracking-tight tabular-nums-expressive">
                {artSummary.status === 'upcoming'
                  ? artSummary.daysUntilStart
                  : artSummary.daysLeft}
              </div>
              <div className="text-[11px] font-bold mt-1 opacity-80">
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

          <div className="space-y-2">
            <div
              className="relative h-3.5 rounded-full overflow-hidden"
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

            <div className="flex items-center justify-between text-[10.5px] font-bold opacity-80">
              {milestones.map((m) => {
                const reached = artSummary.progressPct >= m.pct;
                return (
                  <span key={m.label} className={reached ? 'opacity-100' : 'opacity-50'}>
                    {m.label}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[11.5px] font-semibold pt-1.5 border-t border-current/15 tabular-nums-expressive">
              <span>{Math.round(artSummary.progressPct)}% elapsed</span>
              <span>
                {artSummary.elapsedDays} / {artSummary.totalDays} days
              </span>
            </div>
          </div>
        </button>

        {/* 2. Exam Countdown (4x2, warm tertiary palette matching native widget) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('sessions')}
          className="text-left rounded-[30px] p-5 flex flex-col justify-between gap-4 transition-all hover:scale-[1.01] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-tertiary-container)',
            color: 'var(--m3-on-tertiary-container)',
          }}
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-bold opacity-75">
                {countdown?.isPast ? 'Latest exam session' : 'Next exam session'}
              </div>
              <div className="text-[19px] font-extrabold font-display tracking-tight mt-0.5 truncate">
                {upcoming?.name || 'No sitting scheduled'}
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0"
              style={{backgroundColor: 'rgba(255,255,255,0.22)'}}
            >
              {upcoming?.startDate ? formatShortDate(upcoming.startDate) : 'Date TBA'}
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 pt-2">
            <div className="flex items-baseline gap-1.5 tabular-nums-expressive">
              <span className="text-[40px] font-extrabold font-display leading-none">
                {!upcoming
                  ? '—'
                  : countdown?.isPast
                  ? 'Done'
                  : countdown && countdown.days <= 0
                  ? 'Today'
                  : countdown?.days ?? 0}
              </span>
              <span className="text-[12.5px] font-bold opacity-75">
                {!upcoming
                  ? 'tap to add'
                  : countdown?.isPast
                  ? 'completed'
                  : countdown && countdown.days <= 0
                  ? 'exam day'
                  : countdown?.days === 1
                  ? 'day left'
                  : 'days left'}
              </span>
            </div>

            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 tabular-nums-expressive"
              style={{backgroundColor: 'rgba(255,255,255,0.22)'}}
            >
              {upcoming?.entries.length === 1
                ? '1 target paper'
                : `${upcoming?.entries.length || 0} target papers`}
            </span>
          </div>
        </button>

        {/* 3. Study Rhythm & Streak (4x2, 7-day capsule bars matching native widget) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('study')}
          className="text-left rounded-[30px] p-5 flex flex-col justify-between gap-3.5 transition-all hover:scale-[1.01] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold" style={{color: 'var(--m3-on-surface-variant)'}}>
                Study rhythm
              </div>
              <div className="text-[20px] font-extrabold font-display tracking-tight mt-0.5 tabular-nums-expressive leading-none">
                {formatDurationCompact(rhythm.todayMins)} today
              </div>
            </div>
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 tabular-nums-expressive"
              style={{
                backgroundColor: 'var(--m3-tertiary-container)',
                color: 'var(--m3-on-tertiary-container)',
              }}
            >
              <Flame className="w-3 h-3" />
              {rhythm.streak}d streak
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-[66px] pt-1">
            {rhythm.days.map((day) => {
              const ratio = day.mins > 0 ? Math.max(0.18, day.mins / rhythm.maxMins) : 0;
              return (
                <div key={day.iso} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    className="w-full max-w-[20px] flex-1 rounded-full flex items-end overflow-hidden"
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
                    className="text-[10px] font-bold leading-none"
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

          <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums-expressive">
            <span>7d total: {formatDurationCompact(rhythm.weekMins)}</span>
            <span style={{color: 'var(--m3-on-surface-variant)'}}>
              {rhythm.activeDays}/7 active days
            </span>
          </div>
        </button>

        {/* 4. CA Qualification Progress (4x2, radial ring + 3 level bars matching native widget) */}
        <button
          type="button"
          onClick={() => onNavigatePhone('papers')}
          className="sm:col-span-2 text-left rounded-[30px] p-5 flex items-center gap-5 transition-all hover:scale-[1.008] press-scale shadow-sm"
          style={{
            backgroundColor: 'var(--m3-surface-container-low)',
            color: 'var(--m3-on-surface)',
          }}
        >
          <div className="relative w-[92px] h-[92px] shrink-0 flex items-center justify-center">
            <svg width="92" height="92" viewBox="0 0 92 92" className="-rotate-90">
              <circle
                cx="46"
                cy="46"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                style={{stroke: 'var(--m3-surface-container-highest)'}}
              />
              {overallRatio > 0 && (
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="8"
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
              <span className="text-[19px] font-extrabold font-display leading-none">
                {passedCount}/{totalPapers}
              </span>
              <span
                className="text-[10px] font-bold mt-0.5"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                passed
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-extrabold font-display tracking-tight">
                CA qualification
              </span>
              <span
                className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 tabular-nums-expressive"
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

            <div className="space-y-2">
              {levelBreakdown.map((item) => (
                <div key={item.level} className="flex items-center gap-2.5 text-[11px]">
                  <span
                    className="w-[74px] font-semibold shrink-0"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {item.level}
                  </span>
                  <div className="flex-1 min-w-0">
                    <ExpressiveProgress
                      value={item.done}
                      max={item.total}
                      height={7}
                      tone={item.done === item.total ? 'success' : 'primary'}
                    />
                  </div>
                  <span className="w-[28px] text-right font-bold tabular-nums-expressive shrink-0">
                    {item.done}/{item.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </button>

        {/* Compact Quick Focus Timer Bar */}
        <div
          className="sm:col-span-2 rounded-[28px] p-4 flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--m3-secondary-container)',
            color: 'var(--m3-on-secondary-container)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 flex items-center justify-center shrink-0 animate-m3-blob ${
                ft.running ? 'animate-m3-breathe' : ''
              }`}
              style={{
                backgroundColor: ft.running
                  ? 'var(--m3-primary)'
                  : 'var(--m3-surface-container-lowest)',
                color: ft.running ? 'var(--m3-on-primary)' : 'var(--m3-primary)',
              }}
            >
              <span className="text-[11.5px] font-bold tabular-nums-expressive">
                {formatClock(timerDisplay)}
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold opacity-75">
                Quick Focus · {ft.running ? 'Running' : 'Paused'}
              </div>
              <button
                type="button"
                onClick={() => onNavigatePhone('study')}
                className="text-[14px] font-bold truncate block hover:underline text-left"
              >
                {activePaper?.name || 'Pick a paper to focus'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="h-10 px-4 rounded-full text-[12.5px] font-bold flex items-center gap-1.5 press-scale"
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
          className="sm:col-span-2 rounded-[28px] p-4 flex items-center justify-between gap-4"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div>
            <div className="text-[13.5px] font-bold">App icon</div>
            <div className="text-[11px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
              Adaptive default, tonal &amp; monochrome
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <M3AppIcon size={44} shape="squircle" variant="default" />
            <M3AppIcon size={44} shape="squircle" variant="tonal" />
            <M3AppIcon size={44} shape="squircle" variant="monochrome" />
          </div>
        </div>
      </div>
    </div>
  );
}
