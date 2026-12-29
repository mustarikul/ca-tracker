import {useMemo} from 'react';
import {CheckCircle2, Sparkles, Volume2} from 'lucide-react';
import {triggerHaptic} from '../../utils/haptics';
import {useBackHandler} from '../../utils/backStack';
import {playGentleCompletionChime} from '../../utils/sound';

const CONGRATS_HEADLINES = [
  'Deep work banked.',
  'Earned, not wished for.',
  'That session counted.',
  'Locked in. Finished strong.',
  'One step closer to CA.',
];

const CONGRATS_SUBLINES = [
  'Most people stop halfway. You stayed until the final second.',
  'Every uninterrupted block builds the calm you will carry into the exam hall.',
  'Step back, breathe deeply, and check off what you mastered.',
  'Silent discipline is the rarest edge in ICAB. You just used it.',
  'Take a sip of water and log your progress while it is fresh.',
];

const PETALS = [
  {x: '-78px', y: '-82px', rot: '-38deg', delay: '40ms', color: 'var(--m3-primary)'},
  {x: '74px', y: '-88px', rot: '46deg', delay: '90ms', color: 'var(--m3-tertiary)'},
  {x: '-96px', y: '-26px', rot: '-64deg', delay: '140ms', color: 'var(--m3-success)'},
  {x: '94px', y: '-34px', rot: '58deg', delay: '120ms', color: 'var(--m3-primary)'},
  {x: '-38px', y: '-104px', rot: '-20deg', delay: '70ms', color: 'var(--m3-secondary)'},
  {x: '42px', y: '-102px', rot: '26deg', delay: '160ms', color: 'var(--m3-success)'},
];

interface SessionCompleteModalProps {
  open: boolean;
  minutes: number;
  paperName: string;
  onReviewAndSave: () => void;
  onDismiss: () => void;
}

export function SessionCompleteModal({
  open,
  minutes,
  paperName,
  onReviewAndSave,
  onDismiss,
}: SessionCompleteModalProps) {
  const copy = useMemo(() => {
    const idx = Math.floor(Math.random() * CONGRATS_HEADLINES.length);
    return {
      headline: CONGRATS_HEADLINES[idx],
      subline: CONGRATS_SUBLINES[idx],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useBackHandler(open, onDismiss);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[92] flex items-center justify-center p-5 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Deep Flow session complete"
    >
      <div
        className="relative w-full max-w-[368px] rounded-[36px] px-6 pt-8 pb-6 text-center space-y-5 shadow-[0_28px_64px_-16px_rgba(0,0,0,0.48)] animate-m3-pop overflow-hidden"
        style={{
          backgroundColor: 'var(--m3-surface-container-low)',
          color: 'var(--m3-on-surface)',
        }}
      >
        {/* Soft tonal top bloom */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[320px] h-[220px] rounded-full opacity-35"
          style={{
            background: 'radial-gradient(circle, var(--m3-primary-container) 0%, transparent 72%)',
          }}
        />

        {/* Expressive celebratory badge + gentle floating petals */}
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          {PETALS.map((p, idx) => (
            <span
              key={idx}
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 w-2.5 h-2.5 rounded-[4px] animate-m3-petal pointer-events-none"
              style={
                {
                  backgroundColor: p.color,
                  animationDelay: p.delay,
                  '--petal-x': p.x,
                  '--petal-y': p.y,
                  '--petal-rot': p.rot,
                } as React.CSSProperties
              }
            />
          ))}

          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 animate-m3-halo"
            style={{borderColor: 'var(--m3-primary)'}}
          />

          <div
            className="relative w-20 h-20 rounded-[28px] flex items-center justify-center animate-m3-celebrate shadow-md"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <CheckCircle2 className="w-10 h-10" strokeWidth={2.2} />
          </div>
        </div>

        {/* Congratulatory headline + duration chip */}
        <div className="relative space-y-2">
          <div className="flex items-center justify-center gap-2">
            <span
              className="h-7 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5"
              style={{
                backgroundColor: 'var(--m3-success-container)',
                color: 'var(--m3-on-success-container)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Deep Flow · {minutes}m complete
            </span>
          </div>

          <h2 className="text-[26px] font-extrabold font-display tracking-tight leading-tight">
            {copy.headline}
          </h2>

          <p
            className="text-[13px] font-semibold truncate px-2"
            style={{color: 'var(--m3-primary)'}}
          >
            {paperName}
          </p>

          <p
            className="text-[12.5px] leading-relaxed px-2"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {copy.subline}
          </p>
        </div>

        {/* Actions */}
        <div className="relative flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('confirm', 12);
              onReviewAndSave();
            }}
            className="w-full h-12 rounded-full text-[14px] font-extrabold font-display press-scale flex items-center justify-center gap-2 shadow-sm"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            Review objectives & save
          </button>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                playGentleCompletionChime();
              }}
              className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 press-scale"
              style={{
                backgroundColor: 'var(--m3-surface-container-highest)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              <Volume2 className="w-3.5 h-3.5" />
              Replay chime
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                onDismiss();
              }}
              className="h-9 px-4 rounded-full text-[11.5px] font-bold press-scale"
              style={{
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
