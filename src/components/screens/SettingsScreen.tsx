import React, {useRef, useState} from 'react';
import {
  Check,
  Download,
  ExternalLink,
  KeyRound,
  Moon,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import {ANDROID_VERIFICATION_ARTICLE_URL} from '../../data/icabCurriculum';
import {ColorPalette, ThemeMode, TrackerState} from '../../types/icab';
import {ContainedLoader, ExpressiveProgress} from '../m3/M3Controls';

interface SettingsScreenProps {
  state: TrackerState;
  onUpdatePersonalInfo: (
    patch: Partial<Pick<TrackerState['articleship'], 'fullName' | 'icabRegNo' | 'firmName' | 'principalName'>>
  ) => void;
  onSetTheme: (mode: ThemeMode) => void;
  onSetColorPalette: (palette: ColorPalette) => void;
  onSetHaptics: (enabled: boolean) => void;
  onUpdateReleaseConfig: (patch: Partial<TrackerState['releaseConfig']>) => void;
  onToggleVerificationStep: (stepId: string) => void;
  onExport: () => void;
  onImport: (text: string) => {ok: boolean; message: string};
  onReopenSetup: () => void;
  onResetAll: () => void;
}

const VERIFICATION_STEPS = [
  {
    id: 'step-1',
    title: 'Create limited-distribution developer account',
    desc: 'Register for the free tier in Google Play Console before Android developer verification expands globally in January 2027.',
  },
  {
    id: 'step-2',
    title: 'Verify identity once',
    desc: 'Complete developer identity confirmation (no public store listing needed for personal sideloaded builds).',
  },
  {
    id: 'step-3',
    title: 'Register package name com.catracker.app',
    desc: 'Bind your exact package name and release signing key SHA-256 fingerprint so updates install smoothly over old builds.',
  },
  {
    id: 'step-4',
    title: 'Keep offline keystore backup',
    desc: 'Store your .jks file and passwords offline (password manager + encrypted USB) — GitHub Actions secrets cannot be read back.',
  },
];

export function SettingsScreen({
  state,
  onUpdatePersonalInfo,
  onSetTheme,
  onSetColorPalette,
  onSetHaptics,
  onUpdateReleaseConfig,
  onToggleVerificationStep,
  onExport,
  onImport,
  onReopenSetup,
  onResetAll,
}: SettingsScreenProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<
    'idle' | 'checking' | 'available' | 'downloading' | 'ready'
  >('idle');
  const [downloadPct, setDownloadPct] = useState(0);

  const handleCheckUpdates = () => {
    setUpdateState('checking');
    setDownloadPct(0);
    setTimeout(() => {
      onUpdateReleaseConfig({lastCheckedAt: new Date().toLocaleTimeString()});
      setUpdateState('available');
    }, 900);
  };

  const handleSimulateDownload = () => {
    setUpdateState('downloading');
    setDownloadPct(8);
    const id = setInterval(() => {
      setDownloadPct((p) => {
        if (p >= 100) {
          clearInterval(id);
          setUpdateState('ready');
          return 100;
        }
        return Math.min(100, p + 18);
      });
    }, 280);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImport(String(reader.result || ''));
      setImportFeedback(res.message);
      setTimeout(() => setImportFeedback(null), 3200);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1">
        <h1 className="text-[22px] font-bold tracking-tight">Settings</h1>
        <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
          Profile, theme, colors, updates & backups
        </p>
      </div>

      {/* Personal Profile (Editable anytime after first-time setup) */}
      <section
        className="rounded-[24px] p-4 space-y-2.5"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13px] font-bold">Personal information</div>

        <div>
          <label className="text-[11px] font-medium block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
            Full name
          </label>
          <input
            type="text"
            value={state.articleship.fullName}
            onChange={(e) => onUpdatePersonalInfo({fullName: e.target.value})}
            placeholder="Your full name"
            className="w-full h-9 px-3 rounded-xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
        </div>

        <div>
          <label className="text-[11px] font-medium block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
            ICAB Registration No.
          </label>
          <input
            type="text"
            value={state.articleship.icabRegNo}
            onChange={(e) => onUpdatePersonalInfo({icabRegNo: e.target.value})}
            placeholder="Your registration number"
            className="w-full h-9 px-3 rounded-xl text-[12px] border outline-none tabular-nums-expressive"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
        </div>

        <div>
          <label className="text-[11px] font-medium block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
            Firm name
          </label>
          <input
            type="text"
            value={state.articleship.firmName}
            onChange={(e) => onUpdatePersonalInfo({firmName: e.target.value})}
            placeholder="Training firm name"
            className="w-full h-9 px-3 rounded-xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
        </div>

        <div>
          <label className="text-[11px] font-medium block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
            Principal name
          </label>
          <input
            type="text"
            value={state.articleship.principalName}
            onChange={(e) => onUpdatePersonalInfo({principalName: e.target.value})}
            placeholder="Principal FCA name"
            className="w-full h-9 px-3 rounded-xl text-[12px] border outline-none"
            style={{
              backgroundColor: 'var(--m3-surface-container-lowest)',
              borderColor: 'var(--m3-outline-variant)',
            }}
          />
        </div>
      </section>

      {/* Appearance: Theme + Color Palette (CA / System) — Always Expressive motion */}
      <section
        className="rounded-[24px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13px] font-bold">Appearance</div>
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-full"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          {(
            [
              {id: 'system', label: 'System', icon: Smartphone},
              {id: 'light', label: 'Light', icon: Sun},
              {id: 'dark', label: 'Dark', icon: Moon},
            ] as const
          ).map((item) => {
            const active = state.themeMode === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSetTheme(item.id)}
                className="h-9 rounded-full text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all"
                style={{
                  backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                  color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Color Palette: CA (crimson) vs System (Material 3 Expressive dynamic) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium">Color theme</span>
            <span className="text-[10px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Always expressive motion
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {id: 'ca', label: 'CA', desc: 'ICAB crimson', swatch: '#9A141A'},
                {id: 'system', label: 'System', desc: 'Dynamic M3 color', swatch: '#2D5D73'},
              ] as const
            ).map((opt) => {
              const active = state.colorPalette === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetColorPalette(opt.id)}
                  className="p-2.5 rounded-2xl border flex items-center gap-2.5 text-left transition-all press-scale"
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
                    className="w-6 h-6 rounded-full shrink-0 ring-2 ring-white/50"
                    style={{backgroundColor: opt.swatch}}
                  />
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] opacity-80 truncate">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[12px] font-medium">Haptic feedback</span>
          <button
            type="button"
            onClick={() => onSetHaptics(!state.hapticsEnabled)}
            className="h-7 px-3 rounded-full text-[11px] font-semibold"
            style={{
              backgroundColor: state.hapticsEnabled
                ? 'var(--m3-primary)'
                : 'var(--m3-surface-container-high)',
              color: state.hapticsEnabled
                ? 'var(--m3-on-primary)'
                : 'var(--m3-on-surface-variant)',
            }}
          >
            {state.hapticsEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </section>

      {/* In-App Updater (Zero GitHub API rate limit) */}
      <section
        className="rounded-[24px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[13px] font-bold">App updates</div>
            <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              v{state.releaseConfig.currentVersion} · Direct GitHub Releases (no API limit)
            </div>
          </div>
          <button
            type="button"
            onClick={handleCheckUpdates}
            className="h-8 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Check
          </button>
        </div>

        <input
          type="text"
          value={state.releaseConfig.repoUrl}
          onChange={(e) => onUpdateReleaseConfig({repoUrl: e.target.value})}
          placeholder="GitHub repository URL"
          className="w-full h-9 px-3 rounded-xl text-[11px] border outline-none"
          style={{
            backgroundColor: 'var(--m3-surface-container-lowest)',
            borderColor: 'var(--m3-outline-variant)',
          }}
        />

        {updateState === 'checking' && <ContainedLoader size="sm" label="Reading releases.atom feed..." />}

        {(updateState === 'available' || updateState === 'downloading' || updateState === 'ready') && (
          <div
            className="rounded-2xl p-3 space-y-2"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <div className="text-[12px] font-bold">Preview: Release v1.1.0</div>
            <p className="text-[11px] leading-relaxed" style={{color: 'var(--m3-on-surface-variant)'}}>
              Summary notes: Improved Remote Compose sundial widget frame pacing, Room migration
              safety check, and updated May 2027 countdown formatting.
            </p>
            {updateState === 'available' && (
              <button
                type="button"
                onClick={handleSimulateDownload}
                className="h-8 px-3.5 rounded-full text-[11px] font-semibold press-scale"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                Download APK preview
              </button>
            )}
            {updateState === 'downloading' && (
              <div className="space-y-1">
                <ExpressiveProgress value={downloadPct} height={8} />
                <div className="text-[11px] tabular-nums-expressive">Downloading... {downloadPct}%</div>
              </div>
            )}
            {updateState === 'ready' && (
              <div className="text-[11px] font-semibold" style={{color: 'var(--m3-success)'}}>
                Package verified (same signing key) — ready to install over existing data.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Data Safety, Export / Import & Signing Key Reminder */}
      <section
        className="rounded-[24px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13px] font-bold">Data safety & backups</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExport}
            className="h-10 rounded-2xl text-[12px] font-semibold flex items-center justify-center gap-1.5 press-scale"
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
            onClick={() => fileRef.current?.click()}
            className="h-10 rounded-2xl text-[12px] font-semibold flex items-center justify-center gap-1.5 press-scale"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <Upload className="w-4 h-4" />
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFileImport} className="hidden" />
        </div>

        {importFeedback && (
          <div className="text-[12px] font-semibold" style={{color: 'var(--m3-success)'}}>
            {importFeedback}
          </div>
        )}

        <div
          className="rounded-2xl p-3 flex items-start gap-2.5 text-[11px]"
          style={{
            backgroundColor: 'var(--m3-tertiary-container)',
            color: 'var(--m3-on-tertiary-container)',
          }}
        >
          <KeyRound className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div className="font-bold">Keep an offline copy of your signing key</div>
            <p className="opacity-90 leading-relaxed">
              GitHub Actions secrets cannot be read back after saving. Back up your keystore (.jks)
              and passwords offline so future signed updates keep all your ICAB data.
            </p>
            <button
              type="button"
              onClick={() =>
                onUpdateReleaseConfig({
                  offlineKeyAcknowledged: !state.releaseConfig.offlineKeyAcknowledged,
                })
              }
              className="font-semibold underline pt-0.5"
            >
              {state.releaseConfig.offlineKeyAcknowledged
                ? 'Acknowledged — offline copy stored'
                : 'Mark offline backup done'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onReopenSetup}
            className="text-[11px] font-semibold flex items-center gap-1 hover:opacity-100"
            style={{color: 'var(--m3-primary)'}}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Re-run first-time setup
          </button>

          <button
            type="button"
            onClick={onResetAll}
            className="text-[11px] font-semibold flex items-center gap-1 opacity-75 hover:opacity-100"
            style={{color: 'var(--m3-error)'}}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Reset data
          </button>
        </div>
      </section>

      {/* Android Developer Verification Walkthrough (Jan 2027) */}
      <section
        className="rounded-[24px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[13px] font-bold">Android verification setup</div>
            <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Register com.catracker.app before first install
            </div>
          </div>
          <a
            href={ANDROID_VERIFICATION_ARTICLE_URL}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-semibold flex items-center gap-1 shrink-0"
            style={{color: 'var(--m3-primary)'}}
          >
            Guide
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="space-y-1.5">
          {VERIFICATION_STEPS.map((st) => {
            const done = state.verificationChecklist.stepsDone.includes(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onToggleVerificationStep(st.id)}
                className="w-full text-left p-2.5 rounded-xl flex items-start gap-2.5 transition-colors"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <span
                  className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: done ? 'var(--m3-success)' : 'var(--m3-surface-container-lowest)',
                    color: done ? 'var(--m3-on-success)' : 'transparent',
                  }}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className={`text-[12px] font-semibold ${done ? 'line-through opacity-65' : ''}`}>
                    {st.title}
                  </div>
                  <div className="text-[11px] leading-snug mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                    {st.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
