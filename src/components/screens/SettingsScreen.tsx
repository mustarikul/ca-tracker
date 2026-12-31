import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  ListOrdered,
  Mail,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Star,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-react';
import {COLOR_THEMES} from '../../data/colorThemes';
import {INITIAL_PAST_PAPER_SESSIONS} from '../../data/icabCurriculum';
import {ColorPalette, ExamSessionRecord, FontSizeOption, ThemeMode, TrackerState} from '../../types/icab';
import {
  buildPastPaperArchive,
  canBeActiveUpcomingSession,
  formatDisplayDate,
  getSessionReferenceCounts,
  inferSessionStartDateFromName,
  isUnknownSessionLabel,
} from '../../utils/calculations';
import {extractChangelogItems} from '../../utils/changelog';
import {triggerHaptic} from '../../utils/haptics';
import {
  ContainedLoader,
  ExpressiveProgress,
  M3SegmentedTabs,
  PhoneBottomSheet,
} from '../m3/M3Controls';
import {M3ConfirmDialog} from '../m3/M3Pickers';

interface SettingsScreenProps {
  state: TrackerState;
  onUpdatePersonalInfo: (
    patch: Partial<
      Pick<TrackerState['articleship'], 'fullName' | 'icabRegNo' | 'firmName' | 'principalName'>
    >
  ) => void;
  onSetTheme: (mode: ThemeMode) => void;
  onSetColorPalette: (palette: ColorPalette) => void;
  onSetFontSize: (size: FontSizeOption) => void;
  onUpdateReleaseConfig: (patch: Partial<TrackerState['releaseConfig']>) => void;
  onAddExamSession: (
    name: string,
    startDate: string,
    isUpcoming?: boolean,
    extras?: {endDate?: string}
  ) => string;
  onDeleteExamSession: (sessionId: string, strategy: 'reassign' | 'removeRefs') => void;
  onSetActiveUpcoming: (sessionId: string) => boolean;
  onAddSessionLabel: (label: string) => void;
  onRenameSessionLabel: (oldLabel: string, newLabel: string) => boolean;
  onReorderSessionLabel: (label: string, direction: 'up' | 'down') => void;
  onDeleteSessionLabel: (label: string, removeRefs?: boolean) => void;
  onExport: () => void;
  onImport: (text: string) => {ok: boolean; message: string};
  onResetAll: () => void;
}

interface RemoteReleaseInfo {
  version: string;
  versionCode: number;
  apkAsset?: string;
  apkUrl?: string;
  releaseNotes?: string;
  changelog?: string[];
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

const OFFICIAL_REPO_SLUG = 'mustarikul/ca-tracker';
const FEEDBACK_EMAIL = 'mustarikulislam@gmail.com';

export function SettingsScreen({
  state,
  onUpdatePersonalInfo,
  onSetTheme,
  onSetColorPalette,
  onSetFontSize,
  onUpdateReleaseConfig,
  onAddExamSession,
  onDeleteExamSession,
  onSetActiveUpcoming,
  onAddSessionLabel,
  onRenameSessionLabel,
  onReorderSessionLabel,
  onDeleteSessionLabel,
  onExport,
  onImport,
  onResetAll,
}: SettingsScreenProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  // App update state (real GitHub Releases + native APK installer bridge)
  const isNativeAndroid =
    typeof window !== 'undefined' && Boolean(window.CATrackerBridge?.isAndroidApp?.());
  const nativeVersionName =
    (isNativeAndroid && window.CATrackerBridge?.getAppVersionName?.()) ||
    state.releaseConfig.currentVersion;
  const nativeVersionCode =
    (isNativeAndroid && Number(window.CATrackerBridge?.getAppVersionCode?.())) || 0;

  const [updateState, setUpdateState] = useState<
    | 'idle'
    | 'checking'
    | 'upToDate'
    | 'available'
    | 'downloading'
    | 'permissionNeeded'
    | 'ready'
    | 'error'
  >('idle');
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [remoteRelease, setRemoteRelease] = useState<RemoteReleaseInfo | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);

