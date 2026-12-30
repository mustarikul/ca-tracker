import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, ChevronDown, Plus, Search} from 'lucide-react';
import {useBackHandler} from '../../utils/backStack';
import {triggerHaptic} from '../../utils/haptics';
import {getOverlayContainer} from '../../utils/portal';
import {PhoneBottomSheet} from './M3Controls';

export interface M3SelectOption<T extends string = string> {
  value: T;
  label: string;
  subtitle?: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
  meta?: string;
}

/**
 * Tactile trigger button matching Material 3 Expressive filled/tonal fields (replaces legacy <select>).
 */
export function M3PickerField({
  label,
  value,
  placeholder = 'Select',
  onClick,
  className = '',
  compact = false,
  error,
  required = false,
}: {
  label?: string;
  value: string;
  placeholder?: string;
  onClick: () => void;
  className?: string;
  compact?: boolean;
  error?: string;
  required?: boolean;
}) {
  const hasError = Boolean(error);
  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => {
          triggerHaptic('tap', 8);
          onClick();
        }}
        className={`w-full text-left flex items-center justify-between gap-2 transition-all press-scale ${
          compact ? 'px-3 py-2 rounded-2xl' : 'px-3.5 py-2.5 rounded-[18px]'
        } ${className}`}
        style={{
          backgroundColor: hasError
            ? 'var(--m3-error-container)'
            : 'var(--m3-surface-container-highest)',
          color: hasError ? 'var(--m3-on-error-container)' : 'var(--m3-on-surface)',
          boxShadow: hasError ? 'inset 0 0 0 1.5px var(--m3-error)' : 'none',
        }}
      >
        <div className="min-w-0 flex-1">
          {label && (
            <span
              className="text-[10.5px] font-medium block leading-tight mb-0.5"
              style={{
                color: hasError ? 'var(--m3-error)' : 'var(--m3-on-surface-variant)',
              }}
            >
              {label}
              {required && !value ? ' *' : ''}
            </span>
          )}
          <span
            className={`${compact ? 'text-[12px]' : 'text-[13.5px]'} font-semibold block truncate leading-snug`}
            style={{
              color: hasError
                ? 'var(--m3-on-error-container)'
                : value
                ? 'var(--m3-on-surface)'
                : 'var(--m3-on-surface-variant)',
            }}
          >
            {value || placeholder}
          </span>
        </div>
        <ChevronDown
          className="w-4 h-4 shrink-0 opacity-65"
          style={{color: hasError ? 'var(--m3-error)' : 'var(--m3-on-surface-variant)'}}
        />
      </button>
      {hasError && (
        <p
          className="text-[11px] font-semibold px-1.5 leading-tight"
          style={{color: 'var(--m3-error)'}}
        >
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Full Material 3 Expressive selection sheet replacing every legacy HTML <select>.
 * Supports an expressive "Add custom..." button at the bottom of the list.
 */
export function M3SelectSheet<T extends string = string>({
  open,
  onClose,
  title,
  subtitle,
  options,
  value,
  onSelect,
  searchable = false,
  searchPlaceholder = 'Search options...',
  allowCustom = false,
  customButtonLabel = 'Add custom option',
  customDialogTitle = 'Add custom option',
  customPlaceholder = 'Enter name...',
  onAddCustom,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  options: M3SelectOption<T>[];
  value?: T | string;
  onSelect: (val: T) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowCustom?: boolean;
  customButtonLabel?: string;
  customDialogTitle?: string;
  customPlaceholder?: string;
  onAddCustom?: (val: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [customVal, setCustomVal] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.meta && o.meta.toLowerCase().includes(q))
    );
  }, [options, query]);

  const handleClose = () => {
    setQuery('');
    setCustomVal('');
    setCustomSheetOpen(false);
    onClose();
  };

  const handleSubmitCustom = () => {
    const t = customVal.trim();
    if (!t) return;
    triggerHaptic('confirm', 12);
    if (onAddCustom) {
      onAddCustom(t);
    }
    onSelect(t as T);
    setCustomVal('');
    setCustomSheetOpen(false);
    setQuery('');
    onClose();
  };

  return (
    <>
      <PhoneBottomSheet open={open} onClose={handleClose} title={title} subtitle={subtitle}>
        <div className="space-y-2.5 pb-2">
          {searchable && (
            <div
              className="flex items-center gap-2 px-3.5 h-11 rounded-full"
              style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
            >
              <Search className="w-4 h-4 opacity-60 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="flex-1 bg-transparent outline-none text-[13px]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            {filtered.length === 0 ? (
              <div
                className="rounded-2xl py-6 text-center text-[13px]"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                No matching options found.
              </div>
            ) : (
              filtered.map((opt) => {
                const selected = opt.value === value;
                let bg = 'var(--m3-surface-container-lowest)';
                let fg = 'var(--m3-on-surface)';
                if (selected) {
                  bg = 'var(--m3-primary-container)';
                  fg = 'var(--m3-on-primary-container)';
                } else if (opt.tone === 'success') {
                  bg = 'color-mix(in srgb, var(--m3-success-container) 55%, var(--m3-surface-container-lowest))';
                  fg = 'var(--m3-on-success-container)';
                } else if (opt.tone === 'warning') {
                  bg = 'color-mix(in srgb, var(--m3-tertiary-container) 55%, var(--m3-surface-container-lowest))';
                  fg = 'var(--m3-on-tertiary-container)';
                } else if (opt.tone === 'danger') {
                  bg = 'color-mix(in srgb, var(--m3-error-container) 55%, var(--m3-surface-container-lowest))';
                  fg = 'var(--m3-on-error-container)';
                }

                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap', 10);
                      onSelect(opt.value);
                      handleClose();
                    }}
                    className="w-full text-left px-4 py-3 rounded-[20px] flex items-center justify-between gap-3 transition-all press-scale"
                    style={{backgroundColor: bg, color: fg}}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold leading-snug">{opt.label}</div>
                      {opt.subtitle && (
                        <div className="text-[11.5px] opacity-75 leading-snug mt-0.5">
                          {opt.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {opt.meta && (
                        <span className="text-[11px] font-medium opacity-75">{opt.meta}</span>
                      )}
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center transition-all"
                        style={{
                          backgroundColor: selected
                            ? 'var(--m3-primary)'
                            : 'color-mix(in srgb, var(--m3-on-surface) 10%, transparent)',
                          color: selected ? 'var(--m3-on-primary)' : 'transparent',
                        }}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {allowCustom && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 10);
                setCustomSheetOpen(true);
              }}
              className="w-full h-12 mt-1 rounded-[22px] flex items-center justify-center gap-2 text-[13px] font-bold press-scale transition-all"
              style={{
                backgroundColor: 'var(--m3-secondary-container)',
                color: 'var(--m3-on-secondary-container)',
              }}
            >
              <Plus className="w-4 h-4 stroke-[2.4]" />
              {customButtonLabel}
            </button>
          )}
        </div>
      </PhoneBottomSheet>

      {/* Dedicated M3 Expressive Add Custom Dialog */}
      {allowCustom && (
        <PhoneBottomSheet
          open={customSheetOpen}
          onClose={() => {
            setCustomVal('');
            setCustomSheetOpen(false);
          }}
          title={customDialogTitle}
          subtitle="Adds this option to your list and selects it"
          footer={
            <>
              <button
                type="button"
                onClick={() => {
                  setCustomVal('');
                  setCustomSheetOpen(false);
                }}
                className="px-4 py-2 text-sm font-semibold rounded-full press-scale"
                style={{color: 'var(--m3-primary)'}}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitCustom}
                disabled={!customVal.trim()}
                className="px-5 py-2.5 text-sm font-bold rounded-full press-scale disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                Add & select
              </button>
            </>
          }
        >
          <div className="py-1">
            <input
              type="text"
              autoFocus
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmitCustom();
              }}
              placeholder={customPlaceholder}
              className="w-full h-12 px-4 rounded-[20px] text-[14px] outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-highest)',
                color: 'var(--m3-on-surface)',
              }}
            />
          </div>
        </PhoneBottomSheet>
      )}
    </>
  );
}

