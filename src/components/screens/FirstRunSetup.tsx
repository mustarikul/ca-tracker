import React, {useMemo, useRef, useState} from 'react';
import {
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
import {formatDisplayDate, parseLocalDate} from '../../utils/calculations';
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
  const [step, setStep] = useState<1 | 2>(1);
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
  const [startDate, setStartDate] = useState(state.articleship.startDate || '2025-01-01');
  const [endDate, setEndDate] = useState(state.articleship.endDate || '2027-12-31');
  const [statusChoice, setStatusChoice] = useState<'notStarted' | 'active' | 'completed'>(() => {
    if (state.articleship.confirmedComplete && isEndDateElapsed(state.articleship.endDate)) {
      return 'completed';
    }
    const start = parseLocalDate(state.articleship.startDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return today < start ? 'notStarted' : 'active';
  });
  const [pickingDate, setPickingDate] = useState<null | 'start' | 'end'>(null);

  // Step 2: Papers already passed — starts clean unless real user entries already exist
  const [passedMap, setPassedMap] = useState<
    Record<string, {grade: ICABGrade; sessionName: string}>
  >(() => {
    const pre: Record<string, {grade: ICABGrade; sessionName: string}> = {};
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

  const [levelFilter, setLevelFilter] = useState<PaperLevel>('Certificate');
  const [activeGradePickerPaperId, setActiveGradePickerPaperId] = useState<string | null>(null);
  const [activeSessionPickerPaperId, setActiveSessionPickerPaperId] = useState<string | null>(null);

  // Android back on step 2 returns cleanly to step 1 instead of closing app
  useBackHandler(step === 2, () => setStep(1));

  const elapsed = isEndDateElapsed(endDate);
  const datesInverted = Boolean(startDate && endDate && endDate < startDate);

  const sessionOptions = useMemo<M3SelectOption[]>(() => {
    const unique = Array.from(
      new Set([...customSessions, ...state.pastPaperSessions, ...INITIAL_PAST_PAPER_SESSIONS])
    );
    return [
      {
        value: CANNOT_RECALL_LABEL,
        label: CANNOT_RECALL_LABEL,
        subtitle: 'Groups this paper under earlier records without a fixed date',
        tone: 'neutral',
      },
      ...unique.map((name) => ({
        value: name,
        label: name,
      })),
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
        const copy = {...prev};
        delete copy[paperId];
        return copy;
      }
      return {
        ...prev,
        [paperId]: {
          grade: 'B',
          sessionName: CANNOT_RECALL_LABEL,
        },
      };
    });
  };

  const updatePaper = (paperId: string, patch: Partial<{grade: ICABGrade; sessionName: string}>) => {
    setPassedMap((prev) => {
      if (!prev[paperId]) return prev;
      return {...prev, [paperId]: {...prev[paperId], ...patch}};
    });
  };

  const handleFinish = () => {
    const passedPapers: OnboardingPassedPaper[] = Object.entries(passedMap).map(
      ([paperId, info]) => ({
        paperId,
        grade: info.grade,
        sessionName: info.sessionName,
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

  const filteredPapers = ICAB_PAPERS.filter((p) => p.level === levelFilter);
  const selectedCount = Object.keys(passedMap).length;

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
              {step === 1 ? 'Profile & articleship · Step 1 of 2' : 'Papers already passed · Step 2 of 2'}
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

      {/* Expressive rounded step indicator */}
      <div className="grid grid-cols-2 gap-2">
        <div className="h-2 rounded-full" style={{backgroundColor: 'var(--m3-primary)'}} />
        <div
          className="h-2 rounded-full transition-colors duration-300"
          style={{
            backgroundColor: step === 2 ? 'var(--m3-primary)' : 'var(--m3-secondary-container)',
          }}
        />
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
              onClick={() => backupFileRef.current?.click()}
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

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {id: 'notStarted', label: 'Not started'},
                  {id: 'active', label: 'In progress'},
                  {id: 'completed', label: 'Completed'},
                ] as const
              ).map((opt) => {
                const active = statusChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusChoice(opt.id)}
                    className="h-10 rounded-[18px] text-[11.5px] font-semibold transition-all press-scale"
                    style={{
                      backgroundColor: active
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-highest)',
                      color: active ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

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
                  {formatDisplayDate(startDate)}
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
                  {formatDisplayDate(endDate)}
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
            disabled={datesInverted}
            onClick={() => setStep(2)}
            className="w-full h-13 rounded-full text-[14.5px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm disabled:opacity-45"
            style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
          >
            Next: Papers passed
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3.5">
          <section
            className="rounded-[26px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-bold font-display">Papers already passed</h2>
                <p className="text-[12px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Leave blank if starting fresh. Tap any paper you cleared.
                </p>
              </div>
              <span
                className="text-[13px] font-bold tabular-nums-expressive shrink-0"
                style={{color: 'var(--m3-primary)'}}
              >
                {selectedCount}/17
              </span>
            </div>

            {/* Full level names — Certificate / Professional / Advanced */}
            <div
              className="grid grid-cols-3 p-1 rounded-full gap-1"
              style={{backgroundColor: 'var(--m3-surface-container-high)'}}
            >
              {LEVELS.map((lvl) => {
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className="h-9 rounded-full text-[11.5px] font-semibold transition-all whitespace-nowrap px-1"
                    style={{
                      backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                      color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                    }}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="space-y-2.5">
            {filteredPapers.map((paper) => {
              const info = passedMap[paper.id];
              const checked = Boolean(info);
              return (
                <div
                  key={paper.id}
                  className="rounded-[24px] p-3.5 space-y-2.5 transition-all"
                  style={{
                    backgroundColor: checked
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-low)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => togglePaper(paper.id)}
                    className="w-full flex items-center gap-3 text-left press-scale"
                  >
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: checked
                          ? 'var(--m3-primary)'
                          : 'var(--m3-surface-container-highest)',
                        color: checked ? 'var(--m3-on-primary)' : 'transparent',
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
                        {paper.level} Level
                      </div>
                    </div>
                  </button>

                  {checked && info && (
                    <div className="grid grid-cols-1 gap-2 pl-9">
                      <M3PickerField
                        compact
                        label="Result type"
                        value={formatGradeFull(info.grade)}
                        onClick={() => setActiveGradePickerPaperId(paper.id)}
                      />
                      <M3PickerField
                        compact
                        label="Examination session"
                        value={info.sessionName}
                        onClick={() => setActiveSessionPickerPaperId(paper.id)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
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
              onClick={handleFinish}
              className="flex-1 h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              Start tracking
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
        value={activeGradePickerPaperId ? passedMap[activeGradePickerPaperId]?.grade : undefined}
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
