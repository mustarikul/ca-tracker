import {useEffect, useState} from 'react';
import {BookOpen, CalendarDays, Compass, Settings, Timer} from 'lucide-react';
import {AppTab} from '../../types/icab';
import {triggerHaptic} from '../../utils/haptics';

export const NAV_ITEMS: {id: AppTab; label: string; icon: typeof Compass}[] = [
  {id: 'journey', label: 'Journey', icon: Compass},
  {id: 'papers', label: 'Papers', icon: BookOpen},
  {id: 'sessions', label: 'Sessions', icon: CalendarDays},
  {id: 'study', label: 'Study', icon: Timer},
  {id: 'settings', label: 'Settings', icon: Settings},
];

export const NAV_TAB_INDEX: Record<AppTab, number> = {
  journey: 0,
  papers: 1,
  sessions: 2,
  study: 3,
  settings: 4,
};

interface M3FloatingNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  /** Render positioned inside the Pixel 8a browser preview bezel instead of fixed to viewport */
  contained?: boolean;
}

function readNativeBottomInsetDp(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = window.CATrackerBridge?.getSystemInsetsJson?.();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {bottom?: number};
    return typeof parsed.bottom === 'number' && parsed.bottom > 0 ? parsed.bottom : null;
  } catch {
    return null;
  }
}

/**
 * Shared Material 3 Expressive floating bottom toolbar used identically by both
 * the native Android WebView APK and the desktop Pixel 8a preview frame.
 */
export function M3FloatingNav({
  activeTab,
  onSelectTab,
  contained = false,
}: M3FloatingNavProps) {
  const activeIndex = Math.max(0, NAV_TAB_INDEX[activeTab] ?? 0);
  const [nativeBottomDp, setNativeBottomDp] = useState<number | null>(() =>
    contained ? null : readNativeBottomInsetDp()
  );

  useEffect(() => {
    if (contained) return;
    const sync = () => setNativeBottomDp(readNativeBottomInsetDp());
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('focus', sync);
    };
  }, [contained]);

  // On Android gesture nav (typically ~24dp tall with centered 4dp pill -> ~10dp below pill),
  // matching the bottom edge to the system inset leaves equal space above and below the pill.
  const bottomOffset = contained
    ? '16px'
    : nativeBottomDp !== null
    ? `${Math.max(24, Math.round(nativeBottomDp))}px`
    : 'max(24px, env(safe-area-inset-bottom, 0px))';

  return (
    <div
      className={`pointer-events-none ${
        contained ? 'absolute' : 'fixed'
      } left-3 right-3 ${contained ? 'z-30' : 'z-40'} flex justify-center`}
      style={{bottom: bottomOffset}}
    >
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto relative flex items-center w-full max-w-md p-1.5 rounded-[32px] border backdrop-blur-xl"
        style={{
          backgroundColor:
            'color-mix(in srgb, var(--m3-surface-container-highest) 90%, transparent)',
          borderColor: 'color-mix(in srgb, var(--m3-outline-variant) 72%, transparent)',
          boxShadow:
            '0 16px 34px -10px rgba(0, 0, 0, 0.30), 0 4px 12px -4px rgba(0, 0, 0, 0.14)',
        }}
      >
        {/* Sliding tonal pill indicator (GPU-composited) */}
        <div className="relative flex items-center w-full">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-[26px] transition-transform duration-300 motion-spring"
            style={{
              width: `${100 / NAV_ITEMS.length}%`,
              transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              backgroundColor: 'var(--m3-primary-container)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28)',
            }}
          />

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== activeTab) triggerHaptic('tap', 8);
                  onSelectTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative z-10 flex-1 h-[52px] rounded-[26px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 press-scale ${
                  active ? 'font-bold' : 'font-medium opacity-72 hover:opacity-100'
                }`}
                style={{
                  color: active ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
                }}
              >
                <span
                  className="flex items-center justify-center transition-transform duration-300 motion-spring"
                  style={{transform: active ? 'translate3d(0, -1px, 0) scale(1.08)' : 'scale(1)'}}
                >
                  <Icon
                    className={`w-[18px] h-[18px] ${active ? 'stroke-[2.4]' : 'stroke-[1.85]'}`}
                    fill={active ? 'currentColor' : 'none'}
                    fillOpacity={active ? 0.16 : 0}
                  />
                </span>
                <span className="text-[9.5px] leading-none tracking-[0.01em] whitespace-nowrap">
                  {item.label}
                </span>
                <span
                  aria-hidden="true"
                  className="w-1 h-1 rounded-full transition-all duration-300 motion-spring"
                  style={{
                    backgroundColor: 'var(--m3-primary)',
                    opacity: active ? 1 : 0,
                    transform: active ? 'scale(1)' : 'scale(0.3)',
                  }}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
