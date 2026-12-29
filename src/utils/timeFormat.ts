/**
 * Returns true if the system prefers 24-hour clock format.
 * Uses Android's DateFormat.is24HourFormat() inside the APK, or undefined on web
 * so Intl.DateTimeFormat respects the user's browser/OS locale naturally.
 */
export function getSystemIs24Hour(): boolean | undefined {
  if (typeof window === 'undefined') return undefined;
  const bridge = window.CATrackerBridge;
  if (bridge?.is24HourFormat) {
    try {
      return Boolean(bridge.is24HourFormat());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function formatSystemTime(
  date: Date,
  prefer24Hour?: boolean
): string {
  const options: Intl.DateTimeFormatOptions =
    typeof prefer24Hour === 'boolean'
      ? {
          hour: prefer24Hour ? '2-digit' : 'numeric',
          minute: '2-digit',
          hour12: !prefer24Hour,
        }
      : {
          hour: 'numeric',
          minute: '2-digit',
        };
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function formatSystemShortDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}
