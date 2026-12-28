import {useId, useState} from 'react';
import {APP_ICON_ASSET} from '../../data/icabCurriculum';
import {WidgetIconShape} from '../../types/icab';

interface M3AppIconProps {
  size?: number;
  shape?: WidgetIconShape;
  variant?: 'default' | 'tonal' | 'monochrome';
  className?: string;
}

const CLIP_PATHS: Record<WidgetIconShape, string> = {
  squircle:
    'M 50,2 C 84,2 98,16 98,50 C 98,84 84,98 50,98 C 16,98 2,84 2,50 C 2,16 16,2 50,2 Z',
  cookie:
    'M 50,4 C 60,4 66,9 75,11 C 84,13 91,20 93,29 C 95,38 97,44 97,50 C 97,56 95,62 93,71 C 91,80 84,87 75,89 C 66,91 60,96 50,96 C 40,96 34,91 25,89 C 16,87 9,80 7,71 C 5,62 3,56 3,50 C 3,44 5,38 7,29 C 9,20 16,13 25,11 C 34,9 40,4 50,4 Z',
  scallop:
    'M 50,4 C 60,4 66,9 75,11 C 84,13 91,20 93,29 C 95,38 97,44 97,50 C 97,56 95,62 93,71 C 91,80 84,87 75,89 C 66,91 60,96 50,96 C 40,96 34,91 25,89 C 16,87 9,80 7,71 C 5,62 3,56 3,50 C 3,44 5,38 7,29 C 9,20 16,13 25,11 C 34,9 40,4 50,4 Z',
  circle:
    'M 50,2 C 76.5,2 98,23.5 98,50 C 98,76.5 76.5,98 50,98 C 23.5,98 2,76.5 2,50 C 2,23.5 23.5,2 50,2 Z',
};

/**
 * Material 3 Expressive adaptive app icon using the background-removed
 * transparent CA monogram PNG. Zero box seam in Default, Tonal, or Monochrome.
 */
export function M3AppIcon({size = 48, shape = 'squircle', variant = 'default', className = ''}: M3AppIconProps) {
  const [imgError, setImgError] = useState(false);
  const uid = useId().replace(/:/g, '');
  const clipId = `ca-icon-clip-${uid}`;
  const maskId = `ca-icon-mask-${uid}`;

  const bgColor =
    variant === 'monochrome'
      ? 'var(--m3-surface-container-highest)'
      : variant === 'tonal'
      ? 'var(--m3-primary)'
      : '#960E14';

  const fgColor =
    variant === 'monochrome'
      ? 'var(--m3-on-surface)'
      : variant === 'tonal'
      ? 'var(--m3-on-primary)'
      : '#FFFFFF';

  return (
    <div
      style={{width: size, height: size}}
      className={`relative shrink-0 select-none ${className}`}
      aria-label="CA Tracker app icon"
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="block drop-shadow-sm">
        <defs>
          <clipPath id={clipId}>
            <path d={CLIP_PATHS[shape]} />
          </clipPath>
          <mask id={maskId}>
            <image
              href={APP_ICON_ASSET}
              x="16"
              y="22"
              width="68"
              height="56"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setImgError(true)}
            />
          </mask>
          <linearGradient id={`${clipId}-grad`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,0.14)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.18)" />
          </linearGradient>
        </defs>

        <path d={CLIP_PATHS[shape]} fill={bgColor} />

        {/* Subtle glossy tonal sheen */}
        <path
          d={CLIP_PATHS[shape]}
          fill={`url(#${clipId}-grad)`}
          stroke={variant === 'monochrome' ? 'var(--m3-outline-variant)' : 'rgba(255,255,255,0.14)'}
          strokeWidth="1"
        />

        {/* Crisp transparent-background CA monogram tinted cleanly to exact fgColor */}
        {!imgError ? (
          variant === 'default' ? (
            <g clipPath={`url(#${clipId})`}>
              <image
                href={APP_ICON_ASSET}
                x="16"
                y="22"
                width="68"
                height="56"
                preserveAspectRatio="xMidYMid meet"
                onError={() => setImgError(true)}
              />
            </g>
          ) : (
            <g clipPath={`url(#${clipId})`}>
              <rect
                x="12"
                y="18"
                width="76"
                height="64"
                fill={fgColor}
                mask={`url(#${maskId})`}
              />
            </g>
          )
        ) : (
          <text
            x="50"
            y="61"
            textAnchor="middle"
            fill={fgColor}
            fontSize="36"
            fontWeight="700"
            style={{letterSpacing: '-0.04em'}}
          >
            CA
          </text>
        )}
      </svg>
    </div>
  );
}
