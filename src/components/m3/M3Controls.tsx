import React, {useId, useMemo} from 'react';
import {X} from 'lucide-react';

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

/**
 * Material 3 Expressive linear progress bar with chunky track and end stop indicator.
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
        className="h-full rounded-full motion-spring transition-transform origin-left"
        style={{
          backgroundColor: fg,
          width: '100%',
          transform: `scaleX(${pct / 100})`,
        }}
      />
      {pct < 98 && (
        <span
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: Math.max(3, height * 0.36),
            height: Math.max(3, height * 0.36),
            backgroundColor: fg,
            opacity: 0.7,
          }}
        />
      )}
    </div>
  );
}

/**
 * Material 3 Expressive animated wavy progress indicator.
 * Features a smoothly flowing continuous sine wave clipped to exact progress percentage
 * with rounded track caps and an end stop indicator.
 */
export function WavyProgress({
  value,
  color = 'var(--m3-primary)',
  trackColor = 'var(--m3-primary-container)',
  height = 18,
}: {
  value: number;
  color?: string;
  trackColor?: string;
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const pct = Math.min(100, Math.max(0, value));
  const totalWidth = 300;
  const activeEnd = Math.max(0, (pct / 100) * totalWidth);

  // Build seamless periodic sine wave (period = 32px, repeating well past width for smooth loop)
  const wavePath = useMemo(() => {
    const period = 32;
    const amp = 4.6;
    const midY = 9;
    let d = `M 0 ${midY}`;
    for (let x = 0; x < 384; x += period) {
      d += ` Q ${x + period * 0.25} ${midY - amp}, ${x + period * 0.5} ${midY}`;
      d += ` Q ${x + period * 0.75} ${midY + amp}, ${x + period} ${midY}`;
    }
    return d;
  }, []);

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{height}}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        viewBox={`0 0 ${totalWidth} 18`}
        preserveAspectRatio="none"
        className="w-full h-full block"
      >
        <defs>
          <clipPath id={`m3-wave-clip-${uid}`}>
            <rect x="0" y="0" width={activeEnd} height="18" rx="4" />
          </clipPath>
        </defs>

        {/* Inactive flat track segment after active wave */}
        <line
          x1={Math.min(totalWidth - 4, activeEnd + (pct > 2 && pct < 98 ? 7 : 0))}
          y1="9"
          x2={totalWidth - 3}
          y2="9"
          stroke={trackColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {/* Animated flowing wave clipped cleanly to progress percentage */}
        {pct > 0 && (
          <g clipPath={`url(#m3-wave-clip-${uid})`}>
            <g className="animate-m3-wave">
              <path
                d={wavePath}
                fill="none"
                stroke={color}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            </g>
          </g>
        )}

        {/* Stop indicator dot */}
        {pct < 98 && (
          <circle cx={totalWidth - 3} cy="9" r="2.2" fill={color} opacity="0.72" />
        )}
      </svg>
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
 * Crisp symmetric Material 3 Expressive 12-lobe Sundial / Medallion used in the
 * Articleship Days Left hero card and Remote Compose home screen widget.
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

  // Crisp precision sundial progress ring inside the medallion
  const ringR = 36.5;
  const circ = 2 * Math.PI * ringR;
  const clamped = Math.min(100, Math.max(0, progressPct));
  const dashOffset = circ * (1 - clamped / 100);

  return (
    <div
      className="relative flex items-center justify-center shrink-0 select-none"
      style={{width: size, height: size}}
    >
      {/* Slowly rotating symmetric 12-lobe M3 Expressive medallion */}
      <svg
        viewBox="0 0 100 100"
        className={`absolute inset-0 w-full h-full ${active ? 'animate-m3-spin' : ''}`}
        style={{transformOrigin: '50% 50%'}}
      >
        <path d={medallionPath} fill={fill} />
      </svg>

      {/* Precision radial progress track + arc */}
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

      {/* Centered optical content */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-3">
        {children}
      </div>
    </div>
  );
}

/**
 * In-phone Material 3 Expressive modal bottom sheet.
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
  if (!open) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <div
        className="relative z-10 flex flex-col max-h-[88%] rounded-t-[28px] shadow-2xl animate-m3-sheet overflow-hidden"
        style={{backgroundColor: 'var(--m3-surface-container-low)', color: 'var(--m3-on-surface)'}}
      >
        <div className="pt-2.5 pb-1 flex justify-center">
          <span
            className="w-9 h-1 rounded-full opacity-40"
            style={{backgroundColor: 'var(--m3-on-surface-variant)'}}
          />
        </div>
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1">
          <div className="min-w-0">
            <h3 className="text-[18px] font-semibold tracking-tight leading-snug truncate">{title}</h3>
            {subtitle && (
              <p className="text-[12px] mt-0.5 truncate" style={{color: 'var(--m3-on-surface-variant)'}}>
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
            className="px-5 py-3.5 border-t flex items-center justify-end gap-2.5"
            style={{
              backgroundColor: 'var(--m3-surface-container-low)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
