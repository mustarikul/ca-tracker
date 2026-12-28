import {useEffect, useState} from 'react';
import {Minus, Plus} from 'lucide-react';
import {triggerHaptic} from '../../store/useTrackerStore';
import {PhoneBottomSheet} from './M3Controls';

interface M3TargetHoursSheetProps {
  open: boolean;
  onClose: () => void;
  paperName: string;
  hours: number;
  loggedText?: string;
  onSave: (hours: number) => void;
}

const PRESETS = [10, 20, 30, 40, 60, 80];

export function M3TargetHoursSheet({
  open,
  onClose,
  paperName,
  hours,
  loggedText,
  onSave,
}: M3TargetHoursSheetProps) {
  const [draft, setDraft] = useState<string>(hours > 0 ? String(hours) : '');

  useEffect(() => {
    if (open) {
      setDraft(hours > 0 ? String(hours) : '');
    }
  }, [open, hours]);

  const numericDraft = Math.max(0, Math.min(999, Math.round(Number(draft) || 0)));

  const adjust = (delta: number) => {
    triggerHaptic('tap', 8);
    const next = Math.max(0, Math.min(999, numericDraft + delta));
    setDraft(next > 0 ? String(next) : '');
  };

  return (
    <PhoneBottomSheet
      open={open}
      onClose={onClose}
      title="Study hour target"
      subtitle={loggedText ? `${paperName} · ${loggedText} logged` : paperName}
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          {hours > 0 ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 10);
                onSave(0);
                onClose();
              }}
              className="px-3.5 py-2 text-sm font-semibold rounded-full press-scale"
              style={{color: 'var(--m3-error)'}}
            >
              Clear target
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('confirm', 12);
              onSave(numericDraft);
              onClose();
            }}
            className="px-5 py-2 text-sm font-semibold rounded-full press-scale"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            {numericDraft > 0 ? `Save ${numericDraft}h` : 'Save'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 py-1">
        {/* Expressive Stepper + Direct Input */}
        <div
          className="rounded-[24px] p-4 flex items-center justify-between gap-3"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          <button
            type="button"
            onClick={() => adjust(-5)}
            disabled={numericDraft <= 0}
            aria-label="Decrease target by 5 hours"
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 press-scale disabled:opacity-40"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              color: 'var(--m3-on-surface)',
            }}
          >
            <Minus className="w-4 h-4" />
          </button>

          <div className="flex items-baseline justify-center gap-1 flex-1 min-w-0">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={999}
              value={draft}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') {
                  setDraft('');
                  return;
                }
                const n = Number(raw);
                if (!Number.isNaN(n)) {
                  setDraft(String(Math.max(0, Math.min(999, Math.round(n)))));
                }
              }}
              placeholder="0"
              aria-label="Target study hours"
              className="w-24 text-center text-[34px] font-extrabold font-display leading-none bg-transparent outline-none tabular-nums-expressive"
              style={{color: 'var(--m3-on-surface)'}}
            />
            <span
              className="text-[16px] font-semibold"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              hours
            </span>
          </div>

          <button
            type="button"
            onClick={() => adjust(5)}
            aria-label="Increase target by 5 hours"
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              color: 'var(--m3-on-surface)',
            }}
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Preset Chips */}
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-semibold px-1"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            Quick presets
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PRESETS.map((p) => {
              const active = numericDraft === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 8);
                    setDraft(String(p));
                  }}
                  className="h-10 rounded-[16px] text-[13px] font-bold tabular-nums-expressive press-scale transition-colors"
                  style={{
                    backgroundColor: active
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-high)',
                    color: active
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface)',
                  }}
                >
                  {p}h
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </PhoneBottomSheet>
  );
}
