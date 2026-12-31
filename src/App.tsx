import {useEffect, useState} from 'react';
import {Download} from 'lucide-react';
import {Pixel8aFrame} from './components/phone/Pixel8aFrame';
import {FirstRunSetup} from './components/screens/FirstRunSetup';
import {JourneyScreen} from './components/screens/JourneyScreen';
import {PapersScreen} from './components/screens/PapersScreen';
import {SessionsScreen} from './components/screens/SessionsScreen';
import {SettingsScreen} from './components/screens/SettingsScreen';
import {StudyScreen} from './components/screens/StudyScreen';
import {WidgetsShowcase} from './components/widgets/WidgetsShowcase';
import {M3FloatingNav, NAV_ITEMS, NAV_TAB_INDEX} from './components/m3/M3FloatingNav';
import {
  AvailableUpdateInfo,
  UpdateModalPhase,
  UpdatePromptModal,
} from './components/m3/UpdatePromptModal';
import {COLOR_THEME_BY_ID, WidgetThemeTokens} from './data/colorThemes';
import {GRADE_DEFS, ICAB_PAPERS, PAPER_BY_ID} from './data/icabCurriculum';
import {useTrackerStore} from './store/useTrackerStore';
import {AppTab, PaperLevel} from './types/icab';
import {runTopBackHandler} from './utils/backStack';
import {extractChangelogItems} from './utils/changelog';
import {triggerHaptic} from './utils/haptics';
import {
  computeArticleshipSummary,
  computePaperStatuses,
  formatDisplayDate,
  formatShortDate,
  getActiveUpcomingSession,
  getUpcomingSessionCountdown,
  todayISO,
} from './utils/calculations';

