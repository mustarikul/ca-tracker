import {useEffect, useMemo, useRef, useState} from 'react';
import {
  BellOff,
  Lock,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {FocusMode, StudyObjectiveItem} from '../../types/icab';
import {formatClock} from '../../utils/calculations';
import {triggerHaptic} from '../../utils/haptics';
import {useBackHandler} from '../../utils/backStack';

const MOTIVATIONAL_QUOTES = [
  'Quiet hours today buy you calm mornings in the exam hall.',
  'Depth beats speed. Understand one standard properly right now.',
  'Every page you finish is one less chapter standing between you and CA.',
  'You do not need to finish the whole syllabus tonight — just this block.',
  'Discipline feels heavy for ten minutes, then turns into momentum.',
  'Strong professionals are built in ordinary, distraction-free hours.',
  'Read like an examiner. Write like someone who has solved it twice.',
  'Your future self will quietly thank you for keeping the phone down.',
  'Small consistent sessions compound faster than last-minute panic.',
  'Treat this session as sacred. Nothing outside this page is urgent.',
  'Clarity arrives to the mind that stays long enough with a hard concept.',
  'Progress is invisible for days, then suddenly unmistakable in mocks.',
  'Keep your posture relaxed, your breathing steady, and your pencil moving.',
  'Hard chapters only feel impossible until you meet them a second time.',
  'Focus is a skill you strengthen every time you resist checking a notification.',
  'Master the workings now so exam time belongs to your judgment.',
  'One solved past question is worth three hours of passive highlighting.',
  'You have already survived harder days than this study block.',
  'Stay patient with complex rules — repetition makes them second nature.',
  'No shortcuts exist in ICAB, only honest effort stacked day after day.',
  'Let the clock hold your schedule so your mind can hold the concept.',
  'Right now, the highest-value place on earth is right here in your chair.',
  'Finish this block cleanly, then enjoy your break guilt-free.',
  'Consistency is quieter than ambition, and infinitely stronger.',
];

const QUOTE_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

function pickRandomIndex(length: number, exclude: number): number {
  if (length <= 1) return 0;
  let idx = Math.floor(Math.random() * length);
  if (idx === exclude) {
    idx = (idx + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return idx;
}

interface FullscreenFocusOverlayProps {
  open: boolean;
  mode: FocusMode;
  running: boolean;
  displayMs: number;
  elapsedMs: number;
  progressPct: number;
  paperName: string;
  subtitle: string;
  objectives: StudyObjectiveItem[];
  dndActive: boolean;
  showOverLockScreen: boolean;
  onToggleLockScreen: () => void;
  onToggleDnd: () => void;
  onStartPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  onExit: () => void;
}

export function FullscreenFocusOverlay({
  open,
  mode,
  running,
  displayMs,
  elapsedMs,
  progressPct,
  paperName,
  subtitle,
  objectives,
  dndActive,
  showOverLockScreen,
  onToggleLockScreen,
  onToggleDnd,
  onStartPause,
  onReset,
  onFinish,
  onExit,
}: FullscreenFocusOverlayProps) {
  const [quoteIdx, setQuoteIdx] = useState(() =>
    Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)
  );
  const [quoteProgress, setQuoteProgress] = useState(0);
  const quoteStartRef = useRef<number>(Date.now());

  useBackHandler(open, onExit);

  const shuffleQuote = () => {
    triggerHaptic('tap', 8);
    setQuoteIdx((prev) => pickRandomIndex(MOTIVATIONAL_QUOTES.length, prev));
    quoteStartRef.current = Date.now();
    setQuoteProgress(0);
  };

  // Rotate motivational quote randomly every 5 minutes while fullscreen is open
  useEffect(() => {
    if (!open) return;
    quoteStartRef.current = Date.now();
    setQuoteProgress(0);
    const interval = setInterval(() => {
      const elapsed = Date.now() - quoteStartRef.current;
      if (elapsed >= QUOTE_INTERVAL_MS) {
        setQuoteIdx((prev) => pickRandomIndex(MOTIVATIONAL_QUOTES.length, prev));
        quoteStartRef.current = Date.now();
        setQuoteProgress(0);
      } else {
        setQuoteProgress((elapsed / QUOTE_INTERVAL_MS) * 100);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [open]);

  const currentClockLabel = useMemo(() => {
    const d = new Date();
    return d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(displayMs / 10000)]);

  if (!open) return null;

  const isCountdown = mode === 'deepWork';
  const modeTitle = isCountdown ? 'Deep Flow' : 'Stopwatch';
  const ringSize = 278;
  const stroke = 10;
  const radius = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const dashOffset = circumference * (1 - clampedPct / 100);

  return (
    <div
      className="fixed inset-0 z-[85] flex flex-col justify-between overflow-hidden select-none px-6 py-7 transition-colors duration-500"
      style={{
        backgroundColor: 'var(--m3-surface-container-lowest)',
        color: 'var(--m3-on-surface)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Full screen focus mode"
    >
      {/* Atmospheric ambient breathing aura */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full blur-3xl transition-all duration-1000 ${
          running ? 'opacity-30 scale-105' : 'opacity-15 scale-95'
        }`}
        style={{
          background: isCountdown
            ? 'radial-gradient(circle, var(--m3-primary) 0%, transparent 70%)'
            : 'radial-gradient(circle, var(--m3-tertiary) 0%, transparent 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 left-1/2 -translate-x-1/2 w-[460px] h-[360px] rounded-full blur-3xl opacity-20"
        style={{
          background: 'radial-gradient(circle, var(--m3-secondary) 0%, transparent 72%)',
        }}
      />

      {/* Top minimal chrome (replaces status bar in immersive mode) */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-8 px-3 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0"
            style={{
              backgroundColor: isCountdown
                ? 'var(--m3-primary-container)'
                : 'var(--m3-tertiary-container)',
              color: isCountdown
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-tertiary-container)',
            }}
          >
            <span
              className={`w-2 h-2 rounded-full ${running ? 'animate-pulse' : 'opacity-50'}`}
              style={{
                backgroundColor: isCountdown ? 'var(--m3-primary)' : 'var(--m3-tertiary)',
              }}
            />
            {modeTitle}
          </span>
          <span
            className="text-[12px] font-semibold tabular-nums-expressive opacity-65"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {currentClockLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap', 8);
            onExit();
          }}
          className="h-9 px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 press-scale shrink-0"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
            color: 'var(--m3-on-surface)',
          }}
          aria-label="Exit full screen focus"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          Exit
        </button>
      </div>

      {/* Center stage: Paper title + orbital clock + rotating motivational card */}
      <div className="relative z-10 flex flex-col items-center text-center gap-6 my-auto">
        <div className="space-y-1 max-w-[340px]">
          <div className="text-[18px] font-extrabold font-display tracking-tight leading-snug">
            {paperName}
          </div>
          <div
            className="text-[12px] font-medium truncate"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {subtitle}
          </div>
        </div>

        {/* Expressive orbital progress ring + monumental digits */}
        <div className="relative flex items-center justify-center" style={{width: ringSize, height: ringSize}}>
          <svg
            width={ringSize}
            height={ringSize}
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke="var(--m3-surface-container-highest)"
              strokeWidth={stroke}
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke={isCountdown ? 'var(--m3-primary)' : 'var(--m3-tertiary)'}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{
                transition: 'stroke-dashoffset 320ms cubic-bezier(0.2, 0.9, 0.2, 1)',
              }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-4">
            <span
              className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-65 mb-2"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              {running ? (isCountdown ? 'Remaining' : 'Elapsed') : elapsedMs > 0 ? 'Paused' : 'Ready'}
            </span>
            <span className="text-[62px] font-extrabold font-display tracking-tight leading-none tabular-nums-expressive">
              {formatClock(displayMs)}
            </span>
            <span
              className="text-[11.5px] font-semibold mt-3 tabular-nums-expressive"
              style={{
                color: isCountdown ? 'var(--m3-primary)' : 'var(--m3-tertiary)',
              }}
            >
              {isCountdown
                ? `${Math.round(clampedPct)}% complete`
                : `Minute ${Math.floor(elapsedMs / 60000) + 1}`}
            </span>
          </div>
        </div>

        {/* Active objective chips (up to 3 compact pills) */}
        {objectives.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5 max-w-[340px]">
            {objectives.slice(0, 3).map((obj) => (
              <span
                key={obj.id}
                className="px-3 py-1 rounded-full text-[11px] font-semibold truncate max-w-[160px]"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface-variant)',
                }}
              >
                {obj.label}
              </span>
            ))}
            {objectives.length > 3 && (
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                +{objectives.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Motivational quote card (randomly rotates every 5 minutes) */}
        <button
          type="button"
          onClick={shuffleQuote}
          className="w-full max-w-[360px] rounded-[26px] px-5 py-4 space-y-2.5 text-left press-scale border"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--m3-surface-container-low) 88%, transparent)',
            borderColor: 'var(--m3-outline-variant)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-[10.5px] font-bold"
              style={{color: 'var(--m3-primary)'}}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Focus thought · rotates every 5m
            </span>
            <Shuffle className="w-3.5 h-3.5 opacity-50 shrink-0" />
          </div>
          <p className="text-[14.5px] font-semibold leading-relaxed font-display">
            “{MOTIVATIONAL_QUOTES[quoteIdx]}”
          </p>
          <div
            className="h-1 w-full rounded-full overflow-hidden"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          >
            <div
              className="h-full rounded-full transition-[width] duration-1000 linear"
              style={{
                width: `${quoteProgress}%`,
                backgroundColor: isCountdown ? 'var(--m3-primary)' : 'var(--m3-tertiary)',
              }}
            />
          </div>
        </button>
      </div>

      {/* Bottom floating controls + quick mode pills */}
      <div className="relative z-10 space-y-4 flex flex-col items-center">
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="w-13 h-13 rounded-full flex items-center justify-center press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface)',
            }}
            aria-label="Reset timer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onStartPause}
            className={`h-16 px-10 text-[16px] font-extrabold font-display flex items-center gap-2.5 press-scale shadow-lg transition-all duration-300 ${
              running ? 'rounded-[24px]' : 'rounded-full'
            }`}
            style={{
              backgroundColor: running
                ? 'var(--m3-tertiary)'
                : isCountdown
                ? 'var(--m3-primary)'
                : 'var(--m3-tertiary)',
              color: running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
            }}
          >
            {running ? (
              <>
                <Pause className="w-6 h-6 fill-current" /> Pause
              </>
            ) : (
              <>
                <Play className="w-6 h-6 fill-current" /> {elapsedMs > 0 ? 'Resume' : 'Start'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onFinish}
            disabled={elapsedMs < 1000 && !running}
            className="h-13 px-5 rounded-full text-[13px] font-bold flex items-center gap-1.5 press-scale disabled:opacity-40"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
            aria-label="Finish and save session"
          >
            <Save className="w-4 h-4" />
            Finish
          </button>
        </div>

        {/* DND + Lock-screen call-style toggles */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onToggleDnd}
            className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 press-scale"
            style={{
              backgroundColor: dndActive
                ? 'var(--m3-primary-container)'
                : 'var(--m3-surface-container-high)',
              color: dndActive
                ? 'var(--m3-on-primary-container)'
                : 'var(--m3-on-surface-variant)',
            }}
          >
            <BellOff className="w-3.5 h-3.5" />
            {dndActive ? 'DND on' : 'DND off'}
          </button>

          <button
            type="button"
            onClick={onToggleLockScreen}
            className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 press-scale"
            style={{
              backgroundColor: showOverLockScreen
                ? 'var(--m3-secondary-container)'
                : 'var(--m3-surface-container-high)',
              color: showOverLockScreen
                ? 'var(--m3-on-secondary-container)'
                : 'var(--m3-on-surface-variant)',
            }}
          >
            <Lock className="w-3.5 h-3.5" />
            {showOverLockScreen ? 'Over lock screen on' : 'Over lock screen off'}
          </button>
        </div>
      </div>
    </div>
  );
}
