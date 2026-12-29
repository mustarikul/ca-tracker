import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {createPortal} from 'react-dom';
import {triggerHaptic} from '../../utils/haptics';
import {useBackHandler} from '../../utils/backStack';
import {getOverlayContainer} from '../../utils/portal';
import {extractChangelogItems} from '../../utils/changelog';
import {ExpressiveProgress} from './M3Controls';

export interface AvailableUpdateInfo {
  version: string;
  versionCode: number;
  apkAsset?: string;
  apkUrl: string;
  releaseNotes?: string;
  changelog?: string[];
}

export type UpdateModalPhase =
  | 'available'
  | 'downloading'
  | 'permissionNeeded'
  | 'ready'
  | 'error';

interface UpdatePromptModalProps {
  currentVersion: string;
  update: AvailableUpdateInfo | null;
  phase?: UpdateModalPhase;
  progressPct?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  statusMessage?: string | null;
  onDismiss: () => void;
  onInstall: (update: AvailableUpdateInfo) => void;
  onGrantPermission?: () => void;
  onLaunchInstaller?: () => void;
}

function formatMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdatePromptModal({
  currentVersion,
  update,
  phase = 'available',
  progressPct = 0,
  downloadedBytes = 0,
  totalBytes = 0,
  statusMessage,
  onDismiss,
  onInstall,
  onGrantPermission,
  onLaunchInstaller,
}: UpdatePromptModalProps) {
  useBackHandler(Boolean(update) && phase !== 'downloading', onDismiss);

  if (!update) return null;

  const trimmedNotes = (update.releaseNotes || '').trim();
  const changelogItems = extractChangelogItems(update.changelog, trimmedNotes);
  const isDownloading = phase === 'downloading';

  const container = getOverlayContainer();
  if (!container) return null;

  return createPortal(
    <div
      className={`${container.isContained ? 'absolute' : 'fixed'} inset-0 z-[95] flex items-end sm:items-center justify-center p-4 bg-black/46 backdrop-blur-[6px]`}
      role="dialog"
      aria-modal="true"
      aria-label="App update"
    >
      <div
        className="w-full max-w-[380px] rounded-[34px] p-6 space-y-5 shadow-[0_24px_56px_-12px_rgba(0,0,0,0.45)] animate-m3-pop"
        style={{
          backgroundColor: 'var(--m3-surface-container-low)',
          color: 'var(--m3-on-surface)',
        }}
      >
        {/* Expressive hero badge */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-14 h-14 rounded-[22px] flex items-center justify-center shrink-0 ${
                phase === 'ready' ? 'animate-m3-celebrate' : 'animate-m3-blob'
              }`}
              style={{
                backgroundColor:
                  phase === 'ready'
                    ? 'var(--m3-success)'
                    : phase === 'error'
                    ? 'var(--m3-error)'
                    : 'var(--m3-primary)',
                color:
                  phase === 'ready'
                    ? 'var(--m3-on-success)'
                    : phase === 'error'
                    ? 'var(--m3-on-error)'
                    : 'var(--m3-on-primary)',
              }}
            >
              {phase === 'ready' ? (
                <CheckCircle2 className="w-7 h-7 stroke-[2.2]" />
              ) : phase === 'permissionNeeded' ? (
                <ShieldCheck className="w-7 h-7 stroke-[2.2]" />
              ) : phase === 'error' ? (
                <AlertCircle className="w-7 h-7 stroke-[2.2]" />
              ) : (
                <ArrowUpCircle className="w-7 h-7 stroke-[2.2]" />
              )}
            </div>
            <div>
              <div
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold mb-1"
                style={{
                  backgroundColor:
                    phase === 'ready'
                      ? 'var(--m3-success-container)'
                      : 'var(--m3-primary-container)',
                  color:
                    phase === 'ready'
                      ? 'var(--m3-on-success-container)'
                      : 'var(--m3-on-primary-container)',
                }}
              >
                <Sparkles className="w-3 h-3" />
                {phase === 'downloading'
                  ? 'Downloading'
                  : phase === 'ready'
                  ? 'Ready to install'
                  : phase === 'permissionNeeded'
                  ? 'Permission needed'
                  : phase === 'error'
                  ? 'Download error'
                  : 'New release ready'}
              </div>
              <h2 className="text-[22px] font-extrabold font-display tracking-tight leading-none">
                Update to v{update.version}
              </h2>
            </div>
          </div>

          {!isDownloading && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                onDismiss();
              }}
              aria-label="Dismiss update prompt"
              className="w-9 h-9 rounded-full flex items-center justify-center press-scale shrink-0"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Version jump pill */}
        <div
          className="rounded-[22px] p-3.5 flex items-center justify-between text-[12.5px] font-bold tabular-nums-expressive"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
          }}
        >
          <span style={{color: 'var(--m3-on-surface-variant)'}}>
            Current: v{currentVersion}
          </span>
          <span style={{color: 'var(--m3-primary)'}}>→</span>
          <span style={{color: 'var(--m3-on-surface)'}}>
            Latest: v{update.version}
          </span>
        </div>

        {/* Live in-app download progress bar */}
        {phase === 'downloading' && (
          <div
            className="rounded-[22px] p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <div className="flex items-center justify-between text-[12px] font-bold tabular-nums-expressive">
              <span>
                {totalBytes > 0
                  ? `${formatMb(downloadedBytes)} / ${formatMb(totalBytes)}`
                  : 'Downloading APK...'}
              </span>
              <span>{Math.max(0, Math.min(100, Math.round(progressPct)))}%</span>
            </div>
            <ExpressiveProgress value={progressPct} height={10} tone="primary" />
            <p className="text-[11px] opacity-80">
              Keep CA Tracker open — the installer prompt will open automatically when finished.
            </p>
          </div>
        )}

        {phase === 'available' && (
          <div className="space-y-2.5">
            {changelogItems.length > 0 ? (
              <div
                className="rounded-[22px] p-3.5 space-y-2 max-h-[168px] overflow-y-auto"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface)',
                }}
              >
                <div
                  className="text-[11px] font-bold tracking-wide"
                  style={{color: 'var(--m3-primary)'}}
                >
                  What&apos;s new
                </div>
                <ul className="space-y-1.5">
                  {changelogItems.map((item, idx) => (
                    <li
                      key={`${idx}-${item.slice(0, 16)}`}
                      className="flex items-start gap-2 text-[12px] leading-snug"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full mt-[6px] shrink-0"
                        style={{backgroundColor: 'var(--m3-primary)'}}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p
                className="text-[12.5px] leading-relaxed"
                style={{color: 'var(--m3-on-surface-variant)'}}
              >
                {trimmedNotes
                  ? trimmedNotes.slice(0, 220)
                  : 'A newer signed CA Tracker release is ready from github.com/mustarikul/ca-tracker. All your local study logs, sessions, and results stay completely safe.'}
              </p>
            )}
          </div>
        )}

        {phase === 'permissionNeeded' && (
          <p
            className="text-[12.5px] leading-relaxed"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            The update APK is downloaded and ready. Allow “Install unknown apps” for CA Tracker once so Android can launch the installation prompt right away.
          </p>
        )}

        {phase === 'ready' && (
          <p
            className="text-[12.5px] leading-relaxed"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {statusMessage ||
              `CA Tracker v${update.version} is downloaded and ready. Tap below if the Android install prompt didn't appear automatically.`}
          </p>
        )}

        {phase === 'error' && (
          <div
            className="rounded-[20px] p-3 text-[12px] font-semibold"
            style={{
              backgroundColor: 'var(--m3-error-container)',
              color: 'var(--m3-on-error-container)',
            }}
          >
            {statusMessage || 'Could not download the update right now.'}
          </div>
        )}

        {/* Actions */}
        {phase !== 'downloading' && (
          <div className="space-y-2">
            {phase === 'permissionNeeded' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('confirm', 14);
                  onGrantPermission?.();
                }}
                className="w-full h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                <ShieldCheck className="w-4 h-4" />
                Allow &amp; install
              </button>
            )}

            {phase === 'ready' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('confirm', 14);
                  onLaunchInstaller?.();
                }}
                className="w-full h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                <Download className="w-4 h-4" />
                Install update
              </button>
            )}

            {(phase === 'available' || phase === 'error') && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('confirm', 14);
                  onInstall(update);
                }}
                className="w-full h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
                style={{
                  backgroundColor: 'var(--m3-primary)',
                  color: 'var(--m3-on-primary)',
                }}
              >
                <Download className="w-4 h-4" />
                {phase === 'error' ? 'Retry download' : 'Download & install'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                onDismiss();
              }}
              className="w-full h-10 rounded-full text-[12.5px] font-semibold press-scale"
              style={{
                color: 'var(--m3-on-surface-variant)',
              }}
            >
              {phase === 'ready' ? 'Close' : 'Maybe later'}
            </button>
          </div>
        )}
      </div>
    </div>,
    container.target
  );
}