/**
 * Material 3 Expressive centered confirmation dialog (e.g., long-press delete revision round).
 */
export function M3ConfirmDialog({
  open,
  onClose,
  onConfirm,
  icon,
  title,
  message,
  warningNote,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  countdownSeconds = 0,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  icon?: React.ReactNode;
  title: string;
  message: string;
  warningNote?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  countdownSeconds?: number;
}) {
  const [remaining, setRemaining] = useState(countdownSeconds);
  useBackHandler(open, onClose);

  React.useEffect(() => {
    if (!open) {
      setRemaining(countdownSeconds);
      return;
    }
    if (countdownSeconds <= 0) {
      setRemaining(0);
      return;
    }
    setRemaining(countdownSeconds);
    const interval = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [open, countdownSeconds]);

  if (!open) return null;

  const container = getOverlayContainer();
  if (!container) return null;

  const locked = remaining > 0;

  return createPortal(
    <div
      className={`${container.isContained ? 'absolute' : 'fixed'} inset-0 z-[80] flex items-center justify-center p-5`}
      role="alertdialog"
      aria-modal="true"
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[6px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-[330px] rounded-[28px] p-6 space-y-4 shadow-2xl animate-m3-pop"
        style={{
          backgroundColor: 'var(--m3-surface-container-high)',
          color: 'var(--m3-on-surface)',
        }}
      >
        {icon && (
          <div
            className="w-12 h-12 rounded-[18px] flex items-center justify-center mx-auto"
            style={{
              backgroundColor: destructive
                ? 'var(--m3-error-container)'
                : 'var(--m3-primary-container)',
              color: destructive
                ? 'var(--m3-on-error-container)'
                : 'var(--m3-on-primary-container)',
            }}
          >
            {icon}
          </div>
        )}
        <div className="text-center space-y-1.5">
          <h3 className="text-[19px] font-bold font-display leading-tight">{title}</h3>
          <p
            className="text-[13px] leading-relaxed"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {message}
          </p>
        </div>
        {warningNote && (
          <div
            className="rounded-[18px] px-3.5 py-2.5 text-[11.5px] font-semibold leading-snug text-center"
            style={{
              backgroundColor: 'var(--m3-error-container)',
              color: 'var(--m3-on-error-container)',
            }}
          >
            {warningNote}
          </div>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-full text-[13px] font-semibold press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-highest)',
              color: 'var(--m3-on-surface)',
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (locked) return;
              triggerHaptic(destructive ? 'reject' : 'confirm', 14);
              onConfirm();
              onClose();
            }}
            className="flex-1 h-11 rounded-full text-[13px] font-bold press-scale tabular-nums-expressive transition-opacity disabled:opacity-45"
            style={{
              backgroundColor: destructive ? 'var(--m3-error)' : 'var(--m3-primary)',
              color: destructive ? 'var(--m3-on-error)' : 'var(--m3-on-primary)',
            }}
          >
            {locked ? `${confirmLabel} (${remaining}s)` : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    container.target
  );
}