export default function App() {
  const store = useTrackerStore();
  const [activeTab, setActiveTab] = useState<AppTab>('journey');
  const [tabDirection, setTabDirection] = useState<'none' | 'right' | 'left'>('none');

  const navigateTab = (next: AppTab) => {
    setActiveTab((prev) => {
      if (prev === next) return prev;
      setTabDirection(NAV_TAB_INDEX[next] > NAV_TAB_INDEX[prev] ? 'right' : 'left');
      return next;
    });
  };
  const [papersLevel, setPapersLevel] = useState<PaperLevel>('Certificate');
  const [openPaperId, setOpenPaperId] = useState<string | null>(null);
  const [sessionsInitialTab, setSessionsInitialTab] = useState<
    'upcoming' | 'results' | 'failures' | undefined
  >(undefined);
  const [availableUpdate, setAvailableUpdate] = useState<AvailableUpdateInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updatePhase, setUpdatePhase] = useState<UpdateModalPhase>('available');
  const [updatePct, setUpdatePct] = useState(0);
  const [updateDownloadedBytes, setUpdateDownloadedBytes] = useState(0);
  const [updateTotalBytes, setUpdateTotalBytes] = useState(0);
  const [updateStatusMsg, setUpdateStatusMsg] = useState<string | null>(null);
  const [widgetSyncTick, setWidgetSyncTick] = useState(0);
  const needsOnboarding = !store.state.articleship.hasCompletedOnboarding;

  const isNativeAndroid =
    typeof window !== 'undefined' && Boolean(window.CATrackerBridge?.isAndroidApp?.());
  const currentVersionName =
    (isNativeAndroid && window.CATrackerBridge?.getAppVersionName?.()) ||
    store.state.releaseConfig.currentVersion;
  const currentVersionCode =
    (isNativeAndroid && Number(window.CATrackerBridge?.getAppVersionCode?.())) || 0;

  // Automatically check https://github.com/mustarikul/ca-tracker for updates on app open
  useEffect(() => {
    if (needsOnboarding) return;
    const compareSemver = (a: string, b: string) => {
      const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
      const len = Math.max(pa.length, pb.length, 3);
      for (let i = 0; i < len; i++) {
        const da = pa[i] ?? 0;
        const db = pb[i] ?? 0;
        if (da !== db) return da > db ? 1 : -1;
      }
      return 0;
    };

    const handleRelease = (info: AvailableUpdateInfo) => {
      const isNewer =
        currentVersionCode > 0 && info.versionCode > 0
          ? info.versionCode > currentVersionCode
          : compareSemver(info.version, currentVersionName) > 0;
      if (isNewer && info.apkUrl) {
        setAvailableUpdate(info);
        triggerHaptic('confirm', 14);
      }
    };

    const onNativeResult = (ev: Event) => {
      const d = (ev as CustomEvent<AvailableUpdateInfo & {ok?: boolean}>).detail;
      if (d?.ok && d.version && d.apkUrl) {
        handleRelease({
          version: d.version,
          versionCode: Number(d.versionCode) || 0,
          apkAsset: d.apkAsset,
          apkUrl: d.apkUrl,
          releaseNotes: d.releaseNotes,
          changelog: Array.isArray(d.changelog) ? d.changelog : undefined,
        });
      }
    };

    if (isNativeAndroid && window.CATrackerBridge?.fetchReleaseMetadata) {
      window.addEventListener('catracker-update-check-result', onNativeResult);
      const timer = setTimeout(() => {
        window.CATrackerBridge?.fetchReleaseMetadata?.('mustarikul/ca-tracker');
      }, 900);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('catracker-update-check-result', onNativeResult);
      };
    }

    // Browser preview check via CORS-enabled GitHub REST API
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          'https://api.github.com/repos/mustarikul/ca-tracker/releases/latest',
          {headers: {Accept: 'application/vnd.github+json'}, cache: 'no-store'}
        );
        if (!res.ok || cancelled) return;
        const rel = (await res.json()) as {
          tag_name?: string;
          body?: string;
          assets?: {name?: string; browser_download_url?: string}[];
        };
        const tag = (rel.tag_name || '').replace(/^v/i, '').trim();
        const apkAsset = rel.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
        const apkUrl = apkAsset?.browser_download_url || '';
        if (!cancelled && tag && apkUrl) {
          handleRelease({
            version: tag,
            versionCode: 0,
            apkAsset: apkAsset?.name,
            apkUrl,
            releaseNotes: rel.body || '',
            changelog: extractChangelogItems(undefined, rel.body || ''),
          });
        }
      } catch {
        // silent fail when offline
      }
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needsOnboarding, isNativeAndroid, currentVersionCode, currentVersionName]);

  // Listen for native Android in-app APK download progress & install events
  useEffect(() => {
    if (!isNativeAndroid) return;
    const onProgress = (ev: Event) => {
      const d = (
        ev as CustomEvent<{percent?: number; downloadedBytes?: number; totalBytes?: number}>
      ).detail;
      setUpdatePhase('downloading');
      setUpdatePct(Number(d?.percent) || 0);
      setUpdateDownloadedBytes(Number(d?.downloadedBytes) || 0);
      setUpdateTotalBytes(Number(d?.totalBytes) || 0);
    };
    const onReady = () => {
      setUpdatePhase('ready');
      setUpdatePct(100);
      setUpdateStatusMsg('Installer opened. Tap Install on the Android prompt to finish.');
      triggerHaptic('confirm', 16);
    };
    const onPermNeeded = () => {
      setUpdatePhase('permissionNeeded');
      setUpdatePct(100);
      setUpdateStatusMsg(null);
      triggerHaptic('tap', 12);
    };
    const onError = (ev: Event) => {
      const d = (ev as CustomEvent<{message?: string}>).detail;
      setUpdatePhase('error');
      setUpdateStatusMsg(d?.message || 'Could not download update right now.');
      triggerHaptic('reject', 18);
    };
    window.addEventListener('catracker-update-progress', onProgress);
    window.addEventListener('catracker-update-ready', onReady);
    window.addEventListener('catracker-update-permission-needed', onPermNeeded);
    window.addEventListener('catracker-update-error', onError);
    return () => {
      window.removeEventListener('catracker-update-progress', onProgress);
      window.removeEventListener('catracker-update-ready', onReady);
      window.removeEventListener('catracker-update-permission-needed', onPermNeeded);
      window.removeEventListener('catracker-update-error', onError);
    };
  }, [isNativeAndroid]);

  const handleInstallPromptUpdate = (upd: AvailableUpdateInfo) => {
    setUpdateDismissed(false);
    setUpdateStatusMsg(null);
    if (isNativeAndroid && window.CATrackerBridge?.downloadAndInstallApk) {
      setUpdatePhase('downloading');
      setUpdatePct(0);
      setUpdateDownloadedBytes(0);
      setUpdateTotalBytes(0);
      window.CATrackerBridge.downloadAndInstallApk(
        upd.apkUrl,
        upd.apkAsset || `ca-tracker-v${upd.version}.apk`
      );
      return;
    }
    const a = document.createElement('a');
    a.href = upd.apkUrl;
    a.download = upd.apkAsset || `ca-tracker-v${upd.version}.apk`;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setUpdatePhase('ready');
    setUpdateStatusMsg('APK download started in your browser. Open it on Android to install.');
  };

  // Global Android hardware/gesture Back handler:
  // 1. Pop top open sheet, picker, confirm dialog, or onboarding step
  // 2. Otherwise jump back to Journey tab
  // 3. Only let Android close the app from the root Journey tab with no overlays open
  useEffect(() => {
    window.__caTrackerHandleBack = () => {
      if (runTopBackHandler()) return true;
      if (!needsOnboarding && activeTab !== 'journey') {
        setActiveTab('journey');
        return true;
      }
      return false;
    };
    return () => {
      window.__caTrackerHandleBack = undefined;
    };
  }, [activeTab, needsOnboarding]);

  // Authoritative Quiet Mode / DND lifecycle across the entire app:
  // DND stays active ONLY when Quiet Mode is enabled AND a timer (Deep Focus / Stopwatch) is running.
  const anyFocusTimerRunning = Boolean(
    store.state.focusTimers?.deepWork?.running ||
      store.state.focusTimers?.stopwatch?.running ||
      store.state.focusTimer.running
  );
  useEffect(() => {
    if (!isNativeAndroid || !window.CATrackerBridge?.setDndEnabled) return;
    const hasAccess = Boolean(window.CATrackerBridge.hasDndPermission?.());
    if (!hasAccess) return;
    const shouldBeOn = Boolean(store.state.studyDndEnabled) && anyFocusTimerRunning;
    window.CATrackerBridge.setDndEnabled(shouldBeOn);
  }, [isNativeAndroid, store.state.studyDndEnabled, anyFocusTimerRunning]);

  // Listen for native Android widget deep-link tab routing
  useEffect(() => {
    const onOpenTab = (ev: Event) => {
      const requested = (ev as CustomEvent<{tab?: string}>).detail?.tab;
      if (!requested || needsOnboarding) return;
      const validTabs: AppTab[] = ['journey', 'papers', 'sessions', 'study', 'settings'];
      if (validTabs.includes(requested as AppTab)) {
        navigateTab(requested as AppTab);
      }
    };
    window.addEventListener('catracker-open-tab', onOpenTab);
    return () => window.removeEventListener('catracker-open-tab', onOpenTab);
  }, [needsOnboarding]);

  // Allow native Android lifecycle hooks (onResume / onPageFinished) to request an immediate widget sync
  useEffect(() => {
    const onRequestSync = () => setWidgetSyncTick((n) => n + 1);
    window.addEventListener('catracker-request-widget-sync', onRequestSync);
    return () => window.removeEventListener('catracker-request-widget-sync', onRequestSync);
  }, []);

  // Sync all 4 live home screen widgets to native Android SharedPreferences.
  // CRITICAL: Always invoke @JavascriptInterface methods directly on window.CATrackerBridge;
  // detaching them into local variables throws "Illegal invocation" in Android WebView.
  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.CATrackerBridge : undefined;
    if (!bridge || (!bridge.syncAllWidgets && !bridge.syncWidget)) return;

    const now = new Date();
    const art = computeArticleshipSummary(store.state.articleship, now);
    const daysVal = art.status === 'upcoming' ? art.daysUntilStart : art.daysLeft;
    const daysLabel =
      art.status === 'completed'
        ? 'complete'
        : art.status === 'upcoming'
        ? 'to start'
        : art.status === 'endedPending'
        ? 'ended'
        : 'days left';
    const hasArtDates = Boolean(
      store.state.articleship.startDate && store.state.articleship.endDate
    );
    const dates = hasArtDates
      ? `${formatShortDate(store.state.articleship.startDate)} – ${formatDisplayDate(store.state.articleship.endDate)}`
      : 'Open app to set dates';
    const statusText =
      art.status === 'completed' ? 'Completed' : `${Math.round(art.progressPct)}% elapsed`;

    const upcoming = getActiveUpcomingSession(store.state.sessions, now);
    const countdown = upcoming ? getUpcomingSessionCountdown(upcoming.startDate, now) : null;

    const shiftISO = (base: string, delta: number) => {
      const [y, m, d] = base.split('-').map((n) => parseInt(n, 10));
      const dt = new Date(y, (m || 1) - 1, d || 1);
      dt.setDate(dt.getDate() + delta);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };

    const todayStr = todayISO();
    const minsByDate = new Map<string, number>();
    for (const log of store.state.studyLogs) {
      minsByDate.set(log.date, (minsByDate.get(log.date) || 0) + log.durationMinutes);
    }

    const days: {label: string; mins: number; isToday: boolean}[] = [];
    let weekMins = 0;
    let activeDays = 0;
    for (let i = -6; i <= 0; i++) {
      const iso = shiftISO(todayStr, i);
      const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const mins = minsByDate.get(iso) || 0;
      weekMins += mins;
      if (mins > 0) activeDays += 1;
      days.push({
        label: dt.toLocaleDateString('en-US', {weekday: 'narrow'}),
        mins,
        isToday: i === 0,
      });
    }

    let streak = 0;
    let cursor = (minsByDate.get(todayStr) || 0) > 0 ? 0 : -1;
    while (streak < 365) {
      if ((minsByDate.get(shiftISO(todayStr, cursor)) || 0) > 0) {
        streak += 1;
        cursor -= 1;
      } else {
        break;
      }
    }

    const statuses = computePaperStatuses(store.state.sessions);
    const passed = ICAB_PAPERS.filter((p) => statuses[p.id]?.isPassed).length;
    const countLevel = (level: PaperLevel) => {
      const list = ICAB_PAPERS.filter((p) => p.level === level);
      return {
        done: list.filter((p) => statuses[p.id]?.isPassed).length,
        total: list.length,
      };
    };
    const cert = countLevel('Certificate');
    const prof = countLevel('Professional');
    const adv = countLevel('Advanced');
    const failures = store.state.sessions.reduce(
      (sum, s) =>
        sum +
        s.entries.filter(
          (e) => e.status === 'graded' && e.grade && GRADE_DEFS[e.grade].goesToHallOfShame
        ).length,
      0
    );

    const themeDef = COLOR_THEME_BY_ID[store.state.colorPalette] || COLOR_THEME_BY_ID.ca;
    let lightTokens: WidgetThemeTokens = {...themeDef.light};
    let darkTokens: WidgetThemeTokens = {...themeDef.dark};

    if (store.state.colorPalette === 'system' && window.CATrackerBridge?.getDynamicColorsJson) {
      try {
        const rawDyn = window.CATrackerBridge.getDynamicColorsJson();
        if (rawDyn) {
          const parsed = JSON.parse(rawDyn) as {
            light?: Record<string, string>;
            dark?: Record<string, string>;
          };
          const mapVars = (
            base: WidgetThemeTokens,
            vars?: Record<string, string>
          ): WidgetThemeTokens => {
            if (!vars) return base;
            return {
              ...base,
              bgPrimary: vars['--m3-primary-container'] || base.bgPrimary,
              onPrimary: vars['--m3-on-primary-container'] || base.onPrimary,
              onPrimaryMuted: vars['--m3-primary'] || base.onPrimaryMuted,
              bgSurface: vars['--m3-surface-container-low'] || base.bgSurface,
              surfaceHigh: vars['--m3-surface-container-high'] || base.surfaceHigh,
              onSurface: vars['--m3-on-surface'] || base.onSurface,
              onSurfaceMuted: vars['--m3-on-surface-variant'] || base.onSurfaceMuted,
              bgSecondary: vars['--m3-secondary-container'] || base.bgSecondary,
              onSecondary: vars['--m3-on-secondary-container'] || base.onSecondary,
              bgTertiary: vars['--m3-tertiary-container'] || base.bgTertiary,
              onTertiary: vars['--m3-on-tertiary-container'] || base.onTertiary,
              accent: vars['--m3-primary'] || base.accent,
              onAccent: vars['--m3-on-primary'] || base.onAccent,
              track: vars['--m3-surface-container-highest'] || base.track,
            };
          };
          lightTokens = mapVars(lightTokens, parsed.light);
          darkTokens = mapVars(darkTokens, parsed.dark);
        }
      } catch {
        // Fallback to curated system tokens
      }
    }

    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      store.state.themeMode === 'dark' || (store.state.themeMode === 'system' && prefersDark);

    try {
      const payload = JSON.stringify({
        theme: {
          palette: store.state.colorPalette,
          mode: store.state.themeMode,
          isDark,
          light: lightTokens,
          dark: darkTokens,
        },
        articleship: {
          firm: store.state.articleship.firmName || 'ICAB Training Period',
          dates,
          startDateIso: store.state.articleship.startDate || '',
          endDateIso: store.state.articleship.endDate || '',
          confirmedComplete: Boolean(store.state.articleship.confirmedComplete),
          daysValue: daysVal,
          daysLabel,
          progressPct: art.progressPct,
          statusText,
          elapsedDays: art.elapsedDays,
          totalDays: art.totalDays,
        },
        exam: {
          hasSession: Boolean(upcoming),
          name: upcoming?.name || 'No sitting scheduled',
          dateLabel: upcoming?.startDate ? formatShortDate(upcoming.startDate) : 'Date TBA',
          startDateIso: upcoming?.startDate || '',
          daysLeft: countdown ? countdown.days : 0,
          ended: Boolean(countdown?.isPast),
          targetCount: upcoming?.entries.length || 0,
        },
        rhythm: {
          todayIso: todayStr,
          todayMins: minsByDate.get(todayStr) || 0,
          weekMins,
          streak,
          activeDays,
          days,
        },
        papers: {
          passed,
          total: ICAB_PAPERS.length,
          certDone: cert.done,
          certTotal: cert.total,
          profDone: prof.done,
          profTotal: prof.total,
          advDone: adv.done,
          advTotal: adv.total,
          failures,
        },
      });
      if (window.CATrackerBridge?.syncAllWidgets) {
        window.CATrackerBridge.syncAllWidgets(payload);
      } else if (window.CATrackerBridge?.syncWidget) {
        window.CATrackerBridge.syncWidget(
          store.state.articleship.firmName || 'ICAB Training Period',
          dates,
          daysVal,
          daysLabel,
          art.progressPct,
          statusText,
          art.elapsedDays,
          art.totalDays
        );
      }
    } catch (err) {
      console.warn('CATracker widget sync failed:', err);
    }
  }, [
    store.state.articleship,
    store.state.sessions,
    store.state.studyLogs,
    store.state.themeMode,
    store.state.colorPalette,
    widgetSyncTick,
  ]);

  const handleOpenPapersLevel = (level: PaperLevel) => {
    setPapersLevel(level);
    navigateTab('papers');
  };

  const handleOpenPaperChecklist = (paperId: string) => {
    const p = PAPER_BY_ID[paperId];
    if (p) setPapersLevel(p.level);
    setOpenPaperId(paperId);
    navigateTab('papers');
  };

  const screenAnimClass =
    tabDirection === 'right'
      ? 'animate-m3-tab-right'
      : tabDirection === 'left'
      ? 'animate-m3-tab-left'
      : '';

  const screenContent = needsOnboarding ? (
    <FirstRunSetup
      state={store.state}
      onComplete={(payload) => {
        store.completeFirstTimeSetup(payload);
        setTabDirection('none');
        setActiveTab('journey');
      }}
      onImportBackup={store.importJson}
      onRestoredFromBackup={() => {
        setTabDirection('none');
        setActiveTab('journey');
      }}
    />
  ) : (
    <div key={activeTab} className={screenAnimClass}>
      {activeTab === 'journey' && (
        <JourneyScreen
          state={store.state}
          onNavigate={navigateTab}
          onOpenPapersLevel={handleOpenPapersLevel}
          onOpenPaperChecklist={handleOpenPaperChecklist}
          onUpdateArticleship={store.updateArticleshipDates}
          onToggleArticleshipConfirm={store.toggleArticleshipConfirm}
          onUpdateSessionDate={store.updateUpcomingSessionDate}
          onUpdateSession={store.updateExamSession}
          onCreateUpcomingSession={(name, startDate) => {
            store.addExamSession(name, startDate, true);
          }}
          onSetActiveUpcoming={store.setActiveUpcomingSession}
          onOpenSessionsResults={() => {
            setSessionsInitialTab('results');
            navigateTab('sessions');
          }}
        />
      )}

      {activeTab === 'papers' && (
        <PapersScreen
          state={store.state}
          activeLevel={papersLevel}
          onChangeLevel={setPapersLevel}
          onToggleChapterPart={store.toggleChapterPart}
          onTogglePastPaper={store.togglePastPaper}
          onSetPastPaperTarget={store.setPastPaperTarget}
          onSetTargetHours={store.setPaperTargetHours}
          onSetActiveRound={store.setActiveRoundView}
          onStartRevisionRound={(paperId) => store.startRevisionRound(paperId)}
          onDeleteRevisionRound={store.deleteRevisionRound}
          onAddPastPaperSession={store.addPastPaperSession}
          onRemovePastPaperSession={(label) => store.deleteUniversalSession(label, true)}
          onAddAdditionalMaterial={store.addAdditionalMaterial}
          onToggleAdditionalMaterial={store.toggleAdditionalMaterial}
          onDeleteAdditionalMaterial={store.deleteAdditionalMaterial}
          initialOpenPaperId={openPaperId}
          onClearInitialOpenPaper={() => setOpenPaperId(null)}
        />
      )}

      {activeTab === 'sessions' && (
        <SessionsScreen
          state={store.state}
          initialTab={sessionsInitialTab}
          onClearInitialTab={() => setSessionsInitialTab(undefined)}
          onUpdateSessionDate={store.updateUpcomingSessionDate}
          onUpdateSession={store.updateExamSession}
          onUpsertEntry={store.upsertSessionEntry}
          onRemoveEntry={store.removeSessionEntry}
          onAddSession={(name, startDate, isUpcoming, extras) =>
            store.addExamSession(name, startDate, Boolean(isUpcoming), extras)
          }
          onAddSessionLabel={store.addPastPaperSession}
          onSetActiveUpcoming={store.setActiveUpcomingSession}
          onAddImprovement={store.addImprovementPoint}
          onToggleImprovement={store.toggleImprovementPoint}
          onDeleteImprovement={store.deleteImprovementPoint}
          onOpenPaperChecklist={handleOpenPaperChecklist}
        />
      )}

      {activeTab === 'study' && (
        <StudyScreen
          state={store.state}
          onSetFocusConfig={store.setFocusConfig}
          onStartPause={store.startPauseFocusTimer}
          onReset={store.resetFocusTimer}
          onCompleteFocusWithObjectives={store.completeFocusSessionWithObjectives}
          onSetStudyDndEnabled={store.setStudyDndEnabled}
          onAddLog={store.addStudyLog}
          onUpdateLog={store.updateStudyLog}
          onDeleteLog={store.deleteStudyLog}
          onAddAdditionalMaterial={store.addAdditionalMaterial}
          onToggleAdditionalMaterial={store.toggleAdditionalMaterial}
          onDeleteAdditionalMaterial={store.deleteAdditionalMaterial}
          onAddPastPaperSession={store.addPastPaperSession}
          onSetTargetHours={store.setPaperTargetHours}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsScreen
          state={store.state}
          onUpdatePersonalInfo={store.updatePersonalInfo}
          onSetTheme={store.setThemeMode}
          onSetColorPalette={store.setColorPalette}
          onSetFontSize={store.setFontSize}
          onUpdateReleaseConfig={store.updateReleaseConfig}
          onAddExamSession={store.addExamSession}
          onDeleteExamSession={store.deleteExamSession}
          onSetActiveUpcoming={store.setActiveUpcomingSession}
          onAddSessionLabel={store.addPastPaperSession}
          onRenameSessionLabel={store.renamePastPaperSession}
          onReorderSessionLabel={store.reorderPastPaperSession}
          onDeleteSessionLabel={store.deleteUniversalSession}
          onExport={store.exportJson}
          onImport={store.importJson}
          onResetAll={store.resetAllData}
        />
      )}
    </div>
  );

  // Full-screen native layout inside the compiled Android APK (no desktop bezel or side preview)
  if (isNativeAndroid) {
    return (
      <div
        className="relative min-h-[100dvh] w-full flex flex-col"
        style={{backgroundColor: 'var(--m3-surface)', color: 'var(--m3-on-surface)'}}
      >
        <div
          className="flex-1 overflow-y-auto overflow-x-hidden px-4 pt-2"
          style={{paddingBottom: 'calc(104px + max(24px, env(safe-area-inset-bottom, 0px)))'}}
        >
          {screenContent}
        </div>

        {!needsOnboarding && (
          <M3FloatingNav activeTab={activeTab} onSelectTab={navigateTab} />
        )}

        <UpdatePromptModal
          currentVersion={currentVersionName}
          update={updateDismissed ? null : availableUpdate}
          phase={updatePhase}
          progressPct={updatePct}
          downloadedBytes={updateDownloadedBytes}
          totalBytes={updateTotalBytes}
          statusMessage={updateStatusMsg}
          onDismiss={() => setUpdateDismissed(true)}
          onInstall={handleInstallPromptUpdate}
          onGrantPermission={() => window.CATrackerBridge?.openInstallPermissionSettings?.()}
          onLaunchInstaller={() => window.CATrackerBridge?.installDownloadedApk?.()}
        />
      </div>
    );
  }

  // Side-by-side preview window in browser (Pixel 8a phone + live home screen widgets)
  return (
    <div
      className="min-h-screen flex flex-col"
      style={{backgroundColor: 'var(--studio-bg)', color: 'var(--m3-on-surface)'}}
    >
      <header
        className="sticky top-0 z-40 backdrop-blur-xl border-b"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--studio-surface) 88%, transparent)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateTab('journey')}
            className="text-[19px] font-extrabold font-display tracking-tight whitespace-nowrap shrink-0"
          >
            CA Tracker
          </button>

          <nav className="hidden md:flex items-center gap-6 text-[14px] font-medium">
            {NAV_ITEMS.map((link) => {
              const active = activeTab === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigateTab(link.id)}
                  className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                    active ? 'font-semibold border-b-2' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{
                    borderColor: active ? 'var(--m3-primary)' : 'transparent',
                    color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                  }}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={store.exportJson}
            className="h-9 px-4 rounded-full text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 press-scale transition-transform"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            Export backup
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-7 lg:py-9">
        <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-8 lg:gap-12 items-start">
          <div className="flex flex-col items-center">
            <Pixel8aFrame
              activeTab={activeTab}
              onSelectTab={navigateTab}
              focusTimer={store.state.focusTimer}
              hideNav={needsOnboarding}
            >
              {screenContent}
            </Pixel8aFrame>
            <p
              className="text-[12px] mt-3.5 text-center"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Pixel 8a · Android 17 · com.catracker.app
            </p>
          </div>

          <div className="min-w-0 lg:pt-2">
            <WidgetsShowcase
              state={store.state}
              onNavigatePhone={navigateTab}
              onStartPauseTimer={() => store.startPauseFocusTimer()}
              onResetTimer={() => store.resetFocusTimer()}
            />
          </div>
        </div>
      </main>

      <UpdatePromptModal
        currentVersion={currentVersionName}
        update={updateDismissed ? null : availableUpdate}
        phase={updatePhase}
        progressPct={updatePct}
        downloadedBytes={updateDownloadedBytes}
        totalBytes={updateTotalBytes}
        statusMessage={updateStatusMsg}
        onDismiss={() => setUpdateDismissed(true)}
        onInstall={handleInstallPromptUpdate}
        onGrantPermission={() => window.CATrackerBridge?.openInstallPermissionSettings?.()}
        onLaunchInstaller={() => window.CATrackerBridge?.installDownloadedApk?.()}
      />
    </div>
  );
}
