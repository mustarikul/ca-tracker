import {useMemo, useState} from 'react';
import {Flame} from 'lucide-react';
import {StudyLogEntry} from '../../types/icab';
import {formatDurationCompact, todayISO} from '../../utils/calculations';
import {triggerHaptic} from '../../utils/haptics';

interface StudyRhythmCardProps {
  logs: StudyLogEntry[];
  /** Compact variant used inside Journey; default roomy variant used inside Study → Logs */
  compact?: boolean;
  /** Optional daily target minutes for subtle visual rhythm reference (defaults to 120m) */
  dailyGoalMinutes?: number;
}

interface DayBucket {
  iso: string;
  weekdayShort: string;
  dayNum: string;
  fullLabel: string;
  minutes: number;
  sessions: number;
  isToday: boolean;
}

function shiftISODate(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function StudyRhythmCard({
  logs,
  compact = false,
  dailyGoalMinutes = 120,
}: StudyRhythmCardProps) {
  const todayStr = todayISO();
  const [selectedISO, setSelectedISO] = useState<string>(todayStr);

  const {days, weekMinutes, activeDays, streak, maxMins} = useMemo(() => {
    const minsByDate = new Map<string, number>();
    const countByDate = new Map<string, number>();
    for (const log of logs) {
      minsByDate.set(log.date, (minsByDate.get(log.date) || 0) + log.durationMinutes);
      countByDate.set(log.date, (countByDate.get(log.date) || 0) + 1);
    }

    const builtDays: DayBucket[] = [];
    let total = 0;
    let active = 0;
    let max = dailyGoalMinutes;

    for (let i = -6; i <= 0; i++) {
      const iso = shiftISODate(todayStr, i);
      const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const minutes = minsByDate.get(iso) || 0;
      const sessions = countByDate.get(iso) || 0;
      total += minutes;
      if (minutes > 0) active += 1;
      if (minutes > max) max = minutes;

      builtDays.push({
        iso,
        weekdayShort: dt.toLocaleDateString('en-US', {weekday: 'narrow'}),
        dayNum: String(dt.getDate()),
        fullLabel: dt.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }),
        minutes,
        sessions,
        isToday: i === 0,
      });
    }

    // Calculate consecutive day streak counting backwards from today
    // (preserves streak if today isn't logged yet but yesterday was)
    let streakCount = 0;
    let cursor = (minsByDate.get(todayStr) || 0) > 0 ? 0 : -1;
    while (streakCount < 365) {
      const checkIso = shiftISODate(todayStr, cursor);
      if ((minsByDate.get(checkIso) || 0) > 0) {
        streakCount += 1;
        cursor -= 1;
      } else {
        break;
      }
    }

    return {
      days: builtDays,
      weekMinutes: total,
      activeDays: active,
      streak: streakCount,
      maxMins: Math.max(max, 60),
    };
  }, [logs, todayStr, dailyGoalMinutes]);

  const selectedDay = days.find((d) => d.iso === selectedISO) || days[days.length - 1];
  const barTrackHeight = compact ? 68 : 88;

  return (
    <section
      className={`${compact ? 'rounded-[28px] p-4 space-y-3' : 'rounded-[26px] p-4 space-y-3.5'}`}
      style={{backgroundColor: 'var(--m3-surface-container-low)'}}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <p
            className="text-[11px] font-semibold"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            7-day study rhythm
          </p>
          <div className="flex items-baseline gap-2 mt-0.5 tabular-nums-expressive">
            <span className={`${compact ? 'text-[22px]' : 'text-[24px]'} font-extrabold font-display leading-none`}>
              {formatDurationCompact(weekMinutes)}
            </span>
            <span
              className="text-[11.5px] font-semibold"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              {activeDays}/7 days active
            </span>
          </div>
        </div>

        {/* Streak badge */}
        <div
          className="h-9 px-3 rounded-full inline-flex items-center gap-1.5 shrink-0 tabular-nums-expressive"
          style={{
            backgroundColor:
              streak > 0
                ? 'var(--m3-tertiary-container)'
                : 'var(--m3-surface-container-high)',
            color:
              streak > 0
                ? 'var(--m3-on-tertiary-container)'
                : 'var(--m3-on-surface-variant)',
          }}
        >
          <Flame className={`w-3.5 h-3.5 ${streak > 0 ? 'fill-current' : ''}`} />
          <span className="text-[11.5px] font-bold">
            {streak > 0 ? `${streak}d streak` : 'Start streak'}
          </span>
        </div>
      </div>

      {/* Capsule Bar Chart */}
      <div className="grid grid-cols-7 gap-2 items-end pt-1">
        {days.map((day) => {
          const isSelected = day.iso === selectedDay.iso;
          const pct = day.minutes > 0 ? Math.max(14, (day.minutes / maxMins) * 100) : 0;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => {
                triggerHaptic('tap', 6);
                setSelectedISO(day.iso);
              }}
              className="flex flex-col items-center gap-1.5 press-scale group"
              aria-label={`${day.fullLabel}: ${formatDurationCompact(day.minutes)}`}
            >
              <div
                className="relative w-full max-w-[30px] rounded-full flex items-end justify-center overflow-hidden transition-colors duration-200"
                style={{
                  height: `${barTrackHeight}px`,
                  backgroundColor: isSelected
                    ? 'color-mix(in srgb, var(--m3-primary-container) 70%, var(--m3-surface-container-highest))'
                    : 'var(--m3-surface-container-highest)',
                }}
              >
                {day.minutes > 0 ? (
                  <div
                    className="w-full rounded-full transition-[height,background-color] duration-500 ease-out"
                    style={{
                      height: `${pct}%`,
                      backgroundColor: isSelected
                        ? 'var(--m3-primary)'
                        : day.isToday
                        ? 'var(--m3-primary)'
                        : 'color-mix(in srgb, var(--m3-primary) 58%, var(--m3-primary-container))',
                    }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full mb-2 opacity-35"
                    style={{backgroundColor: 'var(--m3-on-surface-variant)'}}
                  />
                )}
              </div>

              <div className="flex flex-col items-center leading-none gap-0.5">
                <span
                  className={`text-[10.5px] ${
                    isSelected || day.isToday ? 'font-extrabold' : 'font-semibold opacity-70'
                  }`}
                  style={{
                    color: isSelected
                      ? 'var(--m3-primary)'
                      : 'var(--m3-on-surface)',
                  }}
                >
                  {day.weekdayShort}
                </span>
                {!compact && (
                  <span
                    className="text-[9.5px] tabular-nums-expressive opacity-65"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {day.dayNum}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day Detail Readout */}
      <div
        className="rounded-[16px] px-3.5 py-2 flex items-center justify-between gap-2 text-[11.5px] tabular-nums-expressive"
        style={{
          backgroundColor: 'var(--m3-surface-container-high)',
          color: 'var(--m3-on-surface)',
        }}
      >
        <span className="font-semibold truncate">
          {selectedDay.isToday ? `Today · ${selectedDay.fullLabel}` : selectedDay.fullLabel}
        </span>
        <span
          className="font-bold shrink-0"
          style={{
            color:
              selectedDay.minutes > 0 ? 'var(--m3-primary)' : 'var(--m3-on-surface-variant)',
          }}
        >
          {selectedDay.minutes > 0
            ? `${formatDurationCompact(selectedDay.minutes)}${
                selectedDay.sessions > 0
                  ? ` · ${selectedDay.sessions} ${selectedDay.sessions === 1 ? 'log' : 'logs'}`
                  : ''
              }`
            : 'Rest day'}
        </span>
      </div>
    </section>
  );
}
