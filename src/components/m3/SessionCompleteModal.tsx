import {useMemo} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Check, Clock, ListChecks, Volume2, X} from 'lucide-react';
import {triggerHaptic} from '../../utils/haptics';
import {useBackHandler} from '../../utils/backStack';
import {getOverlayContainer} from '../../utils/portal';
import {playGentleCompletionChime} from '../../utils/sound';
import {formatSystemTime, getSystemIs24Hour} from '../../utils/timeFormat';
import {AnimatedScallopShape} from './M3Controls';

const COMPLETION_LINES = [
  {
    title: 'Session complete.',
    note: 'Clean, focused work. Log it while the momentum is fresh.',
  },
  {
    title: 'Well held.',
    note: 'You stayed to the final second. Take a breath before your next block.',
  },
  {
    title: 'Deep work banked.',
    note: 'Quiet hours like this are what decide exam day.',
  },
  {
    title: 'Finished strong.',
    note: 'Step back, stretch for a minute, and capture what you completed.',
  },
];

interface SessionCompleteModalProps {
  open: boolean;
  minutes: number;
  paperName: string;
  objectivesCount?: number;
  onReviewAndSave: () => void;
  onDismiss: () => void;
}

export function SessionCompleteModal({
  open,
  minutes,
  paperName,
  objectivesCount = 0,
  onReviewAndSave,
  onDismiss,
}: SessionCompleteModalProps) {
  const {copy, finishedAtLabel} = useMemo(() => {
    const idx = Math.floor(Math.random() * COMPLETION_LINES.length);
    return {
      copy: COMPLETION_LINES[idx],
      finishedAtLabel: formatSystemTime(new Date(), getSystemIs24Hour()),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useBackHandler(open, onDismiss);

  if (!open) return null;

  const container = getOverlayContainer();
  if (!container) return null;

  return createPortal(
    <div
      className={`${
        container.isContained ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 h-[100dvh] w-screen'
      } z-[100] overflow-hidden select-none flex flex-col justify-between`}
      role="dialog"
      aria-modal="true"
      aria-label="Deep Flow session complete"
      style={{
        backgroundColor: 'var(--m3-surface-container-lowest)',
        color: 'var(--m3-on-surface)',
        paddingLeft: 'max(env(safe-area-inset-left, 0px), clamp(20px, 5vw, 32px))',
        paddingRight: 'max(env(safe-area-inset-right, 0px), clamp(20px, 5vw, 32px))',
        paddingTop: 'max(env(safe-area-inset-top, 0px), clamp(18px, 3dvh, 34px))',
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), clamp(18px, 3dvh, 34px))',
      }}
    >
      {/* Calm tonal ambient wash (subtle, refined, zero clutter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[140vw] max-w-[660px] h-[52%] opacity-45"
        style={{
          background:
            'radial-gradient(closest-side, var(--m3-success-container) 0%, transparent 100%)',
        }}
      />

      {/* Top minimal chrome */}
      <div className="relative z-10 flex items-center justify-between gap-3 shrink-0">
        <span
          className="h-8 px-3 rounded-full text-[11px] font-bold tracking-[0.04em] inline-flex items-center gap-1.5"
          style={{
            backgroundColor: 'var(--m3-success-container)',
            color: 'var(--m3-on-success-container)',
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{backgroundColor: 'var(--m3-success)'}}
          />
          Deep Flow complete
        </span>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap', 8);
            onDismiss();
          }}
          className="w-9 h-9 rounded-full flex items-center justify-center press-scale shrink-0"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
            color: 'var(--m3-on-surface)',
          }}
          aria-label="Dismiss completion screen"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sculptural centerpiece */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-[clamp(14px,2.4dvh,24px)] overflow-hidden py-2">
        <div className="animate-m3-celebrate shrink-0">
          <AnimatedScallopShape
            progressPct={100}
            size={148}
            fill="var(--m3-success-container)"
            accent="var(--m3-success)"
            active
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center shadow-sm"
              style={{
                backgroundColor: 'var(--m3-success)',
                color: 'var(--m3-on-success)',
              }}
            >
              <Check className="w-8 h-8 stroke-[2.8]" />
            </div>
          </AnimatedScallopShape>
        </div>

        <div className="space-y-1.5 max-w-[320px] shrink-0">
          <h2 className="text-[clamp(26px,4dvh,34px)] font-extrabold font-display tracking-tight leading-none">
            {copy.title}
          </h2>
          <p
            className="text-[13.5px] font-bold leading-snug line-clamp-2 text-balance"
            style={{color: 'var(--m3-primary)'}}
          >
            {paperName}
          </p>
          <p
            className="text-[12.5px] leading-relaxed text-balance"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {copy.note}
          </p>
        </div>

        {/* Grouped tonal M3 summary strip */}
        <div className="w-full max-w-[348px] grid grid-cols-3 gap-[3px] shrink-0">
          <div
            className="rounded-l-[22px] rounded-r-[10px] px-2.5 py-3 flex flex-col items-center gap-1"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <Clock
              className="w-3.5 h-3.5 opacity-70"
              style={{color: 'var(--m3-success)'}}
            />
            <span className="text-[16px] font-extrabold font-display leading-none tabular-nums-expressive">
              {minutes}m
            </span>
            <span
              className="text-[10px] font-semibold"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Focused
            </span>
          </div>

          <div
            className="rounded-[10px] px-2.5 py-3 flex flex-col items-center gap-1"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <Check
              className="w-3.5 h-3.5 opacity-70"
              style={{color: 'var(--m3-primary)'}}
            />
            <span className="text-[15px] font-extrabold font-display leading-none tabular-nums-expressive whitespace-nowrap">
              {finishedAtLabel}
            </span>
            <span
              className="text-[10px] font-semibold"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Finished
            </span>
          </div>

          <div
            className="rounded-r-[22px] rounded-l-[10px] px-2.5 py-3 flex flex-col items-center gap-1"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <ListChecks
              className="w-3.5 h-3.5 opacity-70"
              style={{color: 'var(--m3-tertiary)'}}
            />
            <span className="text-[16px] font-extrabold font-display leading-none tabular-nums-expressive">
              {objectivesCount > 0 ? objectivesCount : '—'}
            </span>
            <span
              className="text-[10px] font-semibold"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              {objectivesCount === 1 ? 'Objective' : 'Objectives'}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom tactile dock */}
      <div className="relative z-10 w-full max-w-[360px] mx-auto space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('confirm', 12);
            onReviewAndSave();
          }}
          className="w-full h-[54px] rounded-full text-[14.5px] font-extrabold font-display flex items-center justify-center gap-2 press-scale shadow-md"
          style={{
            backgroundColor: 'var(--m3-primary)',
            color: 'var(--m3-on-primary)',
          }}
        >
          {objectivesCount > 0 ? 'Review objectives & save' : 'Log this session'}
          <ArrowRight className="w-4.5 h-4.5" />
        </button>

        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              playGentleCompletionChime();
            }}
            className="h-10 px-4 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface)',
            }}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Play chime
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              onDismiss();
            }}
            className="h-10 px-4 rounded-full text-[12px] font-bold press-scale"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            Later
          </button>
        </div>
      </div>
    </div>,
    container.target
  );
}
