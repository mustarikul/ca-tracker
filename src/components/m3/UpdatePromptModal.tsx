import {ArrowUpCircle, Download, Sparkles, X} from 'lucide-react';
import {triggerHaptic} from '../../utils/haptics';
import {useBackHandler} from '../../utils/backStack';

export interface AvailableUpdateInfo {
  version: string;
  versionCode: number;
  apkAsset?: string;
  apkUrl: string;
  releaseNotes?: string;
}

interface UpdatePromptModalProps {
  currentVersion: string;
  update: AvailableUpdateInfo | null;
  onDismiss: () => void;
  onInstall: (update: AvailableUpdateInfo) => void;
}

export function UpdatePromptModal({
  currentVersion,
  update,
  onDismiss,
  onInstall,
}: UpdatePromptModalProps) {
  useBackHandler(Boolean(update), onDismiss);

  if (!update) return null;

  const trimmedNotes = (update.releaseNotes || '').trim();

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="App update available"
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
              className="w-14 h-14 rounded-[22px] flex items-center justify-center shrink-0 animate-m3-blob"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <ArrowUpCircle className="w-7 h-7 stroke-[2.2]" />
            </div>
            <div>
              <div
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold mb-1"
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)',
                }}
              >
                <Sparkles className="w-3 h-3" />
                New release ready
              </div>
              <h2 className="text-[22px] font-extrabold font-display tracking-tight leading-none">
                Update to v{update.version}
              </h2>
            </div>
          </div>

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

        <p
          className="text-[12.5px] leading-relaxed"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          {trimmedNotes
            ? trimmedNotes.slice(0, 220)
            : 'A newer signed CA Tracker release is available from github.com/mustarikul/ca-tracker. All your local study logs, sessions, and results stay completely safe.'}
        </p>

        {/* Actions */}
        <div className="space-y-2">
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
            Download update
          </button>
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
            Maybe later
          </button>
        </div>

        <p
          className="text-[10.5px] text-center opacity-70"
          style={{color: 'var(--m3-on-surface-variant)'}}
        >
          Opens the verified APK in your browser for safer installation.
        </p>
      </div>
    </div>
  );
}
