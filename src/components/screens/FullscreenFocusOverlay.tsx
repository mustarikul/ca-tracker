import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Lock,
  LockOpen,
  Minimize2,
  Moon,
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
import {getOverlayContainer} from '../../utils/portal';
import {
  formatSystemShortDate,
  formatSystemTime,
  getSystemIs24Hour,
} from '../../utils/timeFormat';

export const STOPWATCH_BLOCK_MS = 15 * 60 * 1000; // 15-minute chronograph block

// Sharp, gritty, exam-tested motivation for CA candidates
const MOTIVATIONAL_QUOTES = [
  'The pass list never asks if you felt motivated. It only asks if you prepared.',
  'Somebody with the exact same syllabus is locking in right now. Do not fall behind.',
  'If you skip the hard chapter today, it will find you on exam morning.',
  'One brutal hour right now saves six months of repeating the same attempt.',
  'Nobody is coming to write this paper for you. Own the desk.',
  'You are one disciplined season away from signing CA after your name.',
  'Distractions feel sweet for ten seconds and taste bitter on result day.',
  'When your brain says "enough," that is the exact rep that separates passing from failing.',
  'Stop negotiating with your excuses. Read the standard. Solve the working.',
  'Future you is watching right now—give them a result to be proud of, not a regret.',
  'Every minute you scroll is a gift to the version of you that has to sit again.',
  'Comfort steals attempts. Focus earns letters.',
  'The examiner rewards cold clarity under pressure. Train for it right here.',
  'You did not come this far into articleship just to quit on a difficult paragraph.',
  'Ten pages of honest effort beat three hours of pretending to study.',
  'Outwork the panic. Turn fear of failing into quiet obsession with mastering.',
  'Result day remembers every night you chose the book over the bed.',
  'Hard questions are not walls—they are the exact filter keeping average effort out.',
  'Close the gap between what you want and what your daily hours prove.',
  'Your name on the pass list will make every silent sacrifice look cheap.',
  'Do not count the hours. Make the hours count until the working feels effortless.',
  'Average effort gets another attempt. Obsessive focus gets Qualified.',
  'You do not need a better mood to start. Start, and your mood will catch up.',
  'Stay locked in until the chapter yields. You are stronger than fatigue.',
];

const QUOTE_INTERVAL_MS = 5 * 60 * 1000;
const ENTER_MS = 340;
const EXIT_MS = 230;

function pickRandomIndex(length: number, exclude: number): number {
  if (length <= 1) return 0;
  let idx = Math.floor(Math.random() * length);
  if (idx === exclude) {
    idx = (idx + 1 + Math.floor(Math.random() * (length - 1))) % length;
  }
  return idx;
}

export interface MorphOriginRect {
  top: number;
  left: number;
  width: number;
  height: number;
  radius?: number;
}

interface FullscreenFocusOverlayProps {
  open: boolean;
  originRect: MorphOriginRect | null;
  getOriginRect?: () => MorphOriginRect | null;
  mode: FocusMode;
  running: boolean;
  displayMs: number;
  elapsedMs: number;
  targetMs: number;
  progressPct: number;
  paperName: string;
  subtitle: string;
  objectives: StudyObjectiveItem[];
  quietMode: boolean;
  dndNeedsAccess: boolean;
  onRequestDndAccess: () => void;
  showOverLockScreen: boolean;
  onToggleLockScreen: () => void;
  onToggleQuietMode: () => void;
  onStartPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  onRequestExit: () => void;
}

function computeOriginTransform(rect: MorphOriginRect | null): string {
  if (typeof window === 'undefined' || !rect) {
    return 'translate3d(0px, 28px, 0px) scale(0.92)';
  }
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const originCx = rect.left + rect.width / 2;
  const originCy = rect.top + rect.height / 2;
  const dx = Math.round(originCx - vw / 2);
  const dy = Math.round(originCy - vh / 2);
  const scale = Math.max(0.76, Math.min(0.94, Math.min(rect.width / vw, rect.height / vh) * 1.15));
  return `translate3d(${dx}px, ${dy}px, 0px) scale(${scale.toFixed(3)})`;
}

