import {useEffect, useMemo, useState} from 'react';
import {ChevronLeft, ChevronRight, Minus, Plus} from 'lucide-react';
import {parseLocalDate} from '../../utils/calculations';
import {PhoneBottomSheet} from './M3Controls';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Built-in Material 3 Expressive Date Picker — never uses native system <input type="date">.
 */
export function M3DatePickerSheet({
  open,
  onClose,
  title = 'Select date',
  value,
  onConfirm,
  onClear,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  value: string;
  onConfirm: (iso: string) => void;
  onClear?: () => void;
}) {
  const initialDate = value ? parseLocalDate(value) : new Date(2027, 4, 1);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selected, setSelected] = useState(value || toIso(initialDate.getFullYear(), initialDate.getMonth(), initialDate.getDate()));
  const [pickingYear, setPickingYear] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = value ? parseLocalDate(value) : new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelected(value || toIso(d.getFullYear(), d.getMonth(), d.getDate()));
    setPickingYear(false);
  }, [open, value]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const arr: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(d);
    // Always pad to 6 full weeks (42 cells) so month height never shifts when browsing months
    while (arr.length < 42) arr.push(null);
    return arr;
  }, [viewYear, viewMonth]);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = 2019; y <= 2033; y++) arr.push(y);
    return arr;
  }, []);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedLabel = selected
    ? parseLocalDate(selected).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Pick a date';

  return (
    <PhoneBottomSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle={selectedLabel}
      footer={
        <>
          {onClear && (
            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="mr-auto px-3 py-2 text-sm font-medium rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{color: 'var(--m3-error)'}}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{color: 'var(--m3-primary)'}}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(selected);
              onClose();
            }}
            className="px-5 py-2 text-sm font-semibold rounded-full press-scale transition-transform"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            Confirm
          </button>
        </>
      }
    >
      {/* Month/Year Header */}
      <div className="flex items-center justify-between mb-3 pt-1">
        <button
          type="button"
          onClick={() => setPickingYear((p) => !p)}
          className="px-3.5 py-2 rounded-full text-sm font-semibold transition-colors"
          style={{
            backgroundColor: pickingYear ? 'var(--m3-primary-container)' : 'var(--m3-surface-container-high)',
            color: pickingYear ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
          }}
        >
          {MONTHS[viewMonth]} {viewYear}
        </button>

        {!pickingYear && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {pickingYear ? (
        <div className="grid grid-cols-3 gap-2 py-2">
          {years.map((y) => {
            const active = y === viewYear;
            return (
              <button
                key={y}
                type="button"
                onClick={() => {
                  setViewYear(y);
                  setPickingYear(false);
                }}
                className="py-2.5 rounded-2xl text-sm font-semibold tabular-nums-expressive transition-colors"
                style={{
                  backgroundColor: active ? 'var(--m3-primary)' : 'var(--m3-surface-container-high)',
                  color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                }}
              >
                {y}
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((w, idx) => (
              <div
                key={idx}
                className="text-center text-[11px] font-semibold py-1"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 pb-2 min-h-[268px]">
            {cells.map((day, idx) => {
              if (!day) return <div key={`e-${idx}`} className="h-10" aria-hidden="true" />;
              const iso = toIso(viewYear, viewMonth, day);
              const isSelected = iso === selected;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelected(iso)}
                  className={`h-10 rounded-full text-[13px] font-medium tabular-nums-expressive flex items-center justify-center transition-all press-scale ${
                    isSelected ? 'rounded-[14px] font-semibold shadow-sm' : 'hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                  style={{
                    backgroundColor: isSelected ? 'var(--m3-primary)' : 'transparent',
                    color: isSelected ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </>
      )}
    </PhoneBottomSheet>
  );
}

/**
 * Built-in Material 3 Expressive Time Picker (radial dial + express steppers) — never native <input type="time">.
 */
export function M3TimePickerSheet({
  open,
  onClose,
  title = 'Select start time',
  value,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  value: string; // HH:mm
  onConfirm: (hhmm: string) => void;
}) {
  const [hInit, mInit] = (value || '08:00').split(':').map(Number);
  const [hour, setHour] = useState(Number.isFinite(hInit) ? hInit : 8);
  const [minute, setMinute] = useState(Number.isFinite(mInit) ? mInit : 0);
  const [dialMode, setDialMode] = useState<'hour' | 'minute'>('hour');

  useEffect(() => {
    if (!open) return;
    const [h, m] = (value || '08:00').split(':').map(Number);
    setHour(Number.isFinite(h) ? h : 8);
    setMinute(Number.isFinite(m) ? m : 0);
    setDialMode('hour');
  }, [open, value]);

  const isPM = hour >= 12;
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;

  const dialItems = dialMode === 'hour' ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
  const activeVal = dialMode === 'hour' ? hour12 : Math.round(minute / 5) * 5 % 60;
  const activeIdx = Math.max(0, dialItems.indexOf(activeVal));
  const angleDeg = activeIdx * 30 - 90;

  return (
    <PhoneBottomSheet
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Material 3 Expressive clock dial"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-full"
            style={{color: 'var(--m3-primary)'}}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
              onClose();
            }}
            className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Set time
          </button>
        </>
      }
    >
      <div className="flex items-center justify-center gap-2 mb-5">
        <button
          type="button"
          onClick={() => setDialMode('hour')}
          className="w-20 h-16 rounded-2xl text-3xl font-semibold tabular-nums-expressive flex items-center justify-center transition-colors"
          style={{
            backgroundColor: dialMode === 'hour' ? 'var(--m3-primary-container)' : 'var(--m3-surface-container-high)',
            color: dialMode === 'hour' ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
          }}
        >
          {String(hour12).padStart(2, '0')}
        </button>
        <span className="text-3xl font-bold">:</span>
        <button
          type="button"
          onClick={() => setDialMode('minute')}
          className="w-20 h-16 rounded-2xl text-3xl font-semibold tabular-nums-expressive flex items-center justify-center transition-colors"
          style={{
            backgroundColor: dialMode === 'minute' ? 'var(--m3-primary-container)' : 'var(--m3-surface-container-high)',
            color: dialMode === 'minute' ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
          }}
        >
          {String(minute).padStart(2, '0')}
        </button>
        <div className="flex flex-col rounded-xl overflow-hidden border" style={{borderColor: 'var(--m3-outline-variant)'}}>
          <button
            type="button"
            onClick={() => isPM && setHour((h) => h - 12)}
            className="px-2.5 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: !isPM ? 'var(--m3-tertiary-container)' : 'transparent',
              color: !isPM ? 'var(--m3-on-tertiary-container)' : 'var(--m3-on-surface-variant)',
            }}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => !isPM && setHour((h) => h + 12)}
            className="px-2.5 py-1.5 text-xs font-semibold border-t"
            style={{
              borderColor: 'var(--m3-outline-variant)',
              backgroundColor: isPM ? 'var(--m3-tertiary-container)' : 'transparent',
              color: isPM ? 'var(--m3-on-tertiary-container)' : 'var(--m3-on-surface-variant)',
            }}
          >
            PM
          </button>
        </div>
      </div>

      {/* Tactile radial dial */}
      <div
        className="relative w-52 h-52 mx-auto rounded-full mb-3 flex items-center justify-center"
        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
      >
        <span
          className="w-2.5 h-2.5 rounded-full z-10"
          style={{backgroundColor: 'var(--m3-primary)'}}
        />
        <div
          className="absolute left-1/2 top-1/2 h-[2px] w-[76px] origin-left transition-transform duration-300"
          style={{
            backgroundColor: 'var(--m3-primary)',
            transform: `translateY(-50%) rotate(${angleDeg}deg)`,
          }}
        />
        {dialItems.map((val, idx) => {
          const rad = ((idx * 30 - 90) * Math.PI) / 180;
          const x = Math.cos(rad) * 76;
          const y = Math.sin(rad) * 76;
          const isActive = idx === activeIdx;
          return (
            <button
              key={val}
              type="button"
              onClick={() => {
                if (dialMode === 'hour') {
                  const nextH = val === 12 ? (isPM ? 12 : 0) : isPM ? val + 12 : val;
                  setHour(nextH);
                  setDialMode('minute');
                } else {
                  setMinute(val);
                }
              }}
              style={{
                transform: `translate(${x}px, ${y}px)`,
                backgroundColor: isActive ? 'var(--m3-primary)' : 'transparent',
                color: isActive ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
              }}
              className="absolute w-9 h-9 rounded-full text-[13px] font-semibold tabular-nums-expressive flex items-center justify-center transition-colors"
            >
              {dialMode === 'minute' ? String(val).padStart(2, '0') : val}
            </button>
          );
        })}
      </div>
    </PhoneBottomSheet>
  );
}

/**
 * Built-in Material 3 Expressive Duration Picker for study logging & focus targets.
 */
export function M3DurationPickerSheet({
  open,
  onClose,
  title = 'Set duration',
  minutes,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  minutes: number;
  onConfirm: (totalMinutes: number) => void;
}) {
  const [val, setVal] = useState(Math.max(5, minutes || 45));

  useEffect(() => {
    if (!open) return;
    setVal(Math.max(5, minutes || 45));
  }, [open, minutes]);
  const presets = [15, 25, 45, 60, 90, 120, 180];

  const hrs = Math.floor(val / 60);
  const mins = val % 60;

  return (
    <PhoneBottomSheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-full"
            style={{color: 'var(--m3-primary)'}}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(val);
              onClose();
            }}
            className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Apply
          </button>
        </>
      }
    >
      <div className="flex items-center justify-center gap-4 py-3">
        <button
          type="button"
          onClick={() => setVal((v) => Math.max(5, v - 5))}
          className="w-12 h-12 rounded-2xl flex items-center justify-center press-scale"
          style={{backgroundColor: 'var(--m3-secondary-container)', color: 'var(--m3-on-secondary-container)'}}
          aria-label="Decrease 5 minutes"
        >
          <Minus className="w-5 h-5" />
        </button>
        <div className="text-center min-w-[120px]">
          <div className="text-3xl font-bold tabular-nums-expressive">
            {hrs > 0 ? `${hrs}h ` : ''}
            {mins}m
          </div>
          <div className="text-xs mt-0.5 tabular-nums-expressive" style={{color: 'var(--m3-on-surface-variant)'}}>
            {val} minutes total
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVal((v) => Math.min(600, v + 5))}
          className="w-12 h-12 rounded-2xl flex items-center justify-center press-scale"
          style={{backgroundColor: 'var(--m3-secondary-container)', color: 'var(--m3-on-secondary-container)'}}
          aria-label="Increase 5 minutes"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2 justify-center pt-2 pb-2">
        {presets.map((p) => {
          const active = val === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setVal(p)}
              className="px-3.5 py-2 rounded-full text-xs font-semibold tabular-nums-expressive transition-colors"
              style={{
                backgroundColor: active ? 'var(--m3-primary)' : 'var(--m3-surface-container-high)',
                color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
              }}
            >
              {p >= 60 ? `${p / 60}h` : `${p}m`}
            </button>
          );
        })}
      </div>
    </PhoneBottomSheet>
  );
}
