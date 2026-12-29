import React, {useEffect, useMemo, useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {useBackHandler} from '../../utils/backStack';
import {triggerHaptic} from '../../utils/haptics';
import {getOverlayContainer} from '../../utils/portal';

/**
 * Material 3 Expressive Contained Loading Indicator for short waits.
 */
export function ContainedLoader({label = 'Updating...', size = 'md'}: {label?: string; size?: 'sm' | 'md'}) {
  const dim = size === 'sm' ? 'w-10 h-10 rounded-2xl' : 'w-12 h-12 rounded-[18px]';
  const inner = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`${dim} flex items-center justify-center shadow-sm`}
        style={{backgroundColor: 'var(--m3-primary-container)'}}
        role="status"
        aria-label={label}
      >
        <div
          className={`${inner} animate-m3-loader`}
          style={{backgroundColor: 'var(--m3-primary)'}}
        />
      </div>
      {label && (
        <span className="text-sm font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
          {label}
        </span>
      )}
    </div>
  );
}

export interface M3TabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badgeDot?: boolean;
}

/**
 * Material 3 Expressive segmented tab bar with a smooth spring-driven sliding pill
 * and tactile haptic feedback on every switch.
 */
export function M3SegmentedTabs<T extends string = string>({
  options,
  value,
  onChange,
  variant = 'surface',
  size = 'md',
  className = '',
}: {
  options: M3TabOption<T>[];
  value: T;
  onChange: (id: T) => void;
  variant?: 'surface' | 'primary';
  size?: 'sm' | 'md';
  className?: string;
}) {
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const count = Math.max(1, options.length);
  const hClass = size === 'sm' ? 'h-9' : 'h-10';

  return (
    <div
      role="tablist"
      className={`relative p-1 rounded-full grid select-none ${className}`}
      style={{
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
        backgroundColor: 'var(--m3-surface-container-high)',
      }}
    >
      {/* Sliding active pill indicator */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform motion-spring"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translateX(${activeIdx * 100}%)`,
          backgroundColor:
            variant === 'primary' ? 'var(--m3-primary)' : 'var(--m3-surface-container-lowest)',
          boxShadow:
            variant === 'primary'
              ? '0 4px 12px -4px color-mix(in srgb, var(--m3-primary) 55%, transparent)'
              : '0 2px 8px -2px rgba(0,0,0,0.12)',
        }}
      />

      {options.map((opt) => {
        const active = opt.id === value;
        const activeColor =
          variant === 'primary' ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)';
        const inactiveColor = 'var(--m3-on-surface-variant)';

        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (opt.id !== value) {
                triggerHaptic('tap', 10);
                onChange(opt.id);
              }
            }}
            className={`relative z-10 ${hClass} rounded-full px-1.5 text-[12px] flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors duration-200 press-scale ${
              active ? 'font-bold' : 'font-semibold opacity-85 hover:opacity-100'
            }`}
            style={{
              color: active ? activeColor : inactiveColor,
            }}
          >
            {opt.icon}
            <span className="truncate">{opt.label}</span>
            {opt.badgeDot && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                style={{
                  backgroundColor: active
                    ? variant === 'primary'
                      ? 'var(--m3-on-primary)'
                      : 'var(--m3-primary)'
                    : 'var(--m3-primary)',
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Material 3 Expressive linear progress bar with fully rounded track & active segment.
 */
export function ExpressiveProgress({
  value,
  max = 100,
  height = 10,
  tone = 'primary',
  className = '',
}: {
  value: number;
  max?: number;
  height?: number;
  tone?: 'primary' | 'success' | 'tertiary' | 'secondary';
  className?: string;
}) {
  const pct = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0));

  const fg =
    tone === 'success'
      ? 'var(--m3-success)'
      : tone === 'tertiary'
      ? 'var(--m3-tertiary)'
      : tone === 'secondary'
      ? 'var(--m3-secondary)'
      : 'var(--m3-primary)';

  const track =
    tone === 'success'
      ? 'color-mix(in srgb, var(--m3-success) 16%, var(--m3-surface-container-highest))'
      : tone === 'tertiary'
      ? 'color-mix(in srgb, var(--m3-tertiary) 18%, var(--m3-surface-container-highest))'
      : 'var(--m3-secondary-container)';

  return (
    <div
      className={`relative w-full overflow-hidden rounded-full ${className}`}
      style={{height, backgroundColor: track}}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{
          backgroundColor: fg,
          width: pct > 0 ? `${Math.max(4, pct)}%` : '0%',
        }}
      />
      {pct < 96 && (
        <span
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: Math.max(3, height * 0.4),
            height: Math.max(3, height * 0.4),
            backgroundColor: fg,
            opacity: 0.72,
          }}
        />
      )}
    </div>
  );
}

/**
 * Material 3 Expressive animated wavy progress indicator.
 * Renders the sine wave directly between leftPad and activeEnd with strokeLinecap="round"
 * so BOTH left and right edges are perfectly rounded at every percentage and animation frame.
 */
