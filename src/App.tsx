import {useEffect, useState} from 'react';
import {
  BookOpen,
  CalendarDays,
  Compass,
  Download,
  Settings,
  Timer,
} from 'lucide-react';
import {Pixel8aFrame} from './components/phone/Pixel8aFrame';
import {FirstRunSetup} from './components/screens/FirstRunSetup';
import {JourneyScreen} from './components/screens/JourneyScreen';
import {PapersScreen} from './components/screens/PapersScreen';
import {SessionsScreen} from './components/screens/SessionsScreen';
import {SettingsScreen} from './components/screens/SettingsScreen';
import {StudyScreen} from './components/screens/StudyScreen';
import {WidgetsShowcase} from './components/widgets/WidgetsShowcase';
import {
  AvailableUpdateInfo,
  UpdateModalPhase,
  UpdatePromptModal,
} from './components/m3/UpdatePromptModal';
import {PAPER_BY_ID} from './data/icabCurriculum';
import {useTrackerStore} from './store/useTrackerStore';
import {AppTab, PaperLevel} from './types/icab';
import {runTopBackHandler} from './utils/backStack';
import {triggerHaptic} from './utils/haptics';
import {
  computeArticleshipSummary,
  formatDisplayDate,
  formatShortDate,
} from './utils/calculations';

const NAV_ITEMS: {id: AppTab; label: string; icon: typeof Compass}[] = [
  {id: 'journey', label: 'Journey', icon: Compass},
  {id: 'papers', label: 'Papers', icon: BookOpen},
  {id: 'sessions', label: 'Sessions', icon: CalendarDays},
  {id: 'study', label: 'Study', icon: Timer},
  {id: 'settings', label: 'Settings', icon: Settings},
];

export default function App() {
  const store = useTrackerStore();
  const [activeTab, setActiveTab] = useState<AppTab>('journey');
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

  // Sync live articleship state to the native Android Home Screen widget
  useEffect(() => {
    const sync = window.CATrackerBridge?.syncWidget;
    if (!sync) return;
    const summary = computeArticleshipSummary(store.state.articleship);
    const daysVal = summary.status === 'upcoming' ? summary.daysUntilStart : summary.daysLeft;
    const daysLabel =
      summary.status === 'completed'
        ? 'complete'
        : summary.status === 'upcoming'
        ? 'to start'
        : summary.status === 'endedPending'
        ? 'ended'
        : 'days left';
    const dates = `${formatShortDate(store.state.articleship.startDate)} – ${formatDisplayDate(store.state.articleship.endDate)}`;
    const statusText =
      summary.status === 'completed'
        ? 'Completed'
        : `${Math.round(summary.progressPct)}% elapsed`;
    try {
      sync(
        store.state.articleship.firmName || 'ICAB Training Period',
        dates,
        daysVal,
        daysLabel,
        summary.progressPct,
        statusText,
        summary.elapsedDays,
        summary.totalDays
      );
    } catch {
      // ignore bridge errors on non-native environments
    }
  }, [store.state.articleship]);

  const handleOpenPapersLevel = (level: PaperLevel) => {
    setPapersLevel(level);
    setActiveTab('papers');
  };

  const handleOpenPaperChecklist = (paperId: string) => {
    const p = PAPER_BY_ID[paperId];
    if (p) setPapersLevel(p.level);
    setOpenPaperId(paperId);
    setActiveTab('papers');
  };

  const screenContent = needsOnboarding ? (
    <FirstRunSetup
      state={store.state}
      onComplete={(payload) => {
        store.completeFirstTimeSetup(payload);
        setActiveTab('journey');
      }}
      onImportBackup={store.importJson}
      onRestoredFromBackup={() => setActiveTab('journey')}
    />
  ) : (
    <>
      {activeTab === 'journey' && (
        <JourneyScreen
          state={store.state}
          onNavigate={setActiveTab}
          onOpenPapersLevel={handleOpenPapersLevel}
          onOpenPaperChecklist={handleOpenPaperChecklist}
          onUpdateArticleship={store.updateArticleshipDates}
          onToggleArticleshipConfirm={store.toggleArticleshipConfirm}
          onUpdateSessionDate={store.updateUpcomingSessionDate}
          onUpdateSession={store.updateExamSession}
          onOpenSessionsResults={() => {
            setSessionsInitialTab('results');
            setActiveTab('sessions');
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
          onRemovePastPaperSession={store.removePastPaperSession}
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
          onAddSession={(name, startDate, isUpcoming) =>
            store.addExamSession(name, startDate, Boolean(isUpcoming))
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
          onUpdateReleaseConfig={store.updateReleaseConfig}
          onAddSessionLabel={store.addPastPaperSession}
          onRenameSessionLabel={store.renamePastPaperSession}
          onReorderSessionLabel={store.reorderPastPaperSession}
          onDeleteSessionLabel={store.deleteUniversalSession}
          onExport={store.exportJson}
          onImport={store.importJson}
          onResetAll={store.resetAllData}
        />
      )}
    </>
  );

  // Full-screen native layout inside the compiled Android APK (no desktop bezel or side preview)
  if (isNativeAndroid) {
    return (
      <div
        className="relative min-h-screen w-full flex flex-col"
        style={{backgroundColor: 'var(--m3-surface)', color: 'var(--m3-on-surface)'}}
      >
        <div className="flex-1 overflow-y-auto px-4 pt-2 pb-24">{screenContent}</div>

        {!needsOnboarding && (
          <div className="pointer-events-none fixed bottom-4 left-3 right-3 z-40 flex justify-center">
            <nav
              aria-label="Primary navigation"
              className="pointer-events-auto flex items-center justify-between w-full max-w-md px-1.5 py-1.5 rounded-full shadow-[0_12px_28px_-8px_rgba(0,0,0,0.28)] border backdrop-blur-xl"
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--m3-surface-container-highest) 94%, transparent)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id !== activeTab) triggerHaptic('tap', 8);
                      setActiveTab(item.id);
                    }}
                    className={`relative flex-1 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all motion-spring press-scale ${
                      active ? 'font-bold' : 'font-medium opacity-75'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--m3-primary-container)' : 'transparent',
                      color: active ? 'var(--m3-on-primary-container)' : 'var(--m3-on-surface)',
                    }}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] ${active ? 'stroke-[2.3]' : 'stroke-[1.9]'}`}
                    />
                    <span className="text-[9.5px] leading-none whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>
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
            onClick={() => setActiveTab('journey')}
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
                  onClick={() => setActiveTab(link.id)}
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
              onSelectTab={setActiveTab}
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
              onNavigatePhone={setActiveTab}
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
