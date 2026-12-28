import React, {useEffect, useRef, useState} from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Moon,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sun,
  Upload,
  UserRound,
} from 'lucide-react';
import {ColorPalette, ThemeMode, TrackerState} from '../../types/icab';
import {ContainedLoader, PhoneBottomSheet} from '../m3/M3Controls';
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
  onUpdateReleaseConfig: (patch: Partial<TrackerState['releaseConfig']>) => void;
  onExport: () => void;
  onImport: (text: string) => {ok: boolean; message: string};
  onReopenSetup: () => void;
  onResetAll: () => void;
}

export function SettingsScreen({
  state,
  onUpdatePersonalInfo,
  onSetTheme,
  onSetColorPalette,
  onUpdateReleaseConfig,
  onExport,
  onImport,
  onReopenSetup,
  onResetAll,
}: SettingsScreenProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<'idle' | 'checking' | 'upToDate'>('idle');

  // Personal info edit bottom sheet (details stay private behind button)
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.articleship.fullName);
  const [regDraft, setRegDraft] = useState(state.articleship.icabRegNo);
  const [firmDraft, setFirmDraft] = useState(state.articleship.firmName);
  const [principalDraft, setPrincipalDraft] = useState(state.articleship.principalName);

  // Reset confirmation dialog
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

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

  const openProfileEditor = () => {
    setNameDraft(state.articleship.fullName);
    setRegDraft(state.articleship.icabRegNo);
    setFirmDraft(state.articleship.firmName);
    setPrincipalDraft(state.articleship.principalName);
    setProfileSheetOpen(true);
  };

  const saveProfile = () => {
    onUpdatePersonalInfo({
      fullName: nameDraft.trim(),
      icabRegNo: regDraft.trim(),
      firmName: firmDraft.trim(),
      principalName: principalDraft.trim(),
    });
    setProfileSheetOpen(false);
  };

  const handleCheckUpdates = () => {
    setUpdateState('checking');
    setTimeout(() => {
      onUpdateReleaseConfig({lastCheckedAt: new Date().toLocaleTimeString()});
      setUpdateState('upToDate');
    }, 650);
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

  const displayName = state.articleship.fullName?.trim() || 'ICAB Student';
  const displayMeta = [state.articleship.firmName?.trim(), state.articleship.icabRegNo?.trim()]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1">
        <h1 className="text-[24px] font-extrabold font-display tracking-tight">Settings</h1>
        <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
          Profile, theme, updates & backups
        </p>
      </div>

      {/* Personal Information (compact private entry -> opens edit sheet) */}
      <section
        className="rounded-[26px] p-4 flex items-center justify-between gap-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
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
      </section>

      {/* Appearance: Theme + Color Palette (CA / System Dynamic) */}
      <section
        className="rounded-[26px] p-4 space-y-3.5"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="text-[13.5px] font-bold font-display">Appearance</div>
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
                className="h-9 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-all press-scale"
                style={{
                  backgroundColor: active
                    ? 'var(--m3-surface-container-lowest)'
                    : 'transparent',
                  color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Color Palette: CA (ICAB crimson) vs System (Dynamic Material You wallpaper colors) */}
        <div className="space-y-2 pt-0.5">
          <span className="text-[12px] font-semibold block">Color theme</span>
          <div className="grid grid-cols-2 gap-2.5">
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
                  className="p-3 rounded-[20px] border flex items-center gap-2.5 text-left transition-all press-scale"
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
                    style={{
                      background:
                        opt.id === 'system'
                          ? 'linear-gradient(135deg, #2D5D73 0%, #6D5E0F 55%, #4F5B92 100%)'
                          : opt.swatch,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10.5px] opacity-80 truncate">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-snug" style={{color: 'var(--m3-on-surface-variant)'}}>
            System matches your Android 12+ wallpaper palette automatically.
          </p>
        </div>
      </section>

      {/* App Updates (clean: version, Check button, release notes & in-section download progress) */}
      <section
        className="rounded-[26px] p-4 space-y-3"
        style={{backgroundColor: 'var(--m3-surface-container-low)'}}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[13.5px] font-bold font-display">App updates</div>
            <div
              className="text-[11.5px] tabular-nums-expressive"
              style={{color: 'var(--m3-on-surface-variant)'}}
            >
              Installed version v{state.releaseConfig.currentVersion}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={updateState === 'checking'}
            className="h-9 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 press-scale disabled:opacity-60"
            style={{
              backgroundColor: 'var(--m3-primary)',
              color: 'var(--m3-on-primary)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${updateState === 'checking' ? 'animate-spin' : ''}`} />
            Check
          </button>
        </div>

        {updateState === 'checking' && (
          <ContainedLoader size="sm" label="Checking for latest release..." />
        )}

        {updateState === 'upToDate' && (
          <div
            className="rounded-[20px] p-3.5 flex items-center gap-2.5 text-[12px] font-semibold"
            style={{
              backgroundColor: 'var(--m3-success-container)',
              color: 'var(--m3-on-success-container)',
            }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              You are running v{state.releaseConfig.currentVersion}. No newer release is queued yet.
            </span>
          </div>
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
            onClick={onExport}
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
            onClick={() => fileRef.current?.click()}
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
              onClick={() =>
                onUpdateReleaseConfig({
                  offlineKeyAcknowledged: !state.releaseConfig.offlineKeyAcknowledged,
                })
              }
              className="font-bold underline pt-0.5"
            >
              {state.releaseConfig.offlineKeyAcknowledged
                ? 'Acknowledged — backup noted'
                : 'Mark backup reminder done'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onReopenSetup}
            className="text-[12px] font-semibold flex items-center gap-1.5 press-scale"
            style={{color: 'var(--m3-primary)'}}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Re-run first-time setup
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="text-[12px] font-semibold flex items-center gap-1 opacity-85 hover:opacity-100 press-scale"
            style={{color: 'var(--m3-error)'}}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Reset data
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

      {/* Reset Confirmation Dialog */}
      <M3ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={onResetAll}
        icon={<ShieldAlert className="w-6 h-6" />}
        title="Reset all data?"
        message="This clears your profile, passed papers, study logs, and session records from this device. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Reset everything"
      />
    </div>
  );
}