  // Personal info edit bottom sheet (details stay private behind button)
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.articleship.fullName);
  const [regDraft, setRegDraft] = useState(state.articleship.icabRegNo);
  const [firmDraft, setFirmDraft] = useState(state.articleship.firmName);
  const [principalDraft, setPrincipalDraft] = useState(state.articleship.principalName);

  // Exam sittings & Past paper archive manager state
  const [sittingsExpanded, setSittingsExpanded] = useState(false);
  const [newSittingName, setNewSittingName] = useState('');
  const [sittingToDelete, setSittingToDelete] = useState<ExamSessionRecord | null>(null);
  const [sessionManagerExpanded, setSessionManagerExpanded] = useState(false);
  const [newUniversalSession, setNewUniversalSession] = useState('');
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);

  // Reset confirmation dialog (5-second safety countdown)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  // Listen for native Android backup save confirmation
  useEffect(() => {
    const onSaved = (ev: Event) => {
      const detail = (ev as CustomEvent<{ok?: boolean; filename?: string}>).detail;
      if (detail?.ok) {
        setBackupFeedback(`Backup saved${detail.filename ? `: ${detail.filename}` : ''}`);
      } else {
        setBackupFeedback('Backup export cancelled.');
      }
      setTimeout(() => setBackupFeedback(null), 3200);
    };
    window.addEventListener('catracker-backup-saved', onSaved);
    return () => window.removeEventListener('catracker-backup-saved', onSaved);
  }, []);

  // Listen for native Android APK update check / progress / permission / installer events
  useEffect(() => {
    const evaluateRelease = (data: RemoteReleaseInfo) => {
      setRemoteRelease(data);
      onUpdateReleaseConfig({lastCheckedAt: new Date().toLocaleTimeString()});
      const isNewer =
        nativeVersionCode > 0 && data.versionCode > 0
          ? data.versionCode > nativeVersionCode
          : compareSemver(data.version, nativeVersionName) > 0;

      if (isNewer && data.apkUrl) {
        setUpdateState('available');
        triggerHaptic('confirm', 14);
      } else {
        setUpdateState('upToDate');
        setUpdateMessage(`You are on the latest version (v${nativeVersionName}).`);
      }
    };

    const onCheckResult = (ev: Event) => {
      const detail = (ev as CustomEvent<
        RemoteReleaseInfo & {ok?: boolean; error?: string}
      >).detail;
      if (!detail?.ok || !detail.version || !detail.apkUrl) {
        setUpdateState('error');
        setUpdateMessage(detail?.error || 'Could not check GitHub Releases right now.');
        triggerHaptic('reject', 18);
        return;
      }
      evaluateRelease({
        version: detail.version,
        versionCode: Number(detail.versionCode) || 0,
        apkAsset: detail.apkAsset,
        apkUrl: detail.apkUrl,
        releaseNotes: detail.releaseNotes,
        changelog: Array.isArray(detail.changelog) ? detail.changelog : undefined,
      });
    };

    const onProgress = (ev: Event) => {
      const d = (
        ev as CustomEvent<{percent?: number; downloadedBytes?: number; totalBytes?: number}>
      ).detail;
      setUpdateState('downloading');
      setDownloadPct(Number(d?.percent) || 0);
      const dl = Number(d?.downloadedBytes) || 0;
      const tot = Number(d?.totalBytes) || 0;
      setUpdateMessage(
        tot > 0
          ? `Downloading ${(dl / 1048576).toFixed(1)} / ${(tot / 1048576).toFixed(1)} MB`
          : 'Downloading update...'
      );
    };

    const onReady = () => {
      setUpdateState('ready');
      setDownloadPct(100);
      setUpdateMessage('Update downloaded. Tap Install update if the prompt did not open.');
      triggerHaptic('confirm', 16);
    };

    const onPermNeeded = () => {
      setUpdateState('permissionNeeded');
      setDownloadPct(100);
      setUpdateMessage('Allow “Install unknown apps” once to launch the installer.');
      triggerHaptic('tap', 12);
    };

    const onError = (ev: Event) => {
      const detail = (ev as CustomEvent<{message?: string}>).detail;
      setUpdateState('error');
      setUpdateMessage(detail?.message || 'Could not download update.');
      triggerHaptic('reject', 20);
    };

    window.addEventListener('catracker-update-check-result', onCheckResult);
    window.addEventListener('catracker-update-progress', onProgress);
    window.addEventListener('catracker-update-ready', onReady);
    window.addEventListener('catracker-update-permission-needed', onPermNeeded);
    window.addEventListener('catracker-update-error', onError);
    return () => {
      window.removeEventListener('catracker-update-check-result', onCheckResult);
      window.removeEventListener('catracker-update-progress', onProgress);
      window.removeEventListener('catracker-update-ready', onReady);
      window.removeEventListener('catracker-update-permission-needed', onPermNeeded);
      window.removeEventListener('catracker-update-error', onError);
    };
  }, [nativeVersionCode, nativeVersionName, onUpdateReleaseConfig]);

  const openProfileEditor = () => {
    triggerHaptic('tap', 8);
    setNameDraft(state.articleship.fullName);
    setRegDraft(state.articleship.icabRegNo);
    setFirmDraft(state.articleship.firmName);
    setPrincipalDraft(state.articleship.principalName);
    setProfileSheetOpen(true);
  };

  const saveProfile = () => {
    triggerHaptic('confirm', 12);
    onUpdatePersonalInfo({
      fullName: nameDraft.trim(),
      icabRegNo: regDraft.trim(),
      firmName: firmDraft.trim(),
      principalName: principalDraft.trim(),
    });
    setProfileSheetOpen(false);
  };

  const handleCheckUpdates = async () => {
    triggerHaptic('tap', 10);

    setUpdateState('checking');
    setUpdateMessage(null);
    setRemoteRelease(null);
    setDownloadPct(0);

    // Native Android path: runs HTTP directly in Kotlin (no WebView CORS issues, checks version.json + REST API fallback)
    if (isNativeAndroid && window.CATrackerBridge?.fetchReleaseMetadata) {
      window.CATrackerBridge.fetchReleaseMetadata(OFFICIAL_REPO_SLUG);
      return;
    }

    // Browser preview path: use GitHub Releases REST API (CORS enabled)
    try {
      const apiRes = await fetch(
        `https://api.github.com/repos/${OFFICIAL_REPO_SLUG}/releases/latest`,
        {
          headers: {Accept: 'application/vnd.github+json'},
          cache: 'no-store',
        }
      );
      if (apiRes.status === 404) {
        throw new Error(`No published GitHub release found for ${OFFICIAL_REPO_SLUG} yet.`);
      }
      if (!apiRes.ok) {
        throw new Error(`Could not reach GitHub Releases (HTTP ${apiRes.status}).`);
      }
      const rel = (await apiRes.json()) as {
        tag_name?: string;
        body?: string;
        assets?: {name?: string; browser_download_url?: string}[];
      };
      const tag = (rel.tag_name || '').replace(/^v/i, '').trim();
      const apkAsset = rel.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
      const apkUrl = apkAsset?.browser_download_url || '';
      if (!tag || !apkUrl) {
        throw new Error('Latest release does not contain an APK asset.');
      }

      const resolved: RemoteReleaseInfo = {
        version: tag,
        versionCode: 0,
        apkAsset: apkAsset?.name,
        apkUrl,
        releaseNotes: rel.body || '',
        changelog: extractChangelogItems(undefined, rel.body || ''),
      };
      setRemoteRelease(resolved);
      onUpdateReleaseConfig({lastCheckedAt: new Date().toLocaleTimeString()});

      if (compareSemver(resolved.version, nativeVersionName) > 0) {
        setUpdateState('available');
        triggerHaptic('confirm', 14);
      } else {
        setUpdateState('upToDate');
        setUpdateMessage(`You are on the latest version (v${nativeVersionName}).`);
      }
    } catch (err) {
      setUpdateState('error');
      setUpdateMessage(
        err instanceof Error ? err.message : 'Unable to reach GitHub Releases right now.'
      );
      triggerHaptic('reject', 18);
    }
  };

  const handleDownloadAndInstall = () => {
    if (!remoteRelease?.apkUrl) return;
    triggerHaptic('confirm', 14);
    if (isNativeAndroid && window.CATrackerBridge?.downloadAndInstallApk) {
      setUpdateState('downloading');
      setDownloadPct(0);
      setUpdateMessage('Starting download...');
      window.CATrackerBridge.downloadAndInstallApk(
        remoteRelease.apkUrl,
        remoteRelease.apkAsset || `ca-tracker-v${remoteRelease.version}.apk`
      );
      return;
    }
    const a = document.createElement('a');
    a.href = remoteRelease.apkUrl;
    a.download = remoteRelease.apkAsset || `ca-tracker-v${remoteRelease.version}.apk`;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setUpdateMessage('APK download started in browser. Open it on Android to install.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImport(String(reader.result || ''));
      setBackupFeedback(res.message);
      setTimeout(() => setBackupFeedback(null), 3200);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddUniversalSession = () => {
    const trimmed = newUniversalSession.trim();
    if (!trimmed) return;
    onAddSessionLabel(trimmed);
    setNewUniversalSession('');
  };

  const handleSaveRename = () => {
    if (!renameTarget) return;
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError('Session name cannot be empty.');
      return;
    }
    if (trimmed === renameTarget) {
      setRenameTarget(null);
      setRenameError(null);
      return;
    }
    const ok = onRenameSessionLabel(renameTarget, trimmed);
    if (!ok) {
      setRenameError('That session name already exists.');
      return;
    }
    setRenameTarget(null);
    setRenameDraft('');
    setRenameError(null);
  };

  const handleAddSitting = () => {
    const trimmed = newSittingName.trim();
    if (!trimmed) return;
    const inferredDate = inferSessionStartDateFromName(trimmed);
    const eligible = canBeActiveUpcomingSession({name: trimmed, startDate: inferredDate});
    onAddExamSession(trimmed, inferredDate, eligible && !state.sessions.some((s) => s.isUpcoming));
    setNewSittingName('');
  };

  const displayName = state.articleship.fullName?.trim() || 'ICAB Student';
  const displayMeta = [state.articleship.firmName?.trim(), state.articleship.icabRegNo?.trim()]
    .filter(Boolean)
    .join(' · ');
  const archiveItems = buildPastPaperArchive(
    state.sessions,
    state.customPastPaperLabels,
    INITIAL_PAST_PAPER_SESSIONS,
    state.pastPaperArchiveOrder
  );
  const visibleArchive = sessionManagerExpanded ? archiveItems : archiveItems.slice(0, 5);
  const visibleSittings = sittingsExpanded ? state.sessions : state.sessions.slice(0, 5);
  const sittingDeleteCounts = sittingToDelete
    ? getSessionReferenceCounts(state, sittingToDelete.name, sittingToDelete.id)
    : null;
  const archiveDeleteCounts = sessionToDelete
    ? getSessionReferenceCounts(state, sessionToDelete)
    : null;

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1">
        <h1 className="text-[24px] font-extrabold font-display tracking-tight">Settings</h1>
        <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
          Profile, theme, sessions, updates & backups
        </p>
      </div>

      {/* Personal Information (compact private entry -> opens edit sheet) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-[18px] flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--m3-primary-container)',
                color: 'var(--m3-on-primary-container)',
              }}
            >
              <UserRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold truncate">{displayName}</div>
              <div
                className="text-[11.5px] truncate"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {displayMeta || 'Personal information hidden'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={openProfileEditor}
            className="h-9 px-3.5 rounded-full text-[11.5px] font-bold flex items-center gap-1.5 shrink-0 press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-highest)',
              color: 'var(--m3-on-surface)',
            }}
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </button>
        </div>
        <div
          className="rounded-[16px] px-3 py-2 flex items-center gap-2 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--m3-success-container)',
            color: 'var(--m3-on-success-container)',
          }}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--m3-success)'}} />
          <span>Stored locally only — your personal info never leaves this phone.</span>
        </div>
      </section>

      {/* Appearance: Sliding Theme Tabs + Color Palette (CA / System Dynamic) */}
      <section
        className="rounded-[26px] p-4 space-y-3.5"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13.5px] font-bold font-display">Appearance</div>
        <M3SegmentedTabs<ThemeMode>
          options={[
            {id: 'system', label: 'System', icon: <Smartphone className="w-3.5 h-3.5" />},
            {id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" />},
            {id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" />},
          ]}
          value={state.themeMode}
          onChange={(mode) => onSetTheme(mode)}
          size="sm"
        />

        {/* Curated Material 3 Expressive Color Themes (syncs dynamically to home screen widgets) */}
        <div className="space-y-2.5 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold">Color theme</span>
            <span className="text-[10.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Syncs app &amp; widgets
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {COLOR_THEMES.map((opt) => {
              const active = state.colorPalette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap', 10);
                    onSetColorPalette(opt.id);
                  }}
                  className="p-2.5 rounded-[20px] border flex items-center gap-2.5 text-left transition-all press-scale"
                  style={{
                    backgroundColor: active
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-high)',
                    borderColor: active ? 'var(--m3-primary)' : 'transparent',
                    color: active
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface)',
                  }}
                >
                  <span
                    className="w-8 h-8 rounded-full shrink-0 overflow-hidden grid grid-cols-2 grid-rows-2 ring-1 ring-black/10"
                    aria-hidden="true"
                  >
                    {opt.id === 'system' ? (
                      <span
                        className="col-span-2 row-span-2"
                        style={{
                          background:
                            'conic-gradient(from 45deg, #2B5F7A, #C4E7FF, #605A7D, #146C43, #2B5F7A)',
                        }}
                      />
                    ) : (
                      <>
                        <span className="col-span-2" style={{backgroundColor: opt.swatchPrimary}} />
                        <span style={{backgroundColor: opt.swatchContainer}} />
                        <span style={{backgroundColor: opt.swatchTertiary}} />
                      </>
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold leading-tight truncate">{opt.label}</div>
                    <div className="text-[10px] opacity-75 truncate">{opt.desc}</div>
                  </div>
                  {active && (
                    <Check className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--m3-primary)'}} />
                  )}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-snug" style={{color: 'var(--m3-on-surface-variant)'}}>
            System matches your Android 12+ wallpaper palette. Home screen widgets update automatically to match your chosen theme.
          </p>
        </div>

        {/* Material 3 Expressive Font Size Control */}
        <div
          className="space-y-2.5 pt-3 border-t"
          style={{borderColor: 'var(--m3-outline-variant)'}}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold">Font size</span>
            <span className="text-[10.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              {state.fontSize === 'small'
                ? 'Compact'
                : state.fontSize === 'large'
                ? 'Comfortable'
                : 'Standard'}
            </span>
          </div>
          <M3SegmentedTabs<FontSizeOption>
            options={[
              {
                id: 'small',
                label: 'Small',
                icon: (
                  <span
                    className="font-bold leading-none font-display"
                    style={{fontSize: '11px'}}
                    aria-hidden="true"
                  >
                    A
                  </span>
                ),
              },
              {
                id: 'default',
                label: 'Default',
                icon: (
                  <span
                    className="font-bold leading-none font-display"
                    style={{fontSize: '13.5px'}}
                    aria-hidden="true"
                  >
                    A
                  </span>
                ),
              },
              {
                id: 'large',
                label: 'Large',
                icon: (
                  <span
                    className="font-bold leading-none font-display"
                    style={{fontSize: '16px'}}
                    aria-hidden="true"
                  >
                    A
                  </span>
                ),
              },
            ]}
            value={state.fontSize}
            onChange={(size) => onSetFontSize(size)}
            size="sm"
          />
          <div
            className="rounded-[20px] px-3.5 py-3 flex items-center justify-between gap-3"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <div className="min-w-0">
              <div className="text-[13px] font-bold font-display leading-snug truncate">
                Financial Management · 72% ready
              </div>
              <div
                className="text-[11px] leading-snug truncate"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                Next sitting · 121 days left
              </div>
            </div>
            <div
              className="w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0 font-bold font-display text-[13px]"
              style={{
                backgroundColor: 'var(--m3-primary-container)',
                color: 'var(--m3-on-primary-container)',
              }}
              aria-hidden="true"
            >
              Aa
            </div>
          </div>
        </div>
      </section>

      {/* Exam Sittings (single source of truth for real past, today & upcoming ICAB exams) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <Calendar className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold font-display">Exam sittings</div>
            <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Real past &amp; upcoming sittings ({state.sessions.length} total). Past sittings join your archive automatically.
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newSittingName}
            onChange={(e) => setNewSittingName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddSitting();
            }}
            placeholder="Add sitting (e.g., May 2027)"
            className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-highest)',
              color: 'var(--m3-on-surface)',
            }}
          />
          <button
            type="button"
            disabled={!newSittingName.trim()}
            onClick={handleAddSitting}
            className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1 shrink-0 press-scale disabled:opacity-45"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        {state.sessions.length === 0 ? (
          <div
            className="rounded-[16px] px-3.5 py-3 text-[11.5px]"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            No exam sittings added yet. Add May 2027 or any past/future sitting above or in the Sessions tab.
          </div>
        ) : (
          <div className="space-y-1.5">
            {visibleSittings.map((sitting) => {
              const isUnknown = isUnknownSessionLabel(sitting.name);
              const canActivate = canBeActiveUpcomingSession(sitting);
              const metaParts = [
                isUnknown ? 'Date unknown' : formatDisplayDate(sitting.startDate),
                sitting.isUpcoming
                  ? 'Active upcoming'
                  : canActivate
                  ? 'Upcoming'
                  : 'Past',
                sitting.entries.length > 0
                  ? `${sitting.entries.length} ${sitting.entries.length === 1 ? 'paper' : 'papers'}`
                  : null,
              ].filter(Boolean);
              return (
                <div
                  key={sitting.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-[16px]"
                  style={{
                    backgroundColor: sitting.isUpcoming
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-high)',
                    color: sitting.isUpcoming
                      ? 'var(--m3-on-primary-container)'
                      : 'var(--m3-on-surface)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold truncate">{sitting.name}</div>
                    <div
                      className="text-[10.5px] truncate opacity-80"
                    >
                      {metaParts.join(' · ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {canActivate && !sitting.isUpcoming && (
                      <button
                        type="button"
                        onClick={() => onSetActiveUpcoming(sitting.id)}
                        className="w-7 h-7 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 press-scale"
                        title="Set as active upcoming sitting"
                        aria-label={`Set ${sitting.name} as active upcoming`}
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setRenameTarget(sitting.name);
                        setRenameDraft(sitting.name);
                        setRenameError(null);
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 press-scale"
                      aria-label={`Rename ${sitting.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setSittingToDelete(sitting);
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 press-scale"
                      style={{color: 'var(--m3-error)'}}
                      aria-label={`Delete ${sitting.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {state.sessions.length > 5 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              setSittingsExpanded((v) => !v);
            }}
            className="w-full h-9 rounded-full text-[12px] font-bold press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-primary)',
            }}
          >
            {sittingsExpanded ? 'Show fewer' : `Show all ${state.sessions.length} sittings`}
          </button>
        )}
      </section>

      {/* Past Paper Archive (checklist pool for the rolling 10-paper readiness target) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: 'var(--m3-secondary-container)',
                color: 'var(--m3-on-secondary-container)',
              }}
            >
              <ListOrdered className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold font-display">Past paper archive</div>
              <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                Checklist pool for readiness ({archiveItems.length} total). Built-in archive + past sittings + custom mocks.
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newUniversalSession}
            onChange={(e) => setNewUniversalSession(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAddUniversalSession();
            }}
            placeholder="Add custom label (e.g., May 2018 or Mock A)"
            className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-highest)',
              color: 'var(--m3-on-surface)',
            }}
          />
          <button
            type="button"
            disabled={!newUniversalSession.trim()}
            onClick={handleAddUniversalSession}
            className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1 shrink-0 press-scale disabled:opacity-45"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="space-y-1.5">
          {visibleArchive.map((item) => {
            const idx = archiveItems.findIndex((a) => a.label === item.label);
            const isFirst = idx === 0;
            const isLast = idx === archiveItems.length - 1;
            const sourceTag =
              item.source === 'builtin'
                ? 'Built-in'
                : item.source === 'sitting'
                ? 'From sitting'
                : 'Custom';
            const canDelete = item.source === 'custom';
            return (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-[16px]"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  <span
                    className="text-[10.5px] font-bold tabular-nums-expressive w-5 text-center opacity-55 shrink-0"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold truncate">{item.label}</div>
                    <div
                      className="text-[10px]"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      {sourceTag}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => onReorderSessionLabel(item.label, 'up')}
                    className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-25 press-scale"
                    aria-label={`Move ${item.label} up`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => onReorderSessionLabel(item.label, 'down')}
                    className="w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-25 press-scale"
                    aria-label={`Move ${item.label} down`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {item.source !== 'builtin' && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setRenameTarget(item.label);
                        setRenameDraft(item.label);
                        setRenameError(null);
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 press-scale"
                      aria-label={`Rename ${item.label}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tap', 8);
                        setSessionToDelete(item.label);
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-80 hover:opacity-100 press-scale"
                      style={{color: 'var(--m3-error)'}}
                      aria-label={`Delete ${item.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {archiveItems.length > 5 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 8);
              setSessionManagerExpanded((v) => !v);
            }}
            className="w-full h-9 rounded-full text-[12px] font-bold press-scale"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-primary)',
            }}
          >
            {sessionManagerExpanded
              ? 'Show fewer'
              : `Show all ${archiveItems.length} archive items`}
          </button>
        )}
      </section>

      {/* Real App Updates (GitHub Releases + native APK installer bridge) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold font-display">App updates</div>
            <div
              className="text-[11.5px] tabular-nums-expressive"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Installed v{nativeVersionName}
              {nativeVersionCode > 0 ? ` (${nativeVersionCode})` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={updateState === 'checking' || updateState === 'downloading'}
            className="h-9 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale disabled:opacity-60 shrink-0"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updateState === 'checking' ? 'animate-spin' : ''}`} />
            Check
          </button>
        </div>

        <div
          className="w-full px-3.5 py-2.5 rounded-[18px] flex items-center justify-between gap-2 text-left"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          <div className="min-w-0">
            <div className="text-[10.5px] font-semibold" style={{color: 'var(--m3-on-surface-variant)'}}>
              Official release source
            </div>
            <div className="text-[12.5px] font-semibold truncate">
              github.com/{OFFICIAL_REPO_SLUG}
            </div>
          </div>
          <ShieldCheck
            className="w-4 h-4 shrink-0"
            style={{color: 'var(--m3-primary)'}}
          />
        </div>

        {updateState === 'checking' && (
          <ContainedLoader size="sm" label="Checking GitHub Releases..." />
        )}

        {updateState === 'downloading' && (
          <div
            className="rounded-[20px] p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <div className="flex items-center justify-between text-[12px] font-bold tabular-nums-expressive">
              <span>{updateMessage || 'Downloading update...'}</span>
              <span>{downloadPct}%</span>
            </div>
            <ExpressiveProgress value={downloadPct} height={8} />
          </div>
        )}

        {updateState === 'available' && remoteRelease && (
          <div
            className="rounded-[20px] p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-bold">
                Update v{remoteRelease.version} available
              </div>
              <span className="text-[10.5px] font-semibold opacity-75 tabular-nums-expressive">
                #{remoteRelease.versionCode}
              </span>
            </div>
            {(() => {
              const items = extractChangelogItems(
                remoteRelease.changelog,
                remoteRelease.releaseNotes
              );
              if (items.length > 0) {
                return (
                  <div className="space-y-1.5 pt-0.5">
                    <div className="text-[10.5px] font-bold opacity-80">What&apos;s new</div>
                    <ul className="space-y-1">
                      {items.map((item, idx) => (
                        <li
                          key={`${idx}-${item.slice(0, 14)}`}
                          className="flex items-start gap-2 text-[11.5px] leading-snug opacity-95"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full mt-[5px] shrink-0"
                            style={{backgroundColor: 'var(--m3-primary)'}}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              }
              if (remoteRelease.releaseNotes) {
                return (
                  <p className="text-[11.5px] opacity-90 leading-relaxed">
                    {remoteRelease.releaseNotes}
                  </p>
                );
              }
              return null;
            })()}
            <button
              type="button"
              onClick={handleDownloadAndInstall}
              className="w-full h-10 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              {isNativeAndroid ? (
                <>
                  <Download className="w-4 h-4" />
                  Download &amp; install
                </>
              ) : (
                <>
                  <ExternalLink className="w-4 h-4" />
                  Download APK
                </>
              )}
            </button>
          </div>
        )}

        {updateState === 'permissionNeeded' && (
          <div
            className="rounded-[20px] p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--m3-tertiary-container)',
              color: 'var(--m3-on-tertiary-container)',
            }}
          >
            <p className="text-[12px] font-semibold leading-relaxed">
              {updateMessage || 'Allow “Install unknown apps” once to launch the installer.'}
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('confirm', 12);
                window.CATrackerBridge?.openInstallPermissionSettings?.();
              }}
              className="w-full h-10 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              <Download className="w-4 h-4" />
              Allow &amp; install
            </button>
          </div>
        )}

        {(updateState === 'upToDate' || updateState === 'ready') && updateMessage && (
          <div
            className="rounded-[20px] p-3.5 space-y-2.5"
            style={{
              backgroundColor: 'var(--m3-success-container)',
              color: 'var(--m3-on-success-container)',
            }}
          >
            <div className="flex items-center gap-2.5 text-[12px] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{updateMessage}</span>
            </div>
            {updateState === 'ready' && isNativeAndroid && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('confirm', 12);
                  window.CATrackerBridge?.installDownloadedApk?.();
                }}
                className="w-full h-10 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                <Download className="w-4 h-4" />
                Install update
              </button>
            )}
          </div>
        )}

        {updateState === 'error' && updateMessage && (
          <div
            className="rounded-[20px] p-3.5 flex items-start gap-2.5 text-[12px] font-semibold"
            style={{
              backgroundColor: 'var(--m3-error-container)',
              color: 'var(--m3-on-error-container)',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{updateMessage}</span>
          </div>
        )}

        {updateState === 'idle' && updateMessage && (
          <p className="text-[11.5px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
            {updateMessage}
          </p>
        )}
      </section>

      {/* Data Safety, Export / Import */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13.5px] font-bold font-display">Data safety & backups</div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 10);
              onExport();
            }}
            className="h-11 rounded-[18px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', 10);
              fileRef.current?.click();
            }}
            className="h-11 rounded-[18px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <Upload className="w-4 h-4" />
            Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
        </div>

        {backupFeedback && (
          <div className="text-[12px] font-semibold" style={{color: 'var(--m3-success)'}}>
            {backupFeedback}
          </div>
        )}

        <div
          className="rounded-[20px] p-3 flex items-start gap-2.5 text-[11px]"
          style={{
            backgroundColor: 'var(--m3-tertiary-container)',
            color: 'var(--m3-on-tertiary-container)',
          }}
        >
          <KeyRound className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div className="font-bold">Keep an offline backup regularly</div>
            <p className="opacity-90 leading-relaxed">
              Your progress lives offline on this device. Export a JSON backup anytime before
              reinstalling or switching phones.
            </p>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                onUpdateReleaseConfig({
                  offlineKeyAcknowledged: !state.releaseConfig.offlineKeyAcknowledged,
                });
              }}
              className="font-bold underline pt-0.5"
            >
              {state.releaseConfig.offlineKeyAcknowledged
                ? 'Acknowledged — backup noted'
                : 'Mark backup reminder done'}
            </button>
          </div>
        </div>

        {/* Single Reset Data & Restart Setup button (5-second safety timer in dialog) */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('longPress', 14);
            setConfirmResetOpen(true);
          }}
          className="w-full h-11 rounded-[18px] text-[12.5px] font-bold flex items-center justify-center gap-2 press-scale"
          style={{
            backgroundColor: 'var(--m3-error-container)',
            color: 'var(--m3-on-error-container)',
          }}
        >
          <ShieldAlert className="w-4 h-4" />
          Reset data &amp; restart setup
        </button>
      </section>

      {/* Send Feedback Card (Material 3 Expressive pre-filled mailto) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{
          backgroundColor: 'var(--m3-surface-container-low)',
        }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-[18px] flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold font-display">Send feedback</div>
            <p className="text-[11.5px] leading-snug mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
              Share bugs, design ideas, or feature requests with pre-filled app details.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(
              `CA Tracker Feedback — v${nativeVersionName}`
            )}&body=${encodeURIComponent(
              `Hi Mustarikul,\n\n[Write your feedback, bug report, or idea here]\n\n---\nApp version: v${nativeVersionName}${
                nativeVersionCode > 0 ? ` (${nativeVersionCode})` : ''
              }\nPlatform: ${isNativeAndroid ? 'Android APK' : 'Web Preview'}\nTheme: ${
                state.themeMode
              } · ${state.colorPalette}`
            )}`}
            onClick={() => triggerHaptic('confirm', 12)}
            className="flex-1 h-11 rounded-full text-[12.5px] font-bold flex items-center justify-center gap-2 press-scale"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <Mail className="w-4 h-4" />
            Email feedback
          </a>
          <button
            type="button"
            onClick={() => {
              if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(FEEDBACK_EMAIL).catch(() => {});
              }
              triggerHaptic('confirm', 10);
              setEmailCopied(true);
              setTimeout(() => setEmailCopied(false), 1800);
            }}
            aria-label="Copy feedback email address"
            className="h-11 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 shrink-0 press-scale"
            style={{
              backgroundColor: emailCopied
                ? 'var(--m3-success-container)'
                : 'var(--m3-surface-container-high)',
              color: emailCopied
                ? 'var(--m3-on-success-container)'
                : 'var(--m3-on-surface)',
            }}
          >
            {emailCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {emailCopied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </section>

      {/* Edit Personal Information Bottom Sheet */}
      <PhoneBottomSheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        title="Edit personal information"
        subtitle="Displayed in your Journey welcome header"
        footer={
          <>
            <button
              type="button"
              onClick={() => setProfileSheetOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveProfile}
              className="px-5 py-2 text-sm font-bold rounded-full press-scale"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              Save
            </button>
          </>
        }
      >
        <div className="space-y-3 py-1">
          <div
            className="rounded-[18px] px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] leading-snug"
            style={{
              backgroundColor: 'var(--m3-success-container)',
              color: 'var(--m3-on-success-container)',
            }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{color: 'var(--m3-success)'}} />
            <span>All your data stays strictly on your phone and never leaves your device.</span>
          </div>

          <div>
            <label
              className="text-[11px] font-semibold block mb-1"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Full name
            </label>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Your full name"
              className="w-full h-11 px-3.5 rounded-[16px] text-[13px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />
          </div>

          <div>
            <label
              className="text-[11px] font-semibold block mb-1"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              ICAB Registration No.
            </label>
            <input
              type="text"
              value={regDraft}
              onChange={(e) => setRegDraft(e.target.value)}
              placeholder="Your registration number"
              className="w-full h-11 px-3.5 rounded-[16px] text-[13px] border outline-none tabular-nums-expressive"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />
          </div>

          <div>
            <label
              className="text-[11px] font-semibold block mb-1"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Firm name
            </label>
            <input
              type="text"
              value={firmDraft}
              onChange={(e) => setFirmDraft(e.target.value)}
              placeholder="Training firm name"
              className="w-full h-11 px-3.5 rounded-[16px] text-[13px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />
          </div>

          <div>
            <label
              className="text-[11px] font-semibold block mb-1"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Principal name
            </label>
            <input
              type="text"
              value={principalDraft}
              onChange={(e) => setPrincipalDraft(e.target.value)}
              placeholder="Principal FCA name"
              className="w-full h-11 px-3.5 rounded-[16px] text-[13px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />
          </div>
        </div>
      </PhoneBottomSheet>

      {/* Rename Universal Session Sheet */}
      <PhoneBottomSheet
        open={Boolean(renameTarget)}
        onClose={() => {
          setRenameTarget(null);
          setRenameError(null);
        }}
        title="Rename session"
        subtitle="Updates linked past papers and study logs automatically"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setRenameTarget(null);
                setRenameError(null);
              }}
              className="px-4 py-2 text-sm font-medium rounded-full"
              style={{color: 'var(--m3-primary)'}}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveRename}
              className="px-5 py-2 text-sm font-bold rounded-full press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Rename
            </button>
          </>
        }
      >
        <div className="space-y-2 py-1">
          <input
            type="text"
            autoFocus
            value={renameDraft}
            onChange={(e) => {
              setRenameDraft(e.target.value);
              setRenameError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveRename();
            }}
            className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
            style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
          />
          {renameError && (
            <p className="text-[12px] font-semibold" style={{color: 'var(--m3-error)'}}>
              {renameError}
            </p>
          )}
        </div>
      </PhoneBottomSheet>

      {/* Reference-aware Delete Exam Sitting Sheet */}
      <PhoneBottomSheet
        open={Boolean(sittingToDelete)}
        onClose={() => setSittingToDelete(null)}
        title={`Delete "${sittingToDelete?.name || ''}"?`}
        subtitle="Choose how to handle any linked records"
        footer={
          <button
            type="button"
            onClick={() => setSittingToDelete(null)}
            className="px-4 py-2 text-sm font-medium rounded-full"
            style={{color: 'var(--m3-primary)'}}
          >
            Keep sitting
          </button>
        }
      >
        {sittingToDelete && sittingDeleteCounts && (
          <div className="space-y-3 py-1">
            <div
              className="rounded-[18px] p-3.5 text-[12.5px] leading-relaxed"
              style={{
                backgroundColor:
                  sittingDeleteCounts.total > 0
                    ? 'var(--m3-error-container)'
                    : 'var(--m3-surface-container-high)',
                color:
                  sittingDeleteCounts.total > 0
                    ? 'var(--m3-on-error-container)'
                    : 'var(--m3-on-surface-variant)',
              }}
            >
              {sittingDeleteCounts.total === 0 ? (
                <span>No past paper checkboxes, study logs, or exam results reference this sitting.</span>
              ) : (
                <span>
                  Referenced by{' '}
                  <strong>
                    {[
                      sittingDeleteCounts.examEntries > 0
                        ? `${sittingDeleteCounts.examEntries} exam ${sittingDeleteCounts.examEntries === 1 ? 'result' : 'results'}`
                        : null,
                      sittingDeleteCounts.solvedPastPapers > 0
                        ? `${sittingDeleteCounts.solvedPastPapers} solved past ${sittingDeleteCounts.solvedPastPapers === 1 ? 'paper' : 'papers'}`
                        : null,
                      sittingDeleteCounts.studyLogs > 0
                        ? `${sittingDeleteCounts.studyLogs} study ${sittingDeleteCounts.studyLogs === 1 ? 'log' : 'logs'}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </strong>
                  .
                </span>
              )}
            </div>

            {sittingDeleteCounts.examEntries > 0 && !isUnknownSessionLabel(sittingToDelete.name) && (
              <button
                type="button"
                onClick={() => {
                  onDeleteExamSession(sittingToDelete.id, 'reassign');
                  setSittingToDelete(null);
                }}
                className="w-full h-11 px-4 rounded-full text-[13px] font-bold press-scale"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                Move results to Unknown Session &amp; delete
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onDeleteExamSession(sittingToDelete.id, 'removeRefs');
                setSittingToDelete(null);
              }}
              className="w-full h-11 px-4 rounded-full text-[13px] font-bold press-scale"
              style={{
                backgroundColor: 'var(--m3-error)',
                color: 'var(--m3-on-error)',
              }}
            >
              {sittingDeleteCounts.total > 0
                ? 'Delete & clear links (keeps study hours)'
                : 'Delete sitting'}
            </button>
          </div>
        )}
      </PhoneBottomSheet>

      {/* Reference-aware Delete Custom Archive Label Dialog */}
      <M3ConfirmDialog
        open={Boolean(sessionToDelete)}
        onClose={() => setSessionToDelete(null)}
        onConfirm={() => {
          if (sessionToDelete) {
            onDeleteSessionLabel(sessionToDelete, Boolean(archiveDeleteCounts && archiveDeleteCounts.total > 0));
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title={`Delete "${sessionToDelete || ''}"?`}
        message={
          archiveDeleteCounts && archiveDeleteCounts.total > 0
            ? `Used in ${[
                archiveDeleteCounts.solvedPastPapers > 0
                  ? `${archiveDeleteCounts.solvedPastPapers} solved past ${archiveDeleteCounts.solvedPastPapers === 1 ? 'paper' : 'papers'}`
                  : null,
                archiveDeleteCounts.studyLogs > 0
                  ? `${archiveDeleteCounts.studyLogs} study ${archiveDeleteCounts.studyLogs === 1 ? 'log' : 'logs'}`
                  : null,
              ]
                .filter(Boolean)
                .join(' and ')}. Deleting removes this custom label and clears those checklist tags (logged study minutes stay intact).`
            : 'Removes this custom label from your past paper archive.'
        }
        confirmLabel={
          archiveDeleteCounts && archiveDeleteCounts.total > 0
            ? 'Delete & clear links'
            : 'Delete label'
        }
        cancelLabel="Keep"
      />

      {/* Reset Confirmation Dialog with 5-Second Precaution Timer */}
      <M3ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={onResetAll}
        icon={<ShieldAlert className="w-6 h-6" />}
        title="Reset all data & restart setup?"
        message="This permanently wipes your profile, articleship dates, passed papers, exam sessions, study logs, and future improvement notes from this device, then launches first-time setup."
        warningNote="Export a JSON backup first. This action cannot be undone once confirmed."
        confirmLabel="Erase & restart"
        cancelLabel="Keep data"
        countdownSeconds={5}
      />
    </div>
  );
}
