import React from 'react';
import {triggerHaptic} from '../../utils/haptics';

interface M3EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionIcon?: React.ReactNode;
  onAction?: () => void;
  /** Compact variant for inline/nested card empty slots */
  compact?: boolean;
  /** Optional tone override for surfaces like tertiary/primary containers */
  surfaceColor?: string;
  tone?: 'primary' | 'secondary' | 'tertiary';
}

/**
 * Material 3 Expressive empty state featuring an organic geometric blob medallion,
 * balanced display typography, and a single crisp primary action pill.
 */
export function M3EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionIcon,
  onAction,
  compact = false,
  surfaceColor,
  tone = 'primary',
}: M3EmptyStateProps) {
  const containerBg =
    tone === 'secondary'
      ? 'var(--m3-secondary-container)'
      : tone === 'tertiary'
      ? 'var(--m3-tertiary-container)'
      : 'var(--m3-primary-container)';

  const containerFg =
    tone === 'secondary'
      ? 'var(--m3-on-secondary-container)'
      : tone === 'tertiary'
      ? 'var(--m3-on-tertiary-container)'
      : 'var(--m3-on-primary-container)';

  return (
    <div
      className={`${
        compact ? 'rounded-[24px] p-5 space-y-3' : 'rounded-[30px] p-7 space-y-4'
      } text-center flex flex-col items-center relative overflow-hidden`}
      style={{
        backgroundColor: surfaceColor || 'var(--m3-surface-container-low)',
      }}
    >
      {/* Organic M3 Expressive blob icon medallion */}
      <div className={`relative ${compact ? 'w-14 h-14' : 'w-[72px] h-[72px]'} flex items-center justify-center`}>
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-m3-blob opacity-65"
          style={{
            backgroundColor: containerBg,
          }}
        />
        <div
          className={`relative z-10 ${
            compact ? 'w-10 h-10 rounded-[16px]' : 'w-12 h-12 rounded-[18px]'
          } flex items-center justify-center rotate-[-4deg] shadow-sm`}
          style={{
            backgroundColor: containerBg,
            color: containerFg,
          }}
        >
          {icon}
        </div>
      </div>

      <div className="space-y-1 max-w-[270px]">
        <h3
          className={`${
            compact ? 'text-[14.5px]' : 'text-[16.5px]'
          } font-extrabold font-display leading-snug tracking-tight`}
          style={{color: 'var(--m3-on-surface)'}}
        >
          {title}
        </h3>
        <p
          className="text-[12px] leading-relaxed"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          {description}
        </p>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap', 10);
            onAction();
          }}
          className={`${
            compact ? 'h-10 px-4 text-[12px]' : 'h-11 px-5 text-[13px]'
          } rounded-full font-bold inline-flex items-center gap-1.5 press-scale`}
          style={{
            backgroundColor: 'var(--m3-primary)',
            color: 'var(--m3-on-primary)',
          }}
        >
          {actionIcon}
          {actionLabel}
        </button>
      )}
    </div>
  );
}
