import {useState} from 'react';
import {ArrowLeft, ArrowRight, Calendar, Check, CheckCircle2, ShieldCheck} from 'lucide-react';
import {GRADE_DEFS, ICAB_PAPERS, INITIAL_PAST_PAPER_SESSIONS} from '../../data/icabCurriculum';
import {ICABGrade, PaperLevel, TrackerState} from '../../types/icab';
import {OnboardingPassedPaper} from '../../store/useTrackerStore';
import {formatDisplayDate, parseLocalDate} from '../../utils/calculations';
import {M3DatePickerSheet} from '../m3/M3DateTimePickers';
import {M3AppIcon} from '../m3/M3Icon';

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
  onCancel?: () => void;
}

const PASS_GRADES: ICABGrade[] = ['A', 'B', 'ex', 'ep', 'cn'];

const SESSION_OPTIONS = [
  ...INITIAL_PAST_PAPER_SESSIONS,
  'Earlier / Prior Session',
];

function isEndDateElapsed(iso: string): boolean {
  if (!iso) return false;
  const end = parseLocalDate(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return today.getTime() > end.getTime();
}

export function FirstRunSetup({state, onComplete, onCancel}: FirstRunSetupProps) {
  const [step, setStep] = useState<1 | 2>(1);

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

  // Step 2: Papers already passed, grade & session
  const [passedMap, setPassedMap] = useState<
    Record<string, {grade: ICABGrade; sessionName: string}>
  >(() => {
    const pre: Record<string, {grade: ICABGrade; sessionName: string}> = {};
    for (const s of state.sessions) {
      for (const e of s.entries) {
        if (e.status === 'graded' && e.grade && (GRADE_DEFS[e.grade].countsAsPassed || e.grade === 'cn')) {
          if (!pre[e.paperId]) {
            pre[e.paperId] = {grade: e.grade, sessionName: s.name};
          }
        }
      }
    }
    return pre;
  });
  const [customSession, setCustomSession] = useState('');
  const [levelFilter, setLevelFilter] = useState<'All' | PaperLevel>('All');

  const elapsed = isEndDateElapsed(endDate);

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
          sessionName: customSession.trim() || state.pastPaperSessions[0] || 'November 2026',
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

  const filteredPapers = ICAB_PAPERS.filter((p) => levelFilter === 'All' || p.level === levelFilter);
  const selectedCount = Object.keys(passedMap).length;
  const sessionChoices = Array.from(
    new Set([
      ...(customSession.trim() ? [customSession.trim()] : []),
      ...state.pastPaperSessions,
      ...SESSION_OPTIONS,
    ])
  );

  return (
    <div className="flex flex-col min-h-full pb-8 pt-2 space-y-4">
      {/* Intro & step progress */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <M3AppIcon size={40} shape="squircle" />
          <div>
            <h1 className="text-[19px] font-bold tracking-tight leading-tight">
              First-time setup
            </h1>
            <p className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
              Step {step} of 2 · Editable later in Settings
            </p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[12px] font-semibold px-3 py-1.5 rounded-full"
            style={{
              backgroundColor: 'var(--m3-surface-container-high)',
              color: 'var(--m3-on-surface-variant)',
            }}
          >
            Close
          </button>
        )}
      </div>

      {/* Step indicator track */}
      <div className="grid grid-cols-2 gap-2">
        <div className="h-1.5 rounded-full" style={{backgroundColor: 'var(--m3-primary)'}} />
        <div
          className="h-1.5 rounded-full transition-colors"
          style={{
            backgroundColor: step === 2 ? 'var(--m3-primary)' : 'var(--m3-secondary-container)',
          }}
        />
      </div>

      {step === 1 && (
        <div className="space-y-4">
          {/* Personal Information Card */}
          <section
            className="rounded-[26px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div>
              <h2 className="text-[15px] font-bold">Your ICAB profile</h2>
              <p className="text-[11px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
                Shown in your welcome header and editable anytime in Settings.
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
                  placeholder="e.g., Mustarikul Islam"
                  className="w-full h-10 px-3.5 rounded-2xl text-[13px] border outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    borderColor: 'var(--m3-outline-variant)',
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
                  placeholder="e.g., 123456"
                  className="w-full h-10 px-3.5 rounded-2xl text-[13px] border outline-none tabular-nums-expressive"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    borderColor: 'var(--m3-outline-variant)',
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
                  placeholder="e.g., Rahman Rahman Huq"
                  className="w-full h-10 px-3.5 rounded-2xl text-[13px] border outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    borderColor: 'var(--m3-outline-variant)',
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
                  placeholder="e.g., A. K. M. Rafiqul Islam, FCA"
                  className="w-full h-10 px-3.5 rounded-2xl text-[13px] border outline-none"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    borderColor: 'var(--m3-outline-variant)',
                  }}
                />
              </div>
            </div>
          </section>

          {/* Articleship Status & Dates */}
          <section
            className="rounded-[26px] p-4 space-y-3"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <h2 className="text-[15px] font-bold">Articleship status</h2>

            <div className="grid grid-cols-3 gap-1.5">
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
                    className="h-9 rounded-2xl text-[11px] font-semibold transition-all press-scale"
                    style={{
                      backgroundColor: active
                        ? 'var(--m3-primary)'
                        : 'var(--m3-surface-container-high)',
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
                className="text-left p-3 rounded-2xl border press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  borderColor: 'var(--m3-outline-variant)',
                }}
              >
                <span
                  className="text-[10px] font-medium flex items-center gap-1"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  <Calendar className="w-3 h-3" /> Start date
                </span>
                <span className="text-[13px] font-semibold mt-1 block tabular-nums-expressive">
                  {formatDisplayDate(startDate)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPickingDate('end')}
                className="text-left p-3 rounded-2xl border press-scale"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  borderColor: 'var(--m3-outline-variant)',
                }}
              >
                <span
                  className="text-[10px] font-medium flex items-center gap-1"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  <Calendar className="w-3 h-3" /> End date
                </span>
                <span className="text-[13px] font-semibold mt-1 block tabular-nums-expressive">
                  {formatDisplayDate(endDate)}
                </span>
              </button>
            </div>

            {statusChoice === 'completed' && !elapsed && (
              <div
                className="rounded-2xl p-3 flex items-start gap-2 text-[11px]"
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
                className="rounded-2xl p-3 flex items-start gap-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--m3-success-container)',
                  color: 'var(--m3-on-success-container)',
                }}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>End date has elapsed — articleship will be marked complete.</span>
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 press-scale shadow-sm"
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
            className="rounded-[24px] p-4 space-y-2.5"
            style={{backgroundColor: 'var(--m3-surface-container-low)'}}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold">Papers already passed</h2>
                <p className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Select each paper cleared, its grade, and which session
                </p>
              </div>
              <span
                className="text-[12px] font-bold tabular-nums-expressive shrink-0"
                style={{color: 'var(--m3-primary)'}}
              >
                {selectedCount}/17
              </span>
            </div>

            <input
              type="text"
              value={customSession}
              onChange={(e) => setCustomSession(e.target.value)}
              placeholder="Optional custom session (e.g., May 2024)"
              className="w-full h-9 px-3 rounded-xl text-[12px] border outline-none"
              style={{
                backgroundColor: 'var(--m3-surface-container-lowest)',
                borderColor: 'var(--m3-outline-variant)',
              }}
            />

            <div
              className="flex p-1 rounded-full gap-1"
              style={{backgroundColor: 'var(--m3-surface-container-high)'}}
            >
              {(['All', 'Certificate', 'Professional', 'Advanced'] as const).map((lvl) => {
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className="flex-1 h-7 rounded-full text-[11px] font-semibold"
                    style={{
                      backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                      color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                    }}
                  >
                    {lvl === 'Certificate' ? 'Cert' : lvl === 'Professional' ? 'Prof' : lvl === 'Advanced' ? 'Adv' : 'All'}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="space-y-2">
            {filteredPapers.map((paper) => {
              const info = passedMap[paper.id];
              const checked = Boolean(info);
              return (
                <div
                  key={paper.id}
                  className="rounded-[20px] p-3 border space-y-2 transition-colors"
                  style={{
                    backgroundColor: checked
                      ? 'var(--m3-primary-container)'
                      : 'var(--m3-surface-container-low)',
                    borderColor: checked ? 'var(--m3-primary)' : 'var(--m3-outline-variant)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => togglePaper(paper.id)}
                    className="w-full flex items-center gap-2.5 text-left"
                  >
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: checked
                          ? 'var(--m3-primary)'
                          : 'var(--m3-surface-container-high)',
                        color: checked ? 'var(--m3-on-primary)' : 'transparent',
                      }}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold leading-snug truncate">
                        {paper.name}
                      </div>
                      <div
                        className="text-[10px]"
                        style={{
                          color: checked
                            ? 'var(--m3-on-primary-container)'
                            : 'var(--m3-on-surface-variant)',
                        }}
                      >
                        {paper.code} · {paper.level}
                      </div>
                    </div>
                  </button>

                  {checked && info && (
                    <div className="grid grid-cols-[84px_1fr] gap-2 pl-7">
                      <select
                        value={info.grade}
                        onChange={(e) =>
                          updatePaper(paper.id, {grade: e.target.value as ICABGrade})
                        }
                        className="h-8 px-2 rounded-xl text-[11px] font-semibold border outline-none"
                        style={{
                          backgroundColor: 'var(--m3-surface-container-lowest)',
                          borderColor: 'var(--m3-outline-variant)',
                          color: 'var(--m3-on-surface)',
                        }}
                      >
                        {PASS_GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g} ({GRADE_DEFS[g].code === 'ex' ? 'Exempt' : GRADE_DEFS[g].code === 'ep' ? 'Earlier' : GRADE_DEFS[g].code === 'cn' ? 'Conv.' : 'Pass'})
                          </option>
                        ))}
                      </select>

                      <select
                        value={info.sessionName}
                        onChange={(e) => updatePaper(paper.id, {sessionName: e.target.value})}
                        className="h-8 px-2 rounded-xl text-[11px] border outline-none"
                        style={{
                          backgroundColor: 'var(--m3-surface-container-lowest)',
                          borderColor: 'var(--m3-outline-variant)',
                          color: 'var(--m3-on-surface)',
                        }}
                      >
                        {sessionChoices.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="h-12 px-4 rounded-full text-[13px] font-semibold flex items-center gap-1.5 press-scale"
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
              Continue to CA Tracker
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Built-in M3 Expressive Date Pickers */}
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
    </div>
  );
}