export function FullscreenFocusOverlay({
  open,
  originRect,
  getOriginRect,
  mode,
  running,
  displayMs,
  elapsedMs,
  targetMs,
  progressPct,
  paperName,
  subtitle,
  objectives,
  quietMode,
  dndNeedsAccess,
  onRequestDndAccess,
  showOverLockScreen,
  onToggleLockScreen,
  onToggleQuietMode,
  onStartPause,
  onReset,
  onFinish,
  onRequestExit,
}: FullscreenFocusOverlayProps) {
  const [phase, setPhase] = useState<'closed' | 'entering' | 'open' | 'exiting'>('closed');
  const [surfaceTransform, setSurfaceTransform] = useState<string>(
    'translate3d(0px, 28px, 0px) scale(0.92)'
  );
  const [quoteIdx, setQuoteIdx] = useState(() =>
    Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)
  );
  const [quoteVisible, setQuoteVisible] = useState(true);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [prefer24h, setPrefer24h] = useState<boolean | undefined>(() => getSystemIs24Hour());

  const exitTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const quoteSwapTimerRef = useRef<number | null>(null);
  const quoteStartRef = useRef<number>(Date.now());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (exitTimerRef.current) window.clearTimeout(exitTimerRef.current);
      if (enterTimerRef.current) window.clearTimeout(enterTimerRef.current);
      if (quoteSwapTimerRef.current) window.clearTimeout(quoteSwapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const syncFormat = (ev?: Event) => {
      const detail = (ev as CustomEvent<{is24Hour?: boolean}> | undefined)?.detail;
      if (typeof detail?.is24Hour === 'boolean') {
        setPrefer24h(detail.is24Hour);
      } else {
        setPrefer24h(getSystemIs24Hour());
      }
    };
    window.addEventListener('catracker-system-format', syncFormat);
    window.addEventListener('focus', syncFormat);
    return () => {
      window.removeEventListener('catracker-system-format', syncFormat);
      window.removeEventListener('focus', syncFormat);
    };
  }, []);

  // Silky GPU-composited transform + opacity transition (zero clip-path repaint thrash)
  useEffect(() => {
    if (open) {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setPrefer24h(getSystemIs24Hour());
      setNowTick(Date.now());
      setSurfaceTransform(computeOriginTransform(originRect ?? getOriginRect?.() ?? null));
      setPhase('entering');

      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          if (!mountedRef.current) return;
          setSurfaceTransform('translate3d(0px, 0px, 0px) scale(1)');
          setPhase('open');
        });
        enterTimerRef.current = raf2;
      });
      return () => cancelAnimationFrame(raf1);
    }

    if (phase === 'open' || phase === 'entering') {
      setPhase('exiting');
      setSurfaceTransform(computeOriginTransform(getOriginRect?.() ?? originRect));
      exitTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setPhase('closed');
        }
      }, EXIT_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleClose = useCallback(() => {
    triggerHaptic('tap', 8);
    onRequestExit();
  }, [onRequestExit]);

  useBackHandler(open && phase !== 'closed', handleClose);

  const swapQuote = useCallback((withHaptic: boolean) => {
    if (withHaptic) triggerHaptic('tap', 8);
    setQuoteVisible(false);
    if (quoteSwapTimerRef.current) window.clearTimeout(quoteSwapTimerRef.current);
    quoteSwapTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setQuoteIdx((prev) => pickRandomIndex(MOTIVATIONAL_QUOTES.length, prev));
      quoteStartRef.current = Date.now();
      setQuoteVisible(true);
    }, 190);
  }, []);

  useEffect(() => {
    if (!open) return;
    quoteStartRef.current = Date.now();
    setQuoteVisible(true);
    const id = window.setInterval(() => {
      setNowTick(Date.now());
      if (Date.now() - quoteStartRef.current >= QUOTE_INTERVAL_MS) {
        swapQuote(false);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, swapQuote]);

  const nowDate = useMemo(() => new Date(nowTick), [Math.floor(nowTick / 15000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const currentClockLabel = useMemo(
    () => formatSystemTime(nowDate, prefer24h),
    [nowDate, prefer24h]
  );
  const currentDateLabel = useMemo(() => formatSystemShortDate(nowDate), [nowDate]);

  const etaLabel = useMemo(() => {
    if (mode !== 'deepWork' || !running || displayMs <= 0) return null;
    return formatSystemTime(new Date(nowTick + displayMs), prefer24h);
  }, [mode, running, displayMs, nowTick, prefer24h]);

  if (phase === 'closed') return null;

  const isCountdown = mode === 'deepWork';
  const modeTitle = isCountdown ? 'Deep Flow' : 'Stopwatch';
  const isExpanded = phase === 'open';
  const isExiting = phase === 'exiting';

  // Responsive SVG dial coordinates inside a fixed 286x286 viewBox
  const viewSize = 286;
  const strokeWidth = 15;
  const radius = (viewSize - strokeWidth * 2) / 2;
  const center = viewSize / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const dashOffset = circumference * (1 - clampedPct / 100);

  const tipAngleRad = ((clampedPct / 100) * 360 - 90) * (Math.PI / 180);
  const tipX = center + radius * Math.cos(tipAngleRad);
  const tipY = center + radius * Math.sin(tipAngleRad);

  const completedBlocks = Math.floor(elapsedMs / STOPWATCH_BLOCK_MS);
  const currentBlockNumber = completedBlocks + 1;
  const minutesInCurrentBlock = Math.floor((elapsedMs % STOPWATCH_BLOCK_MS) / 60000);
  const accentVar = isCountdown ? 'var(--m3-primary)' : 'var(--m3-tertiary)';
  const accentContainerVar = isCountdown
    ? 'var(--m3-primary-container)'
    : 'var(--m3-tertiary-container)';
  const onAccentContainerVar = isCountdown
    ? 'var(--m3-on-primary-container)'
    : 'var(--m3-on-tertiary-container)';

  const container = getOverlayContainer();
  if (!container) return null;

  return createPortal(
    <div
      className={`${
        container.isContained ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 h-[100dvh] w-screen'
      } z-[90] overflow-hidden select-none`}
      role="dialog"
      aria-modal="true"
      aria-label="Full screen focus mode"
      style={{
        pointerEvents: isExiting ? 'none' : 'auto',
      }}
    >
      {/* Pure opacity-only backdrop scrim (GPU fast) */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundColor: 'var(--m3-surface-container-lowest)',
          opacity: isExpanded ? 1 : 0,
          transition: isExiting
            ? `opacity ${EXIT_MS}ms cubic-bezier(0.4, 0, 1, 1)`
            : `opacity 240ms cubic-bezier(0.2, 0, 0, 1)`,
        }}
      />

      {/* Full-screen cohesive M3 Expressive surface matching the rest of the app */}
      <div
        className="relative z-10 h-full w-full overflow-hidden flex flex-col"
        style={{
          transform: surfaceTransform,
          opacity: isExpanded ? 1 : 0,
          borderRadius: isExpanded ? '0px' : '32px',
          backgroundColor: 'var(--m3-surface)',
          color: 'var(--m3-on-surface)',
          transition: isExiting
            ? `transform ${EXIT_MS}ms cubic-bezier(0.3, 0, 0.8, 0.15), opacity ${EXIT_MS}ms ease, border-radius ${EXIT_MS}ms ease`
            : `transform ${ENTER_MS}ms cubic-bezier(0.2, 0, 0, 1), opacity 240ms ease, border-radius ${ENTER_MS}ms cubic-bezier(0.2, 0, 0, 1)`,
          willChange: 'transform, opacity',
        }}
      >
        {/* Warm expressive ambient tonal aura */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 left-1/2 w-[140vw] max-w-[680px] h-[52%] -translate-x-1/2 ${
            isExpanded && running ? 'animate-m3-aura' : ''
          }`}
          style={{
            opacity: running ? (quietMode ? 0.24 : 0.42) : quietMode ? 0.14 : 0.24,
            background: `radial-gradient(closest-side, ${accentContainerVar} 0%, transparent 100%)`,
            transition: 'opacity 600ms ease',
          }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-24 left-1/2 w-[130vw] max-w-[620px] h-[46%] -translate-x-1/2 ${
            isExpanded && running ? 'animate-m3-aura-alt' : ''
          }`}
          style={{
            opacity: running ? 0.28 : 0.16,
            background:
              'radial-gradient(closest-side, var(--m3-secondary-container) 0%, transparent 100%)',
            transition: 'opacity 600ms ease',
          }}
        />

        {/* Flexible edge-to-edge layout */}
        <div
          className="relative z-10 flex-1 min-h-0 w-full flex flex-col justify-between gap-[clamp(10px,1.7dvh,22px)] overflow-hidden"
          style={{
            paddingLeft: 'max(env(safe-area-inset-left, 0px), clamp(18px, 5vw, 32px))',
            paddingRight: 'max(env(safe-area-inset-right, 0px), clamp(18px, 5vw, 32px))',
            paddingTop: 'max(env(safe-area-inset-top, 0px), clamp(16px, 2.8dvh, 32px))',
            paddingBottom: 'max(env(safe-area-inset-bottom, 0px), clamp(16px, 2.8dvh, 32px))',
          }}
        >
          {/* Top chrome: mode label + system clock + exit */}
          <div className="flex items-center justify-between gap-2 shrink-0 w-full">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-9 px-3.5 rounded-full text-[12px] font-bold inline-flex items-center gap-2 shrink-0"
                style={{
                  backgroundColor: accentContainerVar,
                  color: onAccentContainerVar,
                }}
              >
                <span
                  className={`w-2 h-2 rounded-full ${running ? 'animate-pulse' : 'opacity-45'}`}
                  style={{backgroundColor: accentVar}}
                />
                {modeTitle}
              </span>
              {quietMode && (
                <span
                  className="w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--m3-secondary-container)',
                    color: 'var(--m3-on-secondary-container)',
                  }}
                  title="Quiet mode armed"
                >
                  <Moon className="w-4 h-4" />
                </span>
              )}
            </div>

            <div className="text-center hidden min-[340px]:block">
              <div className="text-[14px] font-bold font-display leading-none tabular-nums-expressive">
                {currentClockLabel}
              </div>
              <div
                className="text-[10px] font-medium mt-0.5"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {currentDateLabel}
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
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

          {/* Center expressive hero stage */}
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-[clamp(12px,2vh,22px)] overflow-hidden">
            {/* Paper title card */}
            <div className="space-y-0.5 max-w-[340px] shrink-0 px-2">
              <div className="text-[clamp(17px,2.5vh,22px)] font-extrabold font-display tracking-tight leading-snug line-clamp-2 text-balance">
                {paperName}
              </div>
              <div
                className="text-[12px] font-medium truncate"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {subtitle}
              </div>
            </div>

            {/* Expressive Rounded Hero Timer Card with Thick Juicy Progress Ring */}
            <div
              className="w-full max-w-[340px] rounded-[36px] p-[clamp(18px,3vh,26px)] flex flex-col items-center justify-center shrink-0 shadow-xs"
              style={{
                backgroundColor: 'var(--m3-surface-container-low)',
              }}
            >
              <div
                className="relative flex items-center justify-center aspect-square"
                style={{width: 'clamp(192px, 31vh, 258px)'}}
              >
                {running && isExpanded && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-2 rounded-full animate-m3-halo"
                    style={{
                      boxShadow: `inset 0 0 0 2px ${accentVar}`,
                      opacity: 0.25,
                    }}
                  />
                )}

                <svg
                  viewBox={`0 0 ${viewSize} ${viewSize}`}
                  className="w-full h-full overflow-visible"
                  aria-hidden="true"
                >
                  {/* Soft filled inner tonal disc matching app cards */}
                  <circle
                    cx={center}
                    cy={center}
                    r={radius - 16}
                    fill="var(--m3-surface-container)"
                  />

                  {/* Thick Material 3 Expressive rounded track */}
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke="var(--m3-surface-container-highest)"
                    strokeWidth={15}
                  />

                  {/* Bold rounded progress arc */}
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={accentVar}
                    strokeWidth={15}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    transform={`rotate(-90 ${center} ${center})`}
                    style={{
                      transition: 'stroke-dashoffset 220ms cubic-bezier(0.2, 0, 0, 1)',
                    }}
                  />

                  {/* Expressive endpoint pill dot */}
                  {clampedPct > 0.8 && (
                    <circle
                      cx={tipX}
                      cy={tipY}
                      r={4.5}
                      fill={isCountdown ? 'var(--m3-on-primary)' : 'var(--m3-on-tertiary)'}
                    />
                  )}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                  <span
                    className="text-[12px] font-semibold mb-1"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {running
                      ? isCountdown
                        ? 'Remaining'
                        : 'Elapsed'
                      : elapsedMs > 0
                      ? 'Paused'
                      : 'Ready'}
                  </span>

                  <span
                    className="text-[clamp(38px,6.4vh,56px)] font-extrabold font-display tracking-tight leading-none tabular-nums-expressive"
                    style={{color: 'var(--m3-on-surface)'}}
                  >
                    {formatClock(displayMs)}
                  </span>

                  <span
                    className="mt-2.5 px-3 py-1 rounded-full text-[11px] font-bold tabular-nums-expressive"
                    style={{
                      backgroundColor: accentContainerVar,
                      color: onAccentContainerVar,
                    }}
                  >
                    {isCountdown
                      ? etaLabel
                        ? `${Math.round(clampedPct)}% · Finishes ${etaLabel}`
                        : `${Math.round(clampedPct)}% · ${Math.round(targetMs / 60000)}m session`
                      : `Block ${currentBlockNumber} · ${minutesInCurrentBlock}/15m`}
                  </span>

                  {!isCountdown && completedBlocks > 0 && (
                    <div
                      className="flex items-center gap-1 mt-2"
                      aria-label={`${completedBlocks} completed 15-minute blocks`}
                    >
                      {Array.from({length: Math.min(8, completedBlocks)}).map((_, idx) => (
                        <span
                          key={idx}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{backgroundColor: accentVar}}
                        />
                      ))}
                      {completedBlocks > 8 && (
                        <span
                          className="text-[10px] font-bold tabular-nums-expressive"
                          style={{color: accentVar}}
                        >
                          +{completedBlocks - 8}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {objectives.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 max-w-[340px] shrink-0">
                {objectives.slice(0, 2).map((obj) => (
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
                {objectives.length > 2 && (
                  <span
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--m3-surface-container-high)',
                      color: 'var(--m3-on-surface)',
                    }}
                  >
                    +{objectives.length - 2}
                  </span>
                )}
              </div>
            )}

            {/* Focus Thought card */}
            <button
              type="button"
              onClick={() => swapQuote(true)}
              className="w-full max-w-[340px] rounded-[24px] px-4 py-[clamp(10px,1.5vh,14px)] space-y-1 text-left press-scale shrink-0"
              style={{
                backgroundColor: 'var(--m3-surface-container-low)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold"
                  style={{color: accentVar}}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Focus thought
                </span>
                <Shuffle className="w-3.5 h-3.5 opacity-45 shrink-0" />
              </div>
              <p
                className="text-[clamp(12.5px,1.8vh,14px)] font-semibold leading-snug font-display line-clamp-3"
                style={{
                  opacity: quoteVisible ? 1 : 0,
                  transform: quoteVisible ? 'translateY(0px)' : 'translateY(4px)',
                  transition: 'opacity 200ms ease, transform 240ms cubic-bezier(0.2, 0, 0, 1)',
                }}
              >
                “{MOTIVATIONAL_QUOTES[quoteIdx]}”
              </p>
            </button>
          </div>

          {/* Bottom M3 Expressive control dock */}
          <div className="space-y-2.5 flex flex-col items-center shrink-0">
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onReset}
                className="w-12 h-12 rounded-full flex items-center justify-center press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={onStartPause}
                className={`h-14 px-9 text-[15px] font-extrabold font-display flex items-center gap-2 press-scale shadow-md transition-all duration-300 ${
                  running ? 'rounded-[22px]' : 'rounded-full'
                }`}
                style={{
                  backgroundColor: running
                    ? 'var(--m3-tertiary)'
                    : isCountdown
                    ? 'var(--m3-primary)'
                    : 'var(--m3-tertiary)',
                  color: running ? 'var(--m3-on-tertiary)' : 'var(--m3-on-primary)',
                  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
                }}
              >
                {running ? (
                  <>
                    <Pause className="w-5 h-5 fill-current" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5 fill-current" /> {elapsedMs > 0 ? 'Resume' : 'Start'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onFinish}
                disabled={elapsedMs < 1000 && !running}
                className="h-12 px-4 rounded-full text-[12.5px] font-bold flex items-center gap-1.5 press-scale disabled:opacity-40"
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

            <div className="flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onToggleQuietMode}
                className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 press-scale transition-colors"
                style={{
                  backgroundColor: quietMode
                    ? 'var(--m3-primary-container)'
                    : 'var(--m3-surface-container-high)',
                  color: quietMode
                    ? 'var(--m3-on-primary-container)'
                    : 'var(--m3-on-surface-variant)',
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                {quietMode ? 'Quiet mode on' : 'Quiet mode'}
              </button>

              <button
                type="button"
                onClick={onToggleLockScreen}
                className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 press-scale transition-colors"
                style={{
                  backgroundColor: showOverLockScreen
                    ? 'var(--m3-secondary-container)'
                    : 'var(--m3-surface-container-high)',
                  color: showOverLockScreen
                    ? 'var(--m3-on-secondary-container)'
                    : 'var(--m3-on-surface-variant)',
                }}
              >
                {showOverLockScreen ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <LockOpen className="w-3.5 h-3.5" />
                )}
                {showOverLockScreen ? 'Above lock screen' : 'Lock screen off'}
              </button>
            </div>

            {quietMode && dndNeedsAccess && (
              <button
                type="button"
                onClick={onRequestDndAccess}
                className="text-[11px] font-bold underline underline-offset-2 opacity-80 hover:opacity-100 press-scale"
                style={{color: 'var(--m3-primary)'}}
              >
                Allow DND access once so Quiet mode silences Android
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    container.target
  );
}