export function WavyProgress({
  value,
  color = 'var(--m3-primary)',
  trackColor = 'var(--m3-primary-container)',
  height = 20,
}: {
  value: number;
  color?: string;
  trackColor?: string;
  height?: number;
}) {
  const pathRef = useRef<SVGPathElement | null>(null);
  const pct = Math.min(100, Math.max(0, value));
  const totalWidth = 300;
  const padX = 5;
  const midY = 10;
  const usableW = totalWidth - padX * 2;
  const activeEnd = padX + (pct / 100) * usableW;
  const strokeW = 4.6;
  const amp = pct > 1 && pct < 100 ? 4.4 : 0;

  useEffect(() => {
    const el = pathRef.current;
    if (!el || pct <= 0) return;

    const buildPath = (phase: number) => {
      const startX = padX;
      const endX = Math.max(startX + 0.5, activeEnd);
      const step = 3;
      const freq = (Math.PI * 2) / 34;
      let d = '';
      for (let x = startX; x < endX; x += step) {
        const y = midY + Math.sin(x * freq + phase) * amp;
        d += d === '' ? `M ${x.toFixed(1)} ${y.toFixed(2)}` : ` L ${x.toFixed(1)} ${y.toFixed(2)}`;
      }
      const endY = midY + Math.sin(endX * freq + phase) * amp;
      d += ` L ${endX.toFixed(1)} ${endY.toFixed(2)}`;
      return d;
    };

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion || amp === 0) {
      el.setAttribute('d', buildPath(0));
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const phase = ((now - startTs) / 1000) * -4.2;
      el.setAttribute('d', buildPath(phase));
      rafId = requestAnimationFrame(tick);
    };
    el.setAttribute('d', buildPath(0));
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [pct, activeEnd, amp]);

  const gapStart = pct > 0 ? Math.min(totalWidth - padX, activeEnd + 9) : padX;

  return (
    <div
      className="relative w-full"
      style={{height}}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox={`0 0 ${totalWidth} 20`} className="w-full h-full block overflow-visible">
        {/* Inactive rounded track */}
        {gapStart < totalWidth - padX && (
          <line
            x1={gapStart}
            y1={midY}
            x2={totalWidth - padX}
            y2={midY}
            stroke={trackColor}
            strokeWidth={strokeW}
            strokeLinecap="round"
          />
        )}

        {/* Active animated wave with naturally rounded left & right stroke caps */}
        {pct > 0 && (
          <path
            ref={pathRef}
            fill="none"
            stroke={color}
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Rounded stop indicator dot */}
        {pct < 98 && (
          <circle cx={totalWidth - padX} cy={midY} r={2.3} fill={color} opacity="0.72" />
        )}
      </svg>
    </div>
  );
}

/**
 * Compact circular Material 3 Expressive radial progress indicator for paper cards & stats.
 */
export function M3RadialProgress({
  value,
  size = 48,
  strokeWidth = 5,
  color = 'var(--m3-primary)',
  trackColor = 'var(--m3-secondary-container)',
  children,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}) {
  const pct = Math.min(100, Math.max(0, value));
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{width: size, height: size}}
    >
      <svg width={size} height={size} className="-rotate-90 block">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex items-center justify-center">{children}</div>
      )}
    </div>
  );
}

/**
 * Generates a mathematically symmetric N-lobe Material 3 Expressive scalloped medallion path.
 */
function buildSymmetricScallopPath(lobes: number, baseR: number, amp: number, steps = 160): string {
  const cx = 50;
  const cy = 50;
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = baseR + Math.cos(theta * lobes) * amp;
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `${pts.join(' ')} Z`;
}

/**
 * Symmetric 12-lobe medallion retained for home screen widget preview.
 */
export function AnimatedScallopShape({
  progressPct,
  size = 136,
  fill = 'rgba(255,255,255,0.42)',
  accent = 'var(--m3-primary)',
  active = true,
  children,
}: {
  progressPct: number;
  size?: number;
  fill?: string;
  accent?: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  const medallionPath = useMemo(() => buildSymmetricScallopPath(12, 43.5, 3.2, 180), []);
  const ringR = 36.5;
  const circ = 2 * Math.PI * ringR;
  const clamped = Math.min(100, Math.max(0, progressPct));
  const dashOffset = circ * (1 - clamped / 100);

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{width: size, height: size}}
    >
      <svg
        viewBox="0 0 100 100"
        className={`absolute inset-0 w-full h-full ${active ? 'animate-m3-spin' : ''}`}
        style={{transformOrigin: '50% 50%'}}
      >
        <path d={medallionPath} fill={fill} />
      </svg>
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
      >
        <circle
          cx="50"
          cy="50"
          r={ringR}
          fill="none"
          stroke={accent}
          strokeOpacity="0.14"
          strokeWidth="3.6"
        />
        <circle
          cx="50"
          cy="50"
          r={ringR}
          fill="none"
          stroke={accent}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-3">
        {children}
      </div>
    </div>
  );
}

/**
 * In-app Material 3 Expressive modal bottom sheet (works in both fixed full-screen APK
 * and desktop Pixel 8a frame preview) with automatic Android Back-button handling.
 */
export function PhoneBottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useBackHandler(open, onClose);

  if (!open) return null;

  const container = getOverlayContainer();
  if (!container) return null;

  return createPortal(
    <div
      className={`${container.isContained ? 'absolute' : 'fixed'} inset-0 z-[70] flex flex-col justify-end`}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="absolute inset-0 bg-black/42 backdrop-blur-[6px] transition-opacity"
        onClick={onClose}
      />
      <div
        className="relative z-10 flex flex-col max-h-[88%] w-full rounded-t-[28px] shadow-2xl animate-m3-sheet overflow-hidden"
        style={{
          backgroundColor: 'var(--m3-surface-container-low)',
          color: 'var(--m3-on-surface)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-9 h-1 rounded-full opacity-40"
            style={{backgroundColor: 'var(--m3-on-surface-variant)'}}
          />
        </div>
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[19px] font-bold tracking-tight leading-snug font-display">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[12px] mt-0.5 leading-snug" style={{color: 'var(--m3-on-surface-variant)'}}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Close sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto phone-scroll px-5 pb-4">{children}</div>
        {footer && (
          <div
            className="px-5 py-3.5 border-t flex items-center justify-end gap-2.5 shrink-0"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>,
    container.target
  );
}
