import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import {
  formatSystemShortDate,
  formatSystemTime,
  getSystemIs24Hour,
} from '../../utils/timeFormat';

export const STOPWATCH_BLOCK_MS = 15 * 60 * 1000; // 15-minute chronograph block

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
  'Mastery hides inside the paragraph you almost skipped.',
  'A calm mind solves in five minutes what panic misses in twenty.',
];

const QUOTE_INTERVAL_MS = 5 * 60 * 1000;
const MORPH_ENTER_MS = 500;
const MORPH_EXIT_MS = 380;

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
  showOverLockScreen: boolean;
  onToggleLockScreen: () => void;
  onToggleQuietMode: () => void;
  onStartPause: () => void;
  onReset: () => void;
  onFinish: () => void;
  onRequestExit: () => void;
}

function buildClipPath(rect: MorphOriginRect | null): string {
  if (typeof window === 'undefined' || !rect) {
    return 'inset(24% 6% 36% 6% round 34px)';
  }
  const vw = window.innerWidth || 390;
  const vh = window.innerHeight || 844;
  const top = Math.max(0, Math.round(rect.top));
  const left = Math.max(0, Math.round(rect.left));
  const right = Math.max(0, Math.round(vw - (rect.left + rect.width)));
  const bottom = Math.max(0, Math.round(vh - (rect.top + rect.height)));
  const radius = Math.round(rect.radius ?? 32);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`;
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
  showOverLockScreen,
  onToggleLockScreen,
  onToggleQuietMode,
  onStartPause,
  onReset,
  onFinish,
  onRequestExit,
}: FullscreenFocusOverlayProps) {
  const [phase, setPhase] = useState<'closed' | 'entering' | 'open' | 'exiting'>('closed');
  const [activeClip, setActiveClip] = useState<string>(() => buildClipPath(originRect));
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

  // Keep Android 12h/24h preference fresh whenever system updates or user returns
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

  // Orchestrate M3 Expressive morph-in / morph-out lifecycle
  useEffect(() => {
    if (open) {
      if (exitTimerRef.current) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setPrefer24h(getSystemIs24Hour());
      setNowTick(Date.now());
      const startClip = buildClipPath(originRect ?? getOriginRect?.() ?? null);
      setActiveClip(startClip);
      setPhase('entering');

      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          if (!mountedRef.current) return;
          setActiveClip('inset(0px 0px 0px 0px round 0px)');
          setPhase('open');
        });
        enterTimerRef.current = raf2;
      });
      return () => cancelAnimationFrame(raf1);
    }

    if (phase === 'open' || phase === 'entering') {
      const endRect = getOriginRect?.() ?? originRect;
      setPhase('exiting');
      setActiveClip(buildClipPath(endRect));
      exitTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setPhase('closed');
        }
      }, MORPH_EXIT_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleClose = useCallback(() => {
    triggerHaptic('tap', 8);
    onRequestExit();
  }, [onRequestExit]);

  useBackHandler(open && phase !== 'closed', handleClose);

  // Subtle cross-fade quote switcher (no visible interval badge or timer bar)
  const swapQuote = useCallback((withHaptic: boolean) => {
    if (withHaptic) triggerHaptic('tap', 8);
    setQuoteVisible(false);
    if (quoteSwapTimerRef.current) window.clearTimeout(quoteSwapTimerRef.current);
    quoteSwapTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      setQuoteIdx((prev) => pickRandomIndex(MOTIVATIONAL_QUOTES.length, prev));
      quoteStartRef.current = Date.now();
      setQuoteVisible(true);
    }, 220);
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

  // Dial geometry
  const ringSize = 286;
  const stroke = 11;
  const radius = (ringSize - stroke * 2) / 2;
  const center = ringSize / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, progressPct));
  const dashOffset = circumference * (1 - clampedPct / 100);

  // Progress tip bead coordinates (angle starts at -90 deg / 12 o'clock)
  const tipAngleRad = ((clampedPct / 100) * 360 - 90) * (Math.PI / 180);
  const tipX = center + radius * Math.cos(tipAngleRad);
  const tipY = center + radius * Math.sin(tipAngleRad);

  // Stopwatch 15-minute block breakdown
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

  // Dial tick marks: 12 ticks (every 5m on a 60m feel, or 1/3 milestones at 5m/10m/15m on 15m Stopwatch)
  const tickCount = isCountdown ? 12 : 12;
  const milestoneIndices = isCountdown ? new Set([0, 3, 6, 9]) : new Set([0, 4, 8]);

  return (
    <div
      className="fixed inset-0 z-[85] overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Full screen focus mode"
      style={{
        backgroundColor: 'var(--m3-surface-container-lowest)',
        color: 'var(--m3-on-surface)',
        clipPath: activeClip,
        transition: isExiting
          ? `clip-path ${MORPH_EXIT_MS}ms cubic-bezier(0.32, 0, 0.67, 0), opacity 280ms ease`
          : `clip-path ${MORPH_ENTER_MS}ms cubic-bezier(0.22, 1.04, 0.32, 1), opacity 220ms ease`,
        willChange: 'clip-path, opacity',
      }}
    >
      {/* Tonal organic ambient breathing aura */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-28 left-1/2 w-[560px] h-[560px] rounded-full blur-[78px] transition-opacity duration-1000 ${
          running ? 'animate-m3-aura' : ''
        }`}
        style={{
          opacity: running ? (quietMode ? 0.16 : 0.28) : quietMode ? 0.08 : 0.14,
          background: `radial-gradient(circle, ${accentVar} 0%, transparent 68%)`,
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-36 left-1/2 w-[500px] h-[420px] rounded-full blur-[86px] transition-opacity duration-1000 ${
          running ? 'animate-m3-aura-alt' : ''
        }`}
        style={{
          opacity: running ? (quietMode ? 0.12 : 0.22) : 0.08,
          background: 'radial-gradient(circle, var(--m3-secondary) 0%, transparent 72%)',
        }}
      />

      {/* Inner staged layout */}
      <div
        className="relative z-10 h-full w-full flex flex-col justify-between px-6 pt-9 pb-7 max-w-[480px] mx-auto"
        style={{
          opacity: isExpanded ? 1 : 0,
          transform: isExpanded
            ? 'translateY(0px) scale(1)'
            : isExiting
            ? 'translateY(12px) scale(0.95)'
            : 'translateY(18px) scale(0.96)',
          transition: isExiting
            ? 'opacity 180ms ease, transform 240ms cubic-bezier(0.32, 0, 0.67, 0)'
            : 'opacity 340ms ease 90ms, transform 460ms cubic-bezier(0.22, 1.08, 0.32, 1) 70ms',
        }}
      >
        {/* Top bar: mode pill + Exit pill */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-8.5 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-2 shrink-0"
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
                className="w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--m3-secondary-container)',
                  color: 'var(--m3-on-secondary-container)',
                }}
                title="Quiet mode active"
              >
                <Moon className="w-3.5 h-3.5" />
              </span>
            )}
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

        {/* Serene lock-screen style live clock respecting Android 12h/24h */}
        <div className="flex flex-col items-center text-center mt-2">
          <div
            className="text-[28px] font-bold font-display tracking-tight leading-none tabular-nums-expressive"
            style={{color: 'var(--m3-on-surface)'}}
          >
            {currentClockLabel}
          </div>
          <div
            className="text-[11.5px] font-semibold mt-1 opacity-65"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {currentDateLabel}
          </div>
        </div>

        {/* Center stage: Paper title + sculptural orbital dial + Focus thought */}
        <div className="flex flex-col items-center text-center gap-5 my-auto py-2">
          <div className="space-y-1 max-w-[340px]">
            <div className="text-[19px] font-extrabold font-display tracking-tight leading-snug text-balance">
              {paperName}
            </div>
            <div
              className="text-[12px] font-medium truncate opacity-75"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              {subtitle}
            </div>
          </div>

          {/* Expressive orbital chronograph ring */}
          <div
            className="relative flex items-center justify-center"
            style={{width: ringSize, height: ringSize}}
          >
            {/* Subtle breathing halo while actively focusing */}
            {running && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full border-2 animate-m3-halo"
                style={{borderColor: accentVar}}
              />
            )}

            <svg
              width={ringSize}
              height={ringSize}
              className="overflow-visible"
              aria-hidden="true"
            >
              {/* Soft tonal backplate disk */}
              <circle
                cx={center}
                cy={center}
                r={radius - 14}
                fill="var(--m3-surface-container-low)"
                opacity="0.72"
              />

              {/* Radial dial ticks (5m / 10m / 15m accentuated in Stopwatch mode) */}
              {Array.from({length: tickCount}).map((_, idx) => {
                const isMajor = milestoneIndices.has(idx);
                const angleRad = ((idx / tickCount) * 360 - 90) * (Math.PI / 180);
                const outerR = radius + 11;
                const innerR = isMajor ? radius + 3 : radius + 6;
                return (
                  <line
                    key={idx}
                    x1={center + innerR * Math.cos(angleRad)}
                    y1={center + innerR * Math.sin(angleRad)}
                    x2={center + outerR * Math.cos(angleRad)}
                    y2={center + outerR * Math.sin(angleRad)}
                    stroke={isMajor ? accentVar : 'var(--m3-outline-variant)'}
                    strokeWidth={isMajor ? 2.5 : 1.5}
                    strokeLinecap="round"
                    opacity={isMajor ? 0.72 : 0.45}
                  />
                );
              })}

              {/* Base track */}
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke="var(--m3-surface-container-highest)"
                strokeWidth={stroke}
              />

              {/* Active arc */}
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={accentVar}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${center} ${center})`}
                style={{
                  transition: 'stroke-dashoffset 320ms cubic-bezier(0.2, 0.9, 0.2, 1)',
                }}
              />

              {/* Glowing progress tip bead */}
              {clampedPct > 0.6 && (
                <circle
                  cx={tipX}
                  cy={tipY}
                  r={stroke * 0.52}
                  fill="var(--m3-surface-container-lowest)"
                  stroke={accentVar}
                  strokeWidth={3.5}
                  style={{
                    transition: 'cx 320ms cubic-bezier(0.2, 0.9, 0.2, 1), cy 320ms cubic-bezier(0.2, 0.9, 0.2, 1)',
                  }}
                />
              )}
            </svg>

            {/* Monumental center readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
              <span
                className="text-[10.5px] font-bold uppercase tracking-[0.16em] opacity-65 mb-1.5"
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

              <span className="text-[58px] font-extrabold font-display tracking-tight leading-none tabular-nums-expressive">
                {formatClock(displayMs)}
              </span>

              <span
                className="text-[11.5px] font-bold mt-2.5 tabular-nums-expressive"
                style={{color: accentVar}}
              >
                {isCountdown
                  ? etaLabel
                    ? `${Math.round(clampedPct)}% · Finishes ${etaLabel}`
                    : `${Math.round(clampedPct)}% · ${Math.round(targetMs / 60000)}m session`
                  : `Block ${currentBlockNumber} · ${minutesInCurrentBlock}/15m`}
              </span>

              {/* Completed 15-minute sprint constellation dots in Stopwatch mode */}
              {!isCountdown && completedBlocks > 0 && (
                <div className="flex items-center gap-1.5 mt-2.5" aria-label={`${completedBlocks} completed 15-minute blocks`}>
                  {Array.from({length: Math.min(8, completedBlocks)}).map((_, idx) => (
                    <span
                      key={idx}
                      className="w-2 h-2 rounded-full"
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

          {/* Compact active objective pills */}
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

          {/* Clean Focus Thought card — silently refreshes, never mentions 5m interval */}
          <button
            type="button"
            onClick={() => swapQuote(true)}
            className="w-full max-w-[360px] rounded-[28px] px-5 py-4 space-y-2 text-left press-scale border"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--m3-surface-container-low) 84%, transparent)',
              borderColor: 'var(--m3-outline-variant)',
              backdropFilter: 'blur(12px)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 text-[10.5px] font-bold"
                style={{color: accentVar}}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Focus thought
              </span>
              <Shuffle className="w-3.5 h-3.5 opacity-45 shrink-0" />
            </div>
            <p
              className="text-[14.5px] font-semibold leading-relaxed font-display min-h-[44px] flex items-center"
              style={{
                opacity: quoteVisible ? 1 : 0,
                transform: quoteVisible ? 'translateY(0px)' : 'translateY(6px)',
                transition: 'opacity 260ms ease, transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              “{MOTIVATIONAL_QUOTES[quoteIdx]}”
            </p>
          </button>
        </div>

        {/* Bottom M3 Expressive control dock */}
        <div className="space-y-3.5 flex flex-col items-center">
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
                transitionTimingFunction: 'cubic-bezier(0.34, 1.48, 0.54, 1)',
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

          {/* Instant in-app Quiet Mode & Lock-screen pills (zero Settings redirects) */}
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
        </div>
      </div>
    </div>
  );
}
