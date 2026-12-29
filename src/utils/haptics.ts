export type HapticKind = 'tap' | 'longPress' | 'confirm' | 'reject';

/**
 * Triggers native Android haptics when running inside the APK bridge,
 * falling back to the Web Vibration API on supported browsers.
 * Haptics are always enabled by design.
 */
export function triggerHaptic(kind: HapticKind = 'tap', pattern: number | number[] = 12) {
  try {
    if (typeof window !== 'undefined' && window.CATrackerBridge?.haptic) {
      window.CATrackerBridge.haptic(kind);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported environments
  }
}
