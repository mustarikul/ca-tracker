import React, {useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  formatGradeFull,
  GRADE_DEFS,
  ICAB_PAPERS,
  INITIAL_PAST_PAPER_SESSIONS,
} from '../../data/icabCurriculum';
import {ICABGrade, PaperLevel, TrackerState} from '../../types/icab';
import {OnboardingPassedPaper} from '../../store/useTrackerStore';
import {useBackHandler} from '../../utils/backStack';
import {triggerHaptic} from '../../utils/haptics';
import {formatDisplayDate, parseLocalDate} from '../../utils/calculations';
import {M3SegmentedTabs} from '../m3/M3Controls';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';
import {M3AppIcon} from '../m3/M3Icon';
import {M3PickerField, M3SelectOption, M3SelectSheet} from '../m3/M3Pickers';

interface FirstRunSetupProps {
  state: TrackerState;
  onComplete: (payload: {
    fullName: string;
    icabRegNo: string;
    firmName: string;
    principalName: string;
    startDate: string;
    endDate: string;
    confirmedComplete: boolean;
    passedPapers: OnboardingPassedPaper[];
  }) => void;
  onImportBackup: (text: string) => {ok: boolean; message: string};
  onRestoredFromBackup: () => void;
  onCancel?: () => void;
}

const LEVELS: PaperLevel[] = ['Certificate', 'Professional', 'Advanced'];
type SetupStep = 1 | 2 | 3 | 4;

const STEP_LEVEL: Record<2 | 3 | 4, PaperLevel> = {
  2: 'Certificate',
  3: 'Professional',
  4: 'Advanced',
};

const STEP_META: Record<SetupStep, {title: string; subtitle: string}> = {
  1: {
    title: 'Profile & articleship',
    subtitle: 'Step 1 of 4 · Your details & training period',
  },
  2: {
    title: 'Certificate Level',
    subtitle: 'Step 2 of 4 · Select any papers already passed',
  },
  3: {
    title: 'Professional Level',
    subtitle: 'Step 3 of 4 · Select any papers already passed',
  },
  4: {
    title: 'Advanced Level',
    subtitle: 'Step 4 of 4 · Final step before tracking',
  },
};

const PASS_RESULT_OPTIONS: M3SelectOption<ICABGrade>[] = [
  {
    value: 'A',
    label: formatGradeFull('A'),
    subtitle: 'Cleared with top honours in the exam',
    tone: 'success',
  },
  {
    value: 'B',
    label: formatGradeFull('B'),
    subtitle: 'Cleared the paper at pass standard',
    tone: 'success',
  },
  {
    value: 'ex',
    label: formatGradeFull('ex'),
    subtitle: 'Granted formal exemption by ICAB',
    tone: 'success',
  },
  {
    value: 'ep',
    label: formatGradeFull('ep'),
    subtitle: 'Cleared in a previous syllabus or curriculum',
    tone: 'success',
  },
  {
    value: 'cn',
    label: formatGradeFull('cn'),
    subtitle: 'Counts as passed once conversion is confirmed',
    tone: 'warning',
  },
];

const CANNOT_RECALL_LABEL = 'Unknown Session';

interface DraftPassedEntry {
  grade: ICABGrade | '';
  sessionName: string;
}

