import React, {useEffect, useState} from 'react';
import {Battery, Clock, Signal, Wifi} from 'lucide-react';
import {AppTab, FocusTimerState} from '../../types/icab';
import {formatClock} from '../../utils/calculations';
import {M3FloatingNav} from '../m3/M3FloatingNav';

interface Pixel8aFrameProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  focusTimer: FocusTimerState;
  hideNav?: boolean;
  children: React.ReactNode;
}

export function Pixel8aFrame({
  activeTab,
  onSelectTab,
  focusTimer,
  hideNav = false,
  children,
}: Pixel8aFrameProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const elapsedMs =
    focusTimer.accumulatedMs +
    (focusTimer.running && focusTimer.startedAt ? Math.max(0, now.getTime() - focusTimer.startedAt) : 0);

  return (
    <div className="relative mx-auto w-[372px] max-w-full shrink-0 select-none">
      {/* Pixel 8a outer hardware shell */}
      <div
        className="relative rounded-[48px] p-[11px] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.42)]"
        style={{
          background: 'linear-gradient(145deg, #2B2829 0%, #161415 55%, #232021 100%)',
          boxShadow:
            '0 32px 72px -18px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -1px 0 rgba(255,255,255,0.06)',
        }}
      >
        {/* Subtle side buttons */}
        <span
          aria-hidden="true"
          className="absolute -right-[3px] top-36 w-[3px] h-12 rounded-r bg-[#363233]"
        />
        <span
          aria-hidden="true"
          className="absolute -right-[3px] top-56 w-[3px] h-20 rounded-r bg-[#363233]"
        />

        {/* Inner OLED Screen */}
        <div
          id="ca-phone-viewport"
          className="relative rounded-[38px] overflow-hidden flex flex-col h-[760px]"
          style={{backgroundColor: 'var(--m3-surface)', color: 'var(--m3-on-surface)'}}
        >
          {/* Android 17 Status Bar */}
          <div className="relative z-20 flex items-center justify-between px-6 pt-3 pb-2 text-[12px] font-semibold shrink-0">
            <div className="flex items-center gap-2">
              <span className="tabular-nums-expressive">{timeStr}</span>
              {focusTimer.running && (
                <button
                  type="button"
                  onClick={() => onSelectTab('study')}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 tabular-nums-expressive"
                  style={{
                    backgroundColor: 'var(--m3-primary)',
                    color: 'var(--m3-on-primary)',
                  }}
                >
                  <Clock className="w-2.5 h-2.5" />
                  {formatClock(elapsedMs)}
                </button>
              )}
            </div>

            {/* Punch-hole camera */}
            <span
              aria-hidden="true"
              className="absolute left-1/2 -translate-x-1/2 top-2.5 w-3.5 h-3.5 rounded-full bg-black ring-1 ring-white/10"
            />

            <div className="flex items-center gap-1.5 opacity-85">
              <Signal className="w-3.5 h-3.5" />
              <Wifi className="w-3.5 h-3.5" />
              <Battery className="w-4 h-4" />
            </div>
          </div>

          {/* Scrollable App Viewport */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden phone-scroll px-4 pt-1">{children}</div>

          {/* Floating Material 3 Expressive Navigation Bar */}
          {!hideNav && (
            <M3FloatingNav
              activeTab={activeTab}
              onSelectTab={onSelectTab}
              contained
            />
          )}

          {/* Gesture Handle */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 w-24 h-1 rounded-full opacity-35"
            style={{backgroundColor: 'var(--m3-on-surface)'}}
          />
        </div>
      </div>
    </div>
  );
}