function isEndDateElapsed(iso: string): boolean {
  if (!iso) return false;
  const end = parseLocalDate(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return today.getTime() > end.getTime();
}

export function FirstRunSetup({
  state,
  onComplete,
  onImportBackup,
  onRestoredFromBackup,
  onCancel,
}: FirstRunSetupProps) {
  const [step, setStep] = useState<SetupStep>(1);
  const [attemptedStepError, setAttemptedStepError] = useState(false);
  const backupFileRef = useRef<HTMLInputElement>(null);
  const [restoreFeedback, setRestoreFeedback] = useState<{ok: boolean; message: string} | null>(
    null
  );
  const [customSessions, setCustomSessions] = useState<string[]>([]);

  // Step 1: Personal profile + Articleship status & dates
  const [fullName, setFullName] = useState(state.articleship.fullName || '');
  const [icabRegNo, setIcabRegNo] = useState(state.articleship.icabRegNo || '');
  const [firmName, setFirmName] = useState(state.articleship.firmName || '');
  const [principalName, setPrincipalName] = useState(state.articleship.principalName || '');
  const [startDate, setStartDate] = useState(state.articleship.startDate || '');
  const [endDate, setEndDate] = useState(state.articleship.endDate || '');
  const [statusChoice, setStatusChoice] = useState<'notStarted' | 'active' | 'completed'>(() => {
    if (state.articleship.confirmedComplete && isEndDateElapsed(state.articleship.endDate)) {
      return 'completed';
    }
    if (!state.articleship.startDate) return 'active';
    const start = parseLocalDate(state.articleship.startDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return today < start ? 'notStarted' : 'active';
  });
  const [pickingDate, setPickingDate] = useState<null | 'start' | 'end'>(null);

  // Steps 2–4: Papers already passed — no hidden defaults; grade & session are required when checked
  const [passedMap, setPassedMap] = useState<Record<string, DraftPassedEntry>>(() => {
    const pre: Record<string, DraftPassedEntry> = {};
    for (const s of state.sessions) {
      for (const e of s.entries) {
        if (
          e.status === 'graded' &&
          e.grade &&
          (GRADE_DEFS[e.grade].countsAsPassed || e.grade === 'cn')
        ) {
          if (!pre[e.paperId]) {
            pre[e.paperId] = {grade: e.grade, sessionName: s.name};
          }
        }
      }
    }
    return pre;
  });

  const [activeGradePickerPaperId, setActiveGradePickerPaperId] = useState<string | null>(null);
  const [activeSessionPickerPaperId, setActiveSessionPickerPaperId] = useState<string | null>(null);

  // Android hardware/gesture back steps backward cleanly inside the 4-step wizard
  useBackHandler(step > 1, () => {
    setAttemptedStepError(false);
    setStep((prev) => (prev > 1 ? ((prev - 1) as SetupStep) : 1));
  });

  const elapsed = isEndDateElapsed(endDate);
  const datesMissing = !startDate || !endDate;
  const datesInverted = Boolean(startDate && endDate && endDate < startDate);

  // Follow exact universal session list order everywhere, appending Unknown Session as an explicit option
  const sessionOptions = useMemo<M3SelectOption[]>(() => {
    const universalOrder = Array.from(
      new Set([
        ...customSessions,
        ...state.pastPaperSessions,
        ...INITIAL_PAST_PAPER_SESSIONS,
      ])
    ).filter((name) => name !== CANNOT_RECALL_LABEL);

    return [
      ...universalOrder.map((name) => ({
        value: name,
        label: name,
      })),
      {
        value: CANNOT_RECALL_LABEL,
        label: CANNOT_RECALL_LABEL,
        subtitle: 'Use only if you genuinely cannot recall the exam sitting',
        tone: 'neutral',
      },
    ];
  }, [customSessions, state.pastPaperSessions]);

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportBackup(String(reader.result || ''));
      setRestoreFeedback(res);
      if (res.ok) {
        setTimeout(() => {
          onRestoredFromBackup();
        }, 550);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const togglePaper = (paperId: string) => {
    setPassedMap((prev) => {
      if (prev[paperId]) {
        triggerHaptic('tap', 8);
        const copy = {...prev};
        delete copy[paperId];
        return copy;
      }
      triggerHaptic('confirm', 12);
      // Intentionally blank: users must explicitly choose Result type and Examination session
      return {
        ...prev,
        [paperId]: {
          grade: '',
          sessionName: '',
        },
      };
    });
  };

  const updatePaper = (paperId: string, patch: Partial<DraftPassedEntry>) => {
    setPassedMap((prev) => {
      if (!prev[paperId]) return prev;
      return {...prev, [paperId]: {...prev[paperId], ...patch}};
    });
  };

  const currentLevel: PaperLevel | null = step === 1 ? null : STEP_LEVEL[step];
  const currentLevelPapers = currentLevel
    ? ICAB_PAPERS.filter((p) => p.level === currentLevel)
    : [];

  const incompleteCurrentLevelPapers = currentLevelPapers.filter((p) => {
    const info = passedMap[p.id];
    if (!info) return false;
    return !info.grade || !info.sessionName.trim();
  });

  const incompleteAllPapers = ICAB_PAPERS.filter((p) => {
    const info = passedMap[p.id];
    if (!info) return false;
    return !info.grade || !info.sessionName.trim();
  });

  const levelCounts = useMemo(() => {
    return LEVELS.reduce(
      (acc, lvl) => {
        acc[lvl] = ICAB_PAPERS.filter((p) => p.level === lvl && Boolean(passedMap[p.id])).length;
        return acc;
      },
      {} as Record<PaperLevel, number>
    );
  }, [passedMap]);

  const totalSelectedCount = Object.keys(passedMap).length;

  const handleAdvanceLevel = () => {
    if (incompleteCurrentLevelPapers.length > 0) {
      setAttemptedStepError(true);
      triggerHaptic('reject', 18);
      return;
    }
    setAttemptedStepError(false);
    if (step < 4) {
      triggerHaptic('confirm', 12);
      setStep((step + 1) as SetupStep);
      return;
    }
    if (incompleteAllPapers.length > 0) {
      setAttemptedStepError(true);
      triggerHaptic('reject', 18);
      return;
    }
    triggerHaptic('confirm', [14, 24, 14]);
    const passedPapers: OnboardingPassedPaper[] = Object.entries(passedMap).map(
      ([paperId, info]) => ({
        paperId,
        grade: info.grade as ICABGrade,
        sessionName: info.sessionName.trim(),
      })
    );
    onComplete({
      fullName,
      icabRegNo,
      firmName,
      principalName,
      startDate,
      endDate,
      confirmedComplete: statusChoice === 'completed' && elapsed,
      passedPapers,
    });
  };

  const nextStepLabel =
    step === 2
      ? 'Next: Professional Level'
      : step === 3
      ? 'Next: Advanced Level'
      : 'Start tracking';

  return (
    <div className="flex flex-col min-h-full pb-10 space-y-4">
      {/* Proper Material 3 Expressive App Header */}
      <header className="flex items-center justify-between gap-3 pt-1 pb-1">
        <div className="flex items-center gap-3 min-w-0">
          <M3AppIcon size={42} shape="squircle" />
          <div className="min-w-0">
            <h1 className="text-[20px] font-bold tracking-tight leading-tight font-display">
              CA Tracker
            </h1>
            <p className="text-[11.5px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
              {STEP_META[step].subtitle}
            </p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-3.5 rounded-full text-[12px] font-semibold press-scale shrink-0"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface)',
            }}
          >
            Close
          </button>
        )}
      </header>

      {/* Expressive 4-step rounded progress bar */}
      <div className="grid grid-cols-4 gap-1.5" aria-label={`Step ${step} of 4`}>
        {([1, 2, 3, 4] as SetupStep[]).map((s) => (
          <div
            key={s}
            className="h-2 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: s <= step ? 'var(--m3-primary)' : 'var(--m3-secondary-container)',
            }}
          />
        ))}
      </div>

      {/* Prominent On-Device Privacy Highlight */}
      <div
        className="rounded-[22px] px-3.5 py-3 flex items-start gap-3"
        style={{
          backgroundColor: 'var(--m3-success-container)',
          color: 'var(--m3-on-success-container)',
        }}
      >
        <div
          className="w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0 mt-0.5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--m3-success) 16%, transparent)',
            color: 'var(--m3-success)',
          }}
        >
          <ShieldCheck className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0 leading-snug">
          <div className="text-[12.5px] font-bold font-display">
            100% private · Stays on your phone
          </div>
          <p className="text-[11px] opacity-85 mt-0.5">
            All your profile info, exam history, and study logs stay strictly inside this phone and never leave your device.
          </p>
        </div>
      </div>

      {step === 1 && (
        <div className="space-y-4">
          {/* Restore from local backup card */}
          <section
            className="rounded-[26px] p-4 flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--m3-secondary-container)',
              color: 'var(--m3-on-secondary-container)',
            }}
          >
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold font-display">Already have a backup?</div>
              <div className="text-[11.5px] opacity-85 leading-snug">
                Restore your full local JSON dataset instantly.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 10);
                backupFileRef.current?.click();
              }}
              className="h-10 px-4 rounded-full text-[12px] font-bold flex items-center gap-1.5 shrink-0 press-scale"
              style={{
                backgroundColor: 'var(--m3-primary)',
                color: 'var(--m3-on-primary)',
              }}
            >
              <Upload className="w-3.5 h-3.5" />
              Restore
            </button>
            <input
              ref={backupFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </section>

          {restoreFeedback && (
            <div
              className="rounded-[18px] px-4 py-2.5 text-[12px] font-semibold"
              style={{
                backgroundColor: restoreFeedback.ok
                  ? 'var(--m3-success-container)'
                  : 'var(--m3-error-container)',
                color: restoreFeedback.ok
                  ? 'var(--m3-on-success-container)'
                  : 'var(--m3-on-error-container)',
              }}
            >
              {restoreFeedback.message}
            </div>
          )}

          {/* Personal Profile Card */}
          <section
            className="rounded-[28px] p-5 space-y-3.5"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div>
              <h2 className="text-[17px] font-bold font-display">Your ICAB profile</h2>
              <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                Appears in your welcome header and stays editable inside Settings.
              </p>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Full name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-highest)',
                    color: 'var(--m3-on-surface)',
                  }}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
                  ICAB Registration No.
                </label>
                <input
                  type="text"
                  value={icabRegNo}
                  onChange={(e) => setIcabRegNo(e.target.value)}
                  placeholder="Enter your registration number"
                  className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none tabular-nums-expressive"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-highest)',
                    color: 'var(--m3-on-surface)',
                  }}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Firm name
                </label>
                <input
                  type="text"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  placeholder="Enter your training firm"
                  className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-highest)',
                    color: 'var(--m3-on-surface)',
                  }}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold block mb-1" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Principal name
                </label>
                <input
                  type="text"
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  placeholder="Enter your principal's name"
                  className="w-full h-11 px-4 rounded-[18px] text-[13.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-highest)',
                    color: 'var(--m3-on-surface)',
                  }}
                />
              </div>
            </div>
          </section>

          {/* Articleship Status & Dates */}
          <section
            className="rounded-[28px] p-5 space-y-3.5"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <h2 className="text-[17px] font-bold font-display">Articleship status</h2>

            <M3SegmentedTabs
              options={[
                {id: 'notStarted', label: 'Not started'},
                {id: 'active', label: 'In progress'},
                {id: 'completed', label: 'Completed'},
              ]}
              value={statusChoice}
              onChange={(id) => setStatusChoice(id)}
              variant="primary"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPickingDate('start')}
                className="text-left p-3.5 rounded-[20px] press-scale"
                style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
              >
                <span
                  className="text-[10.5px] font-medium flex items-center gap-1"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  <Calendar className="w-3.5 h-3.5" /> Start date
                </span>
                <span className="text-[13.5px] font-bold mt-1 block tabular-nums-expressive">
                  {startDate ? formatDisplayDate(startDate) : 'Pick date'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPickingDate('end')}
                className="text-left p-3.5 rounded-[20px] press-scale"
                style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
              >
                <span
                  className="text-[10.5px] font-medium flex items-center gap-1"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  <Calendar className="w-3.5 h-3.5" /> End date
                </span>
                <span className="text-[13.5px] font-bold mt-1 block tabular-nums-expressive">
                  {endDate ? formatDisplayDate(endDate) : 'Pick date'}
                </span>
              </button>
            </div>

            {statusChoice === 'completed' && !elapsed && (
              <div
                className="rounded-[20px] p-3.5 flex items-start gap-2.5 text-[11.5px]"
                style={{
                  backgroundColor: 'var(--m3-tertiary-container)',
                  color: 'var(--m3-on-tertiary-container)',
                }}
              >
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Your end date ({formatDisplayDate(endDate)}) has not elapsed yet. Completion can
                  only be marked once that date passes.
                </span>
              </div>
            )}

            {statusChoice === 'completed' && elapsed && (
              <div
                className="rounded-[20px] p-3.5 flex items-start gap-2.5 text-[11.5px]"
                style={{
                  backgroundColor: 'var(--m3-success-container)',
                  color: 'var(--m3-on-success-container)',
                }}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>End date has elapsed — articleship will be marked complete.</span>
              </div>
            )}
            {datesInverted && (
              <div
                className="rounded-[20px] p-3.5 text-[11.5px] font-semibold"
                style={{
                  backgroundColor: 'var(--m3-error-container)',
                  color: 'var(--m3-on-error-container)',
                }}
              >
                End date must be on or after the start date.
              </div>
            )}
          </section>

          <button
            type="button"
            disabled={datesInverted || datesMissing}
            onClick={() => {
              triggerHaptic('confirm', 12);
              setAttemptedStepError(false);
              setStep(2);
            }}
            className="w-full h-13 rounded-full text-[14.5px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm disabled:opacity-45"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            {datesMissing ? 'Pick articleship dates to continue' : 'Next: Certificate Level'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step >= 2 && currentLevel && (
        <div className="space-y-3.5">
          {/* Dedicated Level Header Card */}
          <section
            className="rounded-[26px] p-4 space-y-2.5"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-extrabold font-display tracking-tight">
                  {STEP_META[step].title}
                </h2>
                <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Tap any {currentLevel.toLowerCase()} paper you have already passed. Result &amp; exam session are required for selected papers.
                </p>
              </div>
              <span
                className="px-2.5 py-1 rounded-full text-[12px] font-bold tabular-nums-expressive shrink-0"
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)',
                }}
              >
                {levelCounts[currentLevel]}/{currentLevelPapers.length}
              </span>
            </div>

            {/* Compact level summary pills showing progress across all 3 dedicated steps */}
            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              {LEVELS.map((lvl, idx) => {
                const lvlStep = (idx + 2) as SetupStep;
                const active = lvlStep === step;
                const total = ICAB_PAPERS.filter((p) => p.level === lvl).length;
                return (
                  <span
                    key={lvl}
                    className="px-2.5 py-1 rounded-full text-[10.5px] font-bold tabular-nums-expressive"
                    style={{
                      backgroundColor: active
                        ? 'var(--m3-primary)'
                        : levelCounts[lvl] > 0
                        ? 'var(--m3-success-container)'
                        : 'var(--m3-surface-container-high)',
                      color: active
                        ? 'var(--m3-on-primary)'
                        : levelCounts[lvl] > 0
                        ? 'var(--m3-on-success-container)'
                        : 'var(--m3-on-surface-variant)',
                    }}
                  >
                    {lvl}: {levelCounts[lvl]}/{total}
                  </span>
                );
              })}
            </div>
          </section>

          {attemptedStepError && incompleteCurrentLevelPapers.length > 0 && (
            <div
              className="rounded-[20px] p-3.5 flex items-start gap-2.5 text-[12px] font-semibold animate-m3-pop"
              style={{
                backgroundColor: 'var(--m3-error-container)',
                color: 'var(--m3-on-error-container)',
              }}
              role="alert"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Please select both result type and examination session for{' '}
                {incompleteCurrentLevelPapers.length === 1
                  ? 'the highlighted paper'
                  : `all ${incompleteCurrentLevelPapers.length} highlighted papers`}{' '}
                before continuing.
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            {currentLevelPapers.map((paper) => {
              const info = passedMap[paper.id];
              const checked = Boolean(info);
              const missingGrade = Boolean(checked && !info.grade);
              const missingSession = Boolean(checked && !info.sessionName.trim());
              const hasError = attemptedStepError && (missingGrade || missingSession);

              return (
                <div
                  key={paper.id}
                  className="rounded-[24px] p-3.5 space-y-2.5 transition-all"
                  style={{
                    backgroundColor: checked
                      ? hasError
                        ? 'color-mix(in srgb, var(--m3-error-container) 38%, var(--m3-surface-container-low))'
                        : 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-low)',
                    boxShadow: hasError ? 'inset 0 0 0 1.5px var(--m3-error)' : 'none',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => togglePaper(paper.id)}
                    className="w-full flex items-center gap-3 text-left press-scale"
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-transform motion-spring"
                      style={{
                        backgroundColor: checked
                          ? 'var(--m3-primary)'
                          : 'var(--m3-surface-container-highest)',
                        color: checked ? 'var(--m3-on-primary)' : 'transparent',
                        transform: checked ? 'scale(1.06)' : 'scale(1)',
                      }}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold leading-snug">
                        {paper.name}
                      </div>
                      <div
                        className="text-[11px]"
                        style={{
                          color: checked
                            ? 'var(--m3-on-primary-container)'
                            : 'var(--m3-on-surface-variant)',
                        }}
                      >
                        {checked
                          ? missingGrade || missingSession
                            ? 'Result & exam session required'
                            : `${formatGradeFull(info.grade as ICABGrade)} · ${info.sessionName}`
                          : `${paper.level} Level`}
                      </div>
                    </div>
                  </button>

                  {checked && info && (
                    <div className="grid grid-cols-1 gap-2 pl-9">
                      <M3PickerField
                        compact
                        required
                        label="Result type"
                        placeholder="Select result (required)"
                        value={info.grade ? formatGradeFull(info.grade) : ''}
                        error={
                          attemptedStepError && missingGrade
                            ? 'Result type is required when marked as completed.'
                            : undefined
                        }
                        onClick={() => setActiveGradePickerPaperId(paper.id)}
                      />
                      <M3PickerField
                        compact
                        required
                        label="Examination session"
                        placeholder="Select session (required)"
                        value={info.sessionName}
                        error={
                          attemptedStepError && missingSession
                            ? 'Examination session is required when marked as completed.'
                            : undefined
                        }
                        onClick={() => setActiveSessionPickerPaperId(paper.id)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {step === 4 && (
            <div
              className="rounded-[20px] px-4 py-3 flex items-center justify-between text-[12px] font-semibold tabular-nums-expressive"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface)',
              }}
            >
              <span style={{color: 'var(--m3-on-surface-variant)'}}>
                Total passed papers selected
              </span>
              <span className="font-extrabold" style={{color: 'var(--m3-primary)'}}>
                {totalSelectedCount} / {ICAB_PAPERS.length}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                setAttemptedStepError(false);
                setStep((step - 1) as SetupStep);
              }}
              className="h-12 px-5 rounded-full text-[13px] font-semibold flex items-center gap-1.5 press-scale"
              style={{
                backgroundColor: 'var(--m3-surface-container-high)',
                color: 'var(--m3-on-surface)',
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              onClick={handleAdvanceLevel}
              className="flex-1 h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              {nextStepLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Built-in Material 3 Expressive Pickers */}
      <M3DatePickerSheet
        open={pickingDate === 'start'}
        onClose={() => setPickingDate(null)}
        title="Articleship start date"
        value={startDate}
        onConfirm={(iso) => setStartDate(iso)}
      />
      <M3DatePickerSheet
        open={pickingDate === 'end'}
        onClose={() => setPickingDate(null)}
        title="Articleship end date"
        value={endDate}
        onConfirm={(iso) => setEndDate(iso)}
      />
      <M3SelectSheet
        open={Boolean(activeGradePickerPaperId)}
        onClose={() => setActiveGradePickerPaperId(null)}
        title="Result type"
        subtitle="Select how this paper was cleared"
        options={PASS_RESULT_OPTIONS}
        value={
          activeGradePickerPaperId && passedMap[activeGradePickerPaperId]?.grade
            ? (passedMap[activeGradePickerPaperId].grade as ICABGrade)
            : undefined
        }
        onSelect={(grade) => {
          if (activeGradePickerPaperId) {
            updatePaper(activeGradePickerPaperId, {grade});
          }
        }}
      />
      <M3SelectSheet
        open={Boolean(activeSessionPickerPaperId)}
        onClose={() => setActiveSessionPickerPaperId(null)}
        title="Examination session"
        subtitle="Select the session when you passed this paper"
        options={sessionOptions}
        value={
          activeSessionPickerPaperId ? passedMap[activeSessionPickerPaperId]?.sessionName : undefined
        }
        searchable
        searchPlaceholder="Search sessions..."
        allowCustom
        customButtonLabel="Add custom session"
        customDialogTitle="Custom examination session"
        customPlaceholder="e.g., May 2024"
        onAddCustom={(name) =>
          setCustomSessions((prev) => (prev.includes(name) ? prev : [name, ...prev]))
        }
        onSelect={(sessionName) => {
          if (activeSessionPickerPaperId) {
            updatePaper(activeSessionPickerPaperId, {sessionName});
          }
        }}
      />
    </div>
  );
}
