import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Info,
  Lock,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  GRADE_DEFS,
  ICAB_PAPERS,
  INITIAL_PAST_PAPER_SESSIONS,
  PAPER_BY_ID,
} from '../../data/icabCurriculum';
import {triggerHaptic} from '../../utils/haptics';
import {ChapterPart, PaperDef, PaperLevel, TrackerState} from '../../types/icab';
import {
  buildPastPaperArchive,
  computePaperProgress,
  computePaperStatuses,
  formatDurationCompact,
  getPastPaperEligibleSessions,
  getSessionReferenceCounts,
} from '../../utils/calculations';
import {
  M3RadialProgress,
  M3SegmentedTabs,
  PhoneBottomSheet,
} from '../m3/M3Controls';
import {M3ConfirmDialog} from '../m3/M3Pickers';
import {M3TargetHoursSheet} from '../m3/M3TargetHoursSheet';

interface PapersScreenProps {
  state: TrackerState;
  activeLevel: PaperLevel;
  onChangeLevel: (lvl: PaperLevel) => void;
  onToggleChapterPart: (paperId: string, chapterNo: number, part: ChapterPart, roundNo: number) => void;
  onTogglePastPaper: (paperId: string, sessionName: string, roundNo: number) => void;
  onSetPastPaperTarget: (paperId: string, target: number) => void;
  onSetTargetHours: (paperId: string, hours: number) => void;
  onSetActiveRound: (paperId: string, roundNo: number) => void;
  onStartRevisionRound: (paperId: string) => void;
  onDeleteRevisionRound: (paperId: string, roundNo: number) => void;
  onAddPastPaperSession: (label: string) => void;
  onRemovePastPaperSession: (label: string) => void;
  onAddAdditionalMaterial: (payload: {title: string; paperId?: string; note?: string}) => string;
  onToggleAdditionalMaterial: (id: string) => void;
  onDeleteAdditionalMaterial: (id: string) => void;
  initialOpenPaperId?: string | null;
  onClearInitialOpenPaper?: () => void;
}

const LEVELS: PaperLevel[] = ['Certificate', 'Professional', 'Advanced'];

export function PapersScreen({
  state,
  activeLevel,
  onChangeLevel,
  onToggleChapterPart,
  onTogglePastPaper,
  onSetPastPaperTarget,
  onSetTargetHours,
  onSetActiveRound,
  onStartRevisionRound,
  onDeleteRevisionRound,
  onAddPastPaperSession,
  onRemovePastPaperSession,
  onAddAdditionalMaterial,
  onToggleAdditionalMaterial,
  onDeleteAdditionalMaterial,
  initialOpenPaperId,
  onClearInitialOpenPaper,
}: PapersScreenProps) {
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(null);
  const [newPastSession, setNewPastSession] = useState('');
  const [detailSection, setDetailSection] = useState<'chapters' | 'pastPapers' | 'extra'>('chapters');
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (initialOpenPaperId && PAPER_BY_ID[initialOpenPaperId]) {
      const target = PAPER_BY_ID[initialOpenPaperId];
      onChangeLevel(target.level);
      setSelectedPaperId(target.id);
      setDetailSection(target.caseStudyOnly ? 'pastPapers' : 'chapters');
      onClearInitialOpenPaper?.();
    }
  }, [initialOpenPaperId, onChangeLevel, onClearInitialOpenPaper]);

  const statuses = useMemo(() => computePaperStatuses(state.sessions), [state.sessions]);
  const levelPapers = useMemo(
    () => ICAB_PAPERS.filter((p) => p.level === activeLevel),
    [activeLevel]
  );

  // Effective high-value stats for the selected level:
  // Readiness is averaged ONLY over papers NOT yet completed (passed/exempted excluded).
  const levelStats = useMemo(() => {
    const cleared = levelPapers.filter((p) => statuses[p.id]?.isPassed).length;
    const remainingStudyable = levelPapers.filter(
      (p) => !p.studyComingSoon && !statuses[p.id]?.isPassed
    );
    const hasAnyStudyable = levelPapers.some((p) => !p.studyComingSoon);
    const avgReadiness = hasAnyStudyable
      ? remainingStudyable.length > 0
        ? Math.round(
            remainingStudyable.reduce((acc, p) => {
              const prep = state.paperPrep[p.id];
              const eligiblePast = getPastPaperEligibleSessions(
                state.pastPaperSessions,
                state.sessions,
                new Date(),
                prep.pastPapers
              );
              const br = computePaperProgress(
                p,
                prep,
                eligiblePast,
                state.studyLogs,
                0
              );
              return acc + br.totalPct;
            }, 0) / remainingStudyable.length
          )
        : 100
      : Math.round((cleared / Math.max(1, levelPapers.length)) * 100);
    const levelIds = new Set(levelPapers.map((p) => p.id));
    const totalMinutes = state.studyLogs
      .filter((l) => levelIds.has(l.paperId))
      .reduce((acc, l) => acc + l.durationMinutes, 0);
    return {
      cleared,
      total: levelPapers.length,
      avgReadiness,
      totalMinutes,
    };
  }, [levelPapers, statuses, state.paperPrep, state.pastPaperSessions, state.sessions, state.studyLogs]);

  const selectedPaper: PaperDef | null = selectedPaperId ? PAPER_BY_ID[selectedPaperId] : null;
  const selectedPrep = selectedPaper ? state.paperPrep[selectedPaper.id] : null;

  return (
    <div className="space-y-4 pb-28">
      {/* Header with subtle (i) button explaining calculation */}
      <header className="pt-1 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight font-display">Papers</h1>
          <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
            {activeLevel} Level syllabus & readiness
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            setInfoOpen(true);
          }}
          className="w-10 h-10 rounded-full flex items-center justify-center press-scale shrink-0"
          style={{
            backgroundColor: 'var(--m3-surface-container-high)',
            color: 'var(--m3-on-surface)',
          }}
          aria-label="How readiness stats are counted"
        >
          <Info className="w-5 h-5" />
        </button>
      </header>

      {/* 3 Full-name Level Tabs (no All tab) */}
      <M3SegmentedTabs
        options={LEVELS.map((lvl) => ({id: lvl, label: lvl}))}
        value={activeLevel}
        onChange={(lvl) => onChangeLevel(lvl)}
        variant="primary"
      />

      {/* Effective Bento Stats Strip */}
      <section className="grid grid-cols-3 gap-2.5">
        <div
          className="rounded-[22px] p-3.5 text-center space-y-0.5"
          style={{
            backgroundColor: 'var(--m3-primary-container)',
            color: 'var(--m3-on-primary-container)',
          }}
        >
          <div className="text-[20px] font-extrabold leading-none tabular-nums-expressive font-display">
            {levelStats.cleared}/{levelStats.total}
          </div>
          <div className="text-[10.5px] font-semibold opacity-80">Cleared</div>
        </div>

        <div
          className="rounded-[22px] p-3.5 text-center space-y-0.5"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div className="text-[20px] font-extrabold leading-none tabular-nums-expressive font-display">
            {levelStats.avgReadiness}%
          </div>
          <div
            className="text-[10.5px] font-semibold"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            {activeLevel === 'Certificate' ? 'Completed' : 'Readiness'}
          </div>
        </div>

        <div
          className="rounded-[22px] p-3.5 text-center space-y-0.5"
          style={{backgroundColor: 'var(--m3-surface-container-low)'}}
        >
          <div className="text-[20px] font-extrabold leading-none tabular-nums-expressive font-display">
            {levelStats.totalMinutes > 0 ? formatDurationCompact(levelStats.totalMinutes) : '0m'}
          </div>
          <div
            className="text-[10.5px] font-semibold"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            Studied
          </div>
        </div>
      </section>

      {/* Expressive Paper Cards */}
      <div className="space-y-[3px]">
        {levelPapers.map((paper, idx) => {
          const totalCount = levelPapers.length;
          const rowRadius =
            totalCount === 1
              ? 'rounded-[26px]'
              : idx === 0
              ? 'rounded-t-[26px] rounded-b-[10px]'
              : idx === totalCount - 1
              ? 'rounded-t-[10px] rounded-b-[26px]'
              : 'rounded-[10px]';
          const prep = state.paperPrep[paper.id];
          const status = statuses[paper.id];
          const eligiblePast = getPastPaperEligibleSessions(
            state.pastPaperSessions,
            state.sessions,
            new Date(),
            prep.pastPapers
          );
          const breakdown = computePaperProgress(
            paper,
            prep,
            eligiblePast,
            state.studyLogs,
            0
          );
          const latestRoundNo = prep.revisionRounds.length;
          const latestRoundBreakdown =
            latestRoundNo > 0
              ? computePaperProgress(
                  paper,
                  prep,
                  getPastPaperEligibleSessions(
                    state.pastPaperSessions,
                    state.sessions,
                    new Date(),
                    prep.revisionRounds[latestRoundNo - 1]?.pastPapers || []
                  ),
                  state.studyLogs,
                  latestRoundNo
                )
              : null;
          const gradeMeta = status?.passedByGrade ? GRADE_DEFS[status.passedByGrade] : null;
          const studyMins = state.studyLogs
            .filter((l) => l.paperId === paper.id)
            .reduce((sum, l) => sum + l.durationMinutes, 0);
          const extraCount = state.additionalMaterials.filter((m) => m.paperId === paper.id).length;

          const ringColor = status?.isPassed
            ? 'var(--m3-success)'
            : paper.studyComingSoon
            ? 'var(--m3-outline)'
            : 'var(--m3-primary)';

          return (
            <button
              key={paper.id}
              type="button"
              onClick={() => {
                triggerHaptic('tap', 10);
                setSelectedPaperId(paper.id);
                setDetailSection(paper.caseStudyOnly ? 'pastPapers' : 'chapters');
              }}
              className={`w-full text-left ${rowRadius} p-4 flex items-center gap-3.5 transition-all press-scale`}
              style={{
                backgroundColor: status?.isPassed
                  ? 'color-mix(in srgb, var(--m3-success-container) 38%, var(--m3-surface-container-low))'
                  : 'var(--m3-surface-container-low)',
              }}
            >
              {/* Tactile Radial Ring */}
              <M3RadialProgress
                value={status?.isPassed ? 100 : paper.studyComingSoon ? 0 : breakdown.totalPct}
                size={52}
                strokeWidth={5.5}
                color={ringColor}
                trackColor="var(--m3-surface-container-highest)"
              >
                {status?.isPassed ? (
                  <CheckCircle2 className="w-5 h-5" style={{color: 'var(--m3-success)'}} />
                ) : paper.studyComingSoon ? (
                  <Lock className="w-4 h-4 opacity-50" />
                ) : (
                  <span className="text-[11px] font-extrabold tabular-nums-expressive">
                    {Math.round(breakdown.totalPct)}%
                  </span>
                )}
              </M3RadialProgress>

              {/* Paper Info */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[14.5px] font-bold leading-snug">{paper.name}</h3>
                  <ChevronRight className="w-4 h-4 opacity-45 shrink-0 mt-0.5" />
                </div>

                <div
                  className="text-[11.5px] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums-expressive"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {status?.isPassed && gradeMeta ? (
                    <span className="font-semibold" style={{color: 'var(--m3-success)'}}>
                      {gradeMeta.meaning}
                    </span>
                  ) : paper.studyComingSoon ? (
                    <span>Checklist coming soon</span>
                  ) : paper.caseStudyOnly ? (
                    <span>
                      Cases {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget} ·{' '}
                      {Math.round((breakdown.caseStudyHours || 0) * 10) / 10}h
                      {(breakdown.caseStudyTargetHours || 0) > 0
                        ? ` / ${breakdown.caseStudyTargetHours}h`
                        : ' studied'}
                    </span>
                  ) : (
                    <span>
                      {breakdown.completedChapters}/{breakdown.totalChapters} chapters ·{' '}
                      {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget} past papers
                    </span>
                  )}

                  {studyMins > 0 && !paper.caseStudyOnly && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatDurationCompact(studyMins)}</span>
                    </>
                  )}
                  {extraCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{extraCount} extra</span>
                    </>
                  )}
                  {status?.attempts > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {status.attempts} attempt{status.attempts > 1 ? 's' : ''}
                      </span>
                    </>
                  )}
                </div>

                {latestRoundBreakdown && (
                  <div
                    className="text-[11px] font-semibold tabular-nums-expressive"
                    style={{color: 'var(--m3-tertiary)'}}
                  >
                    Revision round {latestRoundNo}: {Math.round(latestRoundBreakdown.totalPct)}%
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Info Sheet explaining readiness weights (opened from top-right (i) button) */}
      <PhoneBottomSheet
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        title="How readiness is calculated"
        subtitle="Weights automatically rescale if a syllabus part is missing"
      >
        <div className="space-y-3 pb-2 text-[13px]">
          {[
            {
              title: 'Past papers',
              pct: '30%',
              desc: 'Rolling latest sessions solved against your session target (default 10). Adding a newer session rolls out the oldest.',
            },
            {
              title: 'Chapter contents',
              pct: '20%',
              desc: 'Weighted by each chapter’s official ICAB syllabus percentage.',
            },
            {
              title: 'Interactive questions',
              pct: '20%',
              desc: 'Tracks completed interactive question sets weighted by chapter.',
            },
            {
              title: 'Self-test questions',
              pct: '30%',
              desc: 'Weighted highest inside chapter study to reflect exam readiness.',
            },
          ].map((row) => (
            <div
              key={row.title}
              className="rounded-[20px] p-3.5 flex items-start justify-between gap-3"
              style={{backgroundColor: 'var(--m3-surface-container-high)'}}
            >
              <div>
                <div className="font-bold">{row.title}</div>
                <p
                  className="text-[12px] mt-0.5 leading-relaxed"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {row.desc}
                </p>
              </div>
              <span
                className="text-[16px] font-extrabold tabular-nums-expressive shrink-0 font-display"
                style={{color: 'var(--m3-primary)'}}
              >
                {row.pct}
              </span>
            </div>
          ))}
          <p className="text-[11.5px] px-1 leading-relaxed" style={{color: 'var(--m3-on-surface-variant)'}}>
            Level readiness is averaged only across papers not yet passed or exempted. Case Study
            tracks past cases solved (50%) and study hours toward your target (50%) once you set an
            hour target.
          </p>
        </div>
      </PhoneBottomSheet>

      {/* Paper Detail Bottom Sheet */}
      {selectedPaper && selectedPrep && (
        <PaperDetailSheet
          paper={selectedPaper}
          prep={selectedPrep}
          state={state}
          detailSection={detailSection}
          setDetailSection={setDetailSection}
          newPastSession={newPastSession}
          setNewPastSession={setNewPastSession}
          onClose={() => setSelectedPaperId(null)}
          onToggleChapterPart={onToggleChapterPart}
          onTogglePastPaper={onTogglePastPaper}
          onSetPastPaperTarget={onSetPastPaperTarget}
          onSetTargetHours={onSetTargetHours}
          onSetActiveRound={onSetActiveRound}
          onStartRevisionRound={onStartRevisionRound}
          onDeleteRevisionRound={onDeleteRevisionRound}
          onAddPastPaperSession={onAddPastPaperSession}
          onRemovePastPaperSession={onRemovePastPaperSession}
          onAddAdditionalMaterial={onAddAdditionalMaterial}
          onToggleAdditionalMaterial={onToggleAdditionalMaterial}
          onDeleteAdditionalMaterial={onDeleteAdditionalMaterial}
        />
      )}
    </div>
  );
}

function RevisionRoundPill({
  label,
  active,
  accent,
  onClick,
  onLongPress,
}: {
  label: string;
  active: boolean;
  accent: 'primary' | 'tertiary';
  onClick: () => void;
  onLongPress?: () => void;
}) {
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = () => {
    if (!onLongPress) return;
    longPressedRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      triggerHaptic('longPress', 28);
      onLongPress();
    }, 500);
  };

  const handlePointerUp = () => {
    clearTimer();
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => {
        if (onLongPress) {
          e.preventDefault();
          clearTimer();
          triggerHaptic('longPress', 28);
          onLongPress();
        }
      }}
      onClick={() => {
        if (longPressedRef.current) {
          longPressedRef.current = false;
          return;
        }
        onClick();
      }}
      className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold shrink-0 select-none press-scale transition-colors"
      style={{
        backgroundColor: active
          ? accent === 'tertiary'
            ? 'var(--m3-tertiary)'
            : 'var(--m3-primary)'
          : 'var(--m3-surface-container-lowest)',
        color: active
          ? accent === 'tertiary'
            ? 'var(--m3-on-tertiary)'
            : 'var(--m3-on-primary)'
          : 'var(--m3-on-surface)',
      }}
    >
      {label}
    </button>
  );
}

function PaperDetailSheet({
  paper,
  prep,
  state,
  detailSection,
  setDetailSection,
  newPastSession,
  setNewPastSession,
  onClose,
  onToggleChapterPart,
  onTogglePastPaper,
  onSetPastPaperTarget,
  onSetTargetHours,
  onSetActiveRound,
  onStartRevisionRound,
  onDeleteRevisionRound,
  onAddPastPaperSession,
  onRemovePastPaperSession,
  onAddAdditionalMaterial,
  onToggleAdditionalMaterial,
  onDeleteAdditionalMaterial,
}: {
  paper: PaperDef;
  prep: TrackerState['paperPrep'][string];
  state: TrackerState;
  detailSection: 'chapters' | 'pastPapers' | 'extra';
  setDetailSection: (v: 'chapters' | 'pastPapers' | 'extra') => void;
  newPastSession: string;
  setNewPastSession: (v: string) => void;
  onClose: () => void;
  onToggleChapterPart: (paperId: string, chapterNo: number, part: ChapterPart, roundNo: number) => void;
  onTogglePastPaper: (paperId: string, sessionName: string, roundNo: number) => void;
  onSetPastPaperTarget: (paperId: string, target: number) => void;
  onSetTargetHours: (paperId: string, hours: number) => void;
  onSetActiveRound: (paperId: string, roundNo: number) => void;
  onStartRevisionRound: (paperId: string) => void;
  onDeleteRevisionRound: (paperId: string, roundNo: number) => void;
  onAddPastPaperSession: (label: string) => void;
  onRemovePastPaperSession: (label: string) => void;
  onAddAdditionalMaterial: (payload: {title: string; paperId?: string; note?: string}) => string;
  onToggleAdditionalMaterial: (id: string) => void;
  onDeleteAdditionalMaterial: (id: string) => void;
}) {
  const [roundToDelete, setRoundToDelete] = useState<number | null>(null);
  const [chapterFilter, setChapterFilter] = useState<'all' | 'remaining' | 'done'>('all');
  const [newExtraTitle, setNewExtraTitle] = useState('');
  const [newExtraNote, setNewExtraNote] = useState('');
  const [extraToDelete, setExtraToDelete] = useState<string | null>(null);
  const [pastSessionToDelete, setPastSessionToDelete] = useState<string | null>(null);
  const [targetHoursOpen, setTargetHoursOpen] = useState(false);

  const paperExtras = state.additionalMaterials.filter((m) => m.paperId === paper.id);

  const activeRound = Math.min(prep.activeRoundView, prep.revisionRounds.length);
  const effectiveChapters =
    activeRound > 0 && prep.revisionRounds[activeRound - 1]
      ? prep.revisionRounds[activeRound - 1].chapters
      : prep.chapters;
  const effectivePast =
    activeRound > 0 && prep.revisionRounds[activeRound - 1]
      ? prep.revisionRounds[activeRound - 1].pastPapers
      : prep.pastPapers;

  const eligiblePastSessions = useMemo(
    () =>
      getPastPaperEligibleSessions(
        state.pastPaperSessions,
        state.sessions,
        new Date(),
        effectivePast
      ),
    [state.pastPaperSessions, state.sessions, effectivePast]
  );
  const archiveItems = useMemo(
    () =>
      buildPastPaperArchive(
        state.sessions,
        state.customPastPaperLabels,
        INITIAL_PAST_PAPER_SESSIONS,
        state.pastPaperArchiveOrder
      ),
    [state.sessions, state.customPastPaperLabels, state.pastPaperArchiveOrder]
  );
  const archiveLabelKeys = useMemo(
    () => new Set(archiveItems.map((i) => i.label.trim().toLowerCase())),
    [archiveItems]
  );
  const upcomingSittings = useMemo(
    () =>
      state.sessions.filter(
        (s) => s.name.trim() && !archiveLabelKeys.has(s.name.trim().toLowerCase()) && !s.name.toLowerCase().includes('unknown') && !s.name.toLowerCase().includes('cannot recall')
      ),
    [state.sessions, archiveLabelKeys]
  );
  const pastDeleteCounts = useMemo(
    () =>
      pastSessionToDelete ? getSessionReferenceCounts(state, pastSessionToDelete) : null,
    [state, pastSessionToDelete]
  );

  const breakdown = computePaperProgress(
    paper,
    prep,
    eligiblePastSessions,
    state.studyLogs,
    activeRound
  );
  const statuses = computePaperStatuses(state.sessions);
  const status = statuses[paper.id];

  const maxTarget = eligiblePastSessions.length;
  const activeWindow = eligiblePastSessions.slice(0, Math.min(prep.pastPaperTarget, maxTarget));
  const loggedMinutes = state.studyLogs
    .filter((l) => l.paperId === paper.id)
    .reduce((acc, l) => acc + l.durationMinutes, 0);

  const isChapterComplete = (ch: PaperDef['chapters'][number]) => {
    const cp = effectiveChapters[ch.no] || {contents: false, interactive: false, selfTest: false};
    const parts: ChapterPart[] = ch.availableParts?.length
      ? ch.availableParts
      : ['contents', 'interactive', 'selfTest'];
    return parts.every((part) => Boolean(cp[part]));
  };

  const visibleChapters = paper.chapters.filter((ch) => {
    if (chapterFilter === 'all') return true;
    const isComplete = isChapterComplete(ch);
    return chapterFilter === 'done' ? isComplete : !isComplete;
  });

  if (paper.studyComingSoon) {
    return (
      <PhoneBottomSheet
        open={true}
        onClose={onClose}
        title={paper.name}
        subtitle="Certificate Level"
      >
        <div
          className="rounded-[26px] p-6 text-center space-y-3 my-2"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          <div
            className="w-14 h-14 rounded-[20px] mx-auto flex items-center justify-center"
            style={{
              backgroundColor: 'var(--m3-primary-container)',
              color: 'var(--m3-on-primary-container)',
            }}
          >
            <Lock className="w-6 h-6" />
          </div>
          <h4 className="text-[17px] font-bold font-display">Checklist coming soon</h4>
          <p
            className="text-[12.5px] leading-relaxed"
            style={{color: 'var(--m3-on-surface-variant)'}}
          >
            Chapter checklists and past paper tracking for Certificate Level papers will arrive in a
            future update. Grades, exemptions, and passes still count toward your 17-paper progress.
          </p>
          <div
            className="text-[13px] font-bold pt-1"
            style={{color: status?.isPassed ? 'var(--m3-success)' : 'var(--m3-on-surface)'}}
          >
            {status?.isPassed && status.passedByGrade
              ? GRADE_DEFS[status.passedByGrade].meaning
              : `${status?.attempts || 0} attempt(s) logged`}
          </div>
        </div>
      </PhoneBottomSheet>
    );
  }

  return (
    <>
      <PhoneBottomSheet
        open={true}
        onClose={onClose}
        title={paper.name}
        subtitle={`${paper.level} Level`}
      >
        <div className="space-y-4">
          {/* Streamlined Progress Summary (zero duplicate counts or bars) */}
          <div
            className="rounded-[24px] p-4 space-y-3.5"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <div className="flex items-center gap-3.5">
              <M3RadialProgress
                value={breakdown.totalPct}
                size={64}
                strokeWidth={6}
                color={activeRound > 0 ? 'var(--m3-tertiary)' : 'var(--m3-primary)'}
                trackColor="var(--m3-surface-container-lowest)"
              >
                <span className="text-[13.5px] font-extrabold font-display tabular-nums-expressive">
                  {Math.round(breakdown.totalPct)}%
                </span>
              </M3RadialProgress>

              <div className="min-w-0 flex-1 space-y-2.5">
                {!paper.caseStudyOnly ? (
                  <>
                    {(() => {
                      const chScore = Math.round(
                        breakdown.contentsPct * 0.2 +
                          breakdown.interactivePct * 0.2 +
                          breakdown.selfTestPct * 0.3
                      );
                      const ppScore = Math.round(breakdown.pastPaperPct * 0.3);
                      const chBarPct = (chScore / 70) * 100;
                      const ppBarPct = (ppScore / 30) * 100;
                      const accent = activeRound > 0 ? 'var(--m3-tertiary)' : 'var(--m3-primary)';
                      return (
                        <>
                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-none">
                              <span className="font-semibold truncate">
                                Chapters ·{' '}
                                <span
                                  className="tabular-nums-expressive"
                                  style={{color: 'var(--m3-on-surface-variant)'}}
                                >
                                  {breakdown.completedChapters}/{breakdown.totalChapters}
                                </span>
                              </span>
                              <span
                                className="font-extrabold tabular-nums-expressive shrink-0"
                                style={{color: accent}}
                              >
                                {chScore}/70
                              </span>
                            </div>
                            <div
                              className="h-1.5 w-full rounded-full overflow-hidden"
                              style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                            >
                              <div
                                className="h-full rounded-full transition-[width] duration-500 ease-out"
                                style={{
                                  width: chBarPct > 0 ? `${Math.max(4, chBarPct)}%` : '0%',
                                  backgroundColor: accent,
                                }}
                              />
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-none">
                              <span className="font-semibold truncate">
                                Past papers ·{' '}
                                <span
                                  className="tabular-nums-expressive"
                                  style={{color: 'var(--m3-on-surface-variant)'}}
                                >
                                  {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget}
                                </span>
                              </span>
                              <span
                                className="font-extrabold tabular-nums-expressive shrink-0"
                                style={{color: accent}}
                              >
                                {ppScore}/30
                              </span>
                            </div>
                            <div
                              className="h-1.5 w-full rounded-full overflow-hidden"
                              style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                            >
                              <div
                                className="h-full rounded-full transition-[width] duration-500 ease-out"
                                style={{
                                  width: ppBarPct > 0 ? `${Math.max(4, ppBarPct)}%` : '0%',
                                  backgroundColor: accent,
                                }}
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-none">
                        <span className="font-semibold truncate">
                          Past cases ·{' '}
                          <span
                            className="tabular-nums-expressive"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget}
                          </span>
                        </span>
                        <span
                          className="font-extrabold tabular-nums-expressive shrink-0"
                          style={{color: 'var(--m3-primary)'}}
                        >
                          {Math.round(breakdown.pastPaperPct)}%
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-out"
                          style={{
                            width:
                              breakdown.pastPaperPct > 0
                                ? `${Math.max(4, breakdown.pastPaperPct)}%`
                                : '0%',
                            backgroundColor: 'var(--m3-primary)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-[11.5px] leading-none">
                        <span className="font-semibold truncate">Study hours</span>
                        <span
                          className="font-extrabold tabular-nums-expressive shrink-0"
                          style={{color: 'var(--m3-primary)'}}
                        >
                          {formatDurationCompact(loggedMinutes)}
                          {prep.targetHours > 0 ? ` / ${prep.targetHours}h` : ''}
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full rounded-full overflow-hidden"
                        style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-500 ease-out"
                          style={{
                            width:
                              prep.targetHours > 0 && loggedMinutes > 0
                                ? `${Math.min(100, Math.max(4, (loggedMinutes / 60 / prep.targetHours) * 100))}%`
                                : '0%',
                            backgroundColor: 'var(--m3-primary)',
                          }}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Single compact Study target row */}
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tap', 8);
                setTargetHoursOpen(true);
              }}
              className="w-full rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left press-scale"
              style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
            >
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold tabular-nums-expressive truncate">
                  {prep.targetHours > 0
                    ? `${formatDurationCompact(loggedMinutes)} of ${prep.targetHours}h target`
                    : `${formatDurationCompact(loggedMinutes)} studied · No target`}
                </div>
              </div>
              <span
                className="h-7 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                style={{
                  backgroundColor: 'var(--m3-primary-container)',
                  color: 'var(--m3-on-primary-container)',
                }}
              >
                <Pencil className="w-3 h-3" />
                {prep.targetHours > 0 ? 'Edit' : 'Set target'}
              </span>
            </button>

            {/* Round pills + long-press deletion */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center gap-1.5 overflow-x-auto phone-scroll pb-0.5">
                <RevisionRoundPill
                  label="Base"
                  active={activeRound === 0}
                  accent="primary"
                  onClick={() => onSetActiveRound(paper.id, 0)}
                />
                {prep.revisionRounds.map((r) => (
                  <RevisionRoundPill
                    key={r.roundNo}
                    label={`Round ${r.roundNo}`}
                    active={activeRound === r.roundNo}
                    accent="tertiary"
                    onClick={() => onSetActiveRound(paper.id, r.roundNo)}
                    onLongPress={() => setRoundToDelete(r.roundNo)}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => onStartRevisionRound(paper.id)}
                  className="h-8 px-3 rounded-full text-[11.5px] font-semibold shrink-0 flex items-center gap-1 press-scale"
                  style={{
                    backgroundColor: 'var(--m3-secondary-container)',
                    color: 'var(--m3-on-secondary-container)',
                  }}
                >
                  <RotateCcw className="w-3 h-3" />
                  New round
                </button>
              </div>
              {prep.revisionRounds.length > 0 && (
                <p className="text-[10.5px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Long-press any revision round pill to delete it.
                </p>
              )}
            </div>
          </div>

          {/* Section switcher (Chapters / Past / Extra, or Cases / Extra for Case Study) */}
          <div
            className={`grid p-1 rounded-full gap-1 ${
              paper.caseStudyOnly ? 'grid-cols-2' : 'grid-cols-3'
            }`}
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            {!paper.caseStudyOnly && (
              <button
                type="button"
                onClick={() => setDetailSection('chapters')}
                className="h-9 rounded-full text-[11.5px] font-semibold transition-all whitespace-nowrap px-1"
                style={{
                  backgroundColor:
                    detailSection === 'chapters' ? 'var(--m3-surface-container-lowest)' : 'transparent',
                  color:
                    detailSection === 'chapters' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                }}
              >
                Chapters ({paper.chapters.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setDetailSection('pastPapers')}
              className="h-9 rounded-full text-[11.5px] font-semibold transition-all whitespace-nowrap px-1"
              style={{
                backgroundColor:
                  detailSection === 'pastPapers' ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color:
                  detailSection === 'pastPapers' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
              }}
            >
              {paper.caseStudyOnly ? 'Cases' : 'Past'} ({breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget})
            </button>
            <button
              type="button"
              onClick={() => setDetailSection('extra')}
              className="h-9 rounded-full text-[11.5px] font-semibold transition-all whitespace-nowrap px-1"
              style={{
                backgroundColor:
                  detailSection === 'extra' ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color:
                  detailSection === 'extra' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
              }}
            >
              Extra ({paperExtras.length})
            </button>
          </div>

          {/* Chapters checklist */}
          {!paper.caseStudyOnly && detailSection === 'chapters' && (
            <div className="space-y-2.5 pb-2">
              {/* Quick filter chips */}
              <div className="flex items-center gap-1.5">
                {(['all', 'remaining', 'done'] as const).map((f) => {
                  const active = chapterFilter === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setChapterFilter(f)}
                      className="h-7 px-3 rounded-full text-[11px] font-semibold capitalize press-scale"
                      style={{
                        backgroundColor: active
                          ? 'var(--m3-primary-container)'
                          : 'var(--m3-surface-container-high)',
                        color: active
                          ? 'var(--m3-on-primary-container)'
                          : 'var(--m3-on-surface-variant)',
                      }}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>

              {visibleChapters.length === 0 ? (
                <div
                  className="rounded-2xl py-6 text-center text-[12.5px]"
                  style={{color: 'var(--m3-on-surface-variant)'}}
                >
                  {chapterFilter === 'done'
                    ? 'No completed chapters yet.'
                    : 'Every chapter is complete!'}
                </div>
              ) : (
                visibleChapters.map((ch) => {
                  const cp = effectiveChapters[ch.no] || {
                    contents: false,
                    interactive: false,
                    selfTest: false,
                  };
                  const isComplete = isChapterComplete(ch);
                  return (
                    <div
                      key={ch.no}
                      className="rounded-[20px] p-3.5 transition-colors"
                      style={{
                        backgroundColor: isComplete
                          ? 'color-mix(in srgb, var(--m3-success-container) 45%, var(--m3-surface-container-lowest))'
                          : 'var(--m3-surface-container-lowest)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="text-[12.5px] font-semibold leading-snug">
                          {ch.no}. {ch.title}
                        </div>
                        <span
                          className="text-[11px] font-bold shrink-0 tabular-nums-expressive"
                          style={{
                            color: isComplete ? 'var(--m3-success)' : 'var(--m3-on-surface-variant)',
                          }}
                        >
                          {ch.weightPct}%
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            {key: 'contents', label: 'Contents'},
                            {key: 'interactive', label: 'Interactive'},
                            {key: 'selfTest', label: 'Self-Test'},
                          ] as const
                        ).map((pt) => {
                          const done = Boolean(cp[pt.key]);
                          return (
                            <button
                              key={pt.key}
                              type="button"
                              onClick={() =>
                                onToggleChapterPart(paper.id, ch.no, pt.key, activeRound)
                              }
                              className="h-9 rounded-[14px] text-[11px] font-semibold flex items-center justify-center gap-1 transition-all press-scale"
                              style={{
                                backgroundColor: done
                                  ? activeRound > 0
                                    ? 'var(--m3-tertiary)'
                                    : 'var(--m3-primary)'
                                  : 'var(--m3-surface-container-high)',
                                color: done
                                  ? activeRound > 0
                                    ? 'var(--m3-on-tertiary)'
                                    : 'var(--m3-on-primary)'
                                  : 'var(--m3-on-surface-variant)',
                              }}
                            >
                              {done && <Check className="w-3 h-3 shrink-0 stroke-[2.6]" />}
                              <span className="truncate">{pt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Past papers checklist */}
          {detailSection === 'pastPapers' && (
            <div className="space-y-3 pb-2">
              <div
                className="rounded-[20px] p-3.5 flex items-center justify-between gap-2"
                style={{backgroundColor: 'var(--m3-surface-container-high)'}}
              >
                <div className="text-[12px]">
                  <div className="font-semibold">
                    Latest {prep.pastPaperTarget} sessions target
                  </div>
                  <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                    Adding a newer session rolls out the oldest
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSetPastPaperTarget(paper.id, prep.pastPaperTarget - 1)}
                    className="w-8 h-8 rounded-full flex items-center justify-center press-scale"
                    style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                    aria-label="Decrease target"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm font-bold tabular-nums-expressive">
                    {prep.pastPaperTarget}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSetPastPaperTarget(paper.id, prep.pastPaperTarget + 1)}
                    className="w-8 h-8 rounded-full flex items-center justify-center press-scale"
                    style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                    aria-label="Increase target"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPastSession}
                  onChange={(e) => setNewPastSession(e.target.value)}
                  placeholder="Add new session"
                  className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
                  style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newPastSession.trim()) {
                      onAddPastPaperSession(newPastSession);
                      setNewPastSession('');
                    }
                  }}
                  className="h-10 px-4 rounded-full text-[12px] font-bold press-scale shrink-0"
                  style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                >
                  Add
                </button>
              </div>

              <div className="space-y-1.5">
                {archiveItems.map((item) => {
                  const sess = item.label;
                  const inWindow = activeWindow.includes(sess);
                  const solved = effectivePast.includes(sess);
                  const isCustom = item.source === 'custom';
                  const sourceSuffix =
                    item.source === 'sitting'
                      ? ' · From sitting'
                      : isCustom
                      ? ' · Custom'
                      : '';
                  const statusLabel = inWindow
                    ? 'In active target window'
                    : 'Older than target window';
                  return (
                    <div
                      key={sess}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[18px] transition-opacity ${
                        inWindow ? 'opacity-100' : 'opacity-55'
                      }`}
                      style={{
                        backgroundColor: solved
                          ? 'var(--m3-primary-container)'
                          : 'var(--m3-surface-container-lowest)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onTogglePastPaper(paper.id, sess, activeRound)}
                        className="flex-1 flex items-center gap-2.5 text-left min-w-0 press-scale"
                      >
                        <span
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: solved
                              ? 'var(--m3-primary)'
                              : 'var(--m3-surface-container-highest)',
                            color: solved ? 'var(--m3-on-primary)' : 'transparent',
                          }}
                        >
                          <Check className="w-3 h-3 stroke-[2.6]" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold truncate">{sess}</div>
                          <div
                            className="text-[10.5px]"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {statusLabel}
                            {sourceSuffix}
                          </div>
                        </div>
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => setPastSessionToDelete(sess)}
                          className="p-2 rounded-full opacity-65 hover:opacity-100 press-scale"
                          style={{color: 'var(--m3-error)'}}
                          aria-label={`Remove ${sess}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {upcomingSittings.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <div
                      className="text-[10.5px] font-bold px-1 uppercase tracking-wide"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Upcoming sittings · Excluded until exam day
                    </div>
                    {upcomingSittings.map((sitting) => {
                      const sess = sitting.name;
                      const solved = effectivePast.includes(sess);
                      return (
                        <div
                          key={sitting.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[18px] opacity-65"
                          style={{
                            backgroundColor: solved
                              ? 'var(--m3-primary-container)'
                              : 'var(--m3-surface-container-lowest)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => onTogglePastPaper(paper.id, sess, activeRound)}
                            className="flex-1 flex items-center gap-2.5 text-left min-w-0 press-scale"
                          >
                            <span
                              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: solved
                                  ? 'var(--m3-primary)'
                                  : 'var(--m3-surface-container-highest)',
                                color: solved ? 'var(--m3-on-primary)' : 'transparent',
                              }}
                            >
                              <Check className="w-3 h-3 stroke-[2.6]" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold truncate">{sess}</div>
                              <div
                                className="text-[10.5px]"
                                style={{color: 'var(--m3-on-surface-variant)'}}
                              >
                                {solved ? 'Upcoming · Solved early' : 'Upcoming · Not counted yet'}
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Extra materials section (tracked outside base paper preparation %) */}
          {detailSection === 'extra' && (
            <div className="space-y-3 pb-2">
              <div
                className="rounded-[20px] p-3.5 text-[11.5px] leading-relaxed"
                style={{
                  backgroundColor: 'var(--m3-surface-container-high)',
                  color: 'var(--m3-on-surface-variant)',
                }}
              >
                Additional books, handouts, or summaries for this paper — tracked outside base paper preparation %.
              </div>

              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newExtraTitle}
                    onChange={(e) => setNewExtraTitle(e.target.value)}
                    placeholder="Add extra material title..."
                    className="flex-1 h-10 px-3.5 rounded-[18px] text-[12.5px] outline-none"
                    style={{backgroundColor: 'var(--m3-surface-container-highest)'}}
                  />
                  <button
                    type="button"
                    disabled={!newExtraTitle.trim()}
                    onClick={() => {
                      const title = newExtraTitle.trim();
                      if (!title) return;
                      onAddAdditionalMaterial({
                        title,
                        paperId: paper.id,
                        note: newExtraNote.trim() || undefined,
                      });
                      setNewExtraTitle('');
                      setNewExtraNote('');
                    }}
                    className="h-10 px-4 rounded-full text-[12px] font-bold press-scale shrink-0 disabled:opacity-45"
                    style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
                  >
                    Add
                  </button>
                </div>
                <input
                  type="text"
                  value={newExtraNote}
                  onChange={(e) => setNewExtraNote(e.target.value)}
                  placeholder="Optional note or author..."
                  className="w-full h-9 px-3.5 rounded-[16px] text-[12px] outline-none"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                />
              </div>

              {paperExtras.length === 0 ? (
                <div
                  className="rounded-[20px] py-7 px-4 text-center text-[12.5px]"
                  style={{
                    backgroundColor: 'var(--m3-surface-container-lowest)',
                    color: 'var(--m3-on-surface-variant)',
                  }}
                >
                  No extra materials added for this paper yet.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {paperExtras.map((mat) => (
                    <div
                      key={mat.id}
                      className="rounded-[18px] px-3.5 py-3 flex items-start gap-2.5"
                      style={{
                        backgroundColor: mat.completed
                          ? 'color-mix(in srgb, var(--m3-success-container) 50%, var(--m3-surface-container-lowest))'
                          : 'var(--m3-surface-container-lowest)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleAdditionalMaterial(mat.id)}
                        className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 press-scale"
                        style={{
                          backgroundColor: mat.completed
                            ? 'var(--m3-success)'
                            : 'var(--m3-surface-container-highest)',
                          color: mat.completed ? 'var(--m3-on-success)' : 'transparent',
                        }}
                        aria-label={`Toggle ${mat.title} completed`}
                      >
                        <Check className="w-3 h-3 stroke-[2.8]" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-[13px] font-semibold leading-snug ${
                            mat.completed ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {mat.title}
                        </div>
                        <div
                          className="text-[10.5px] mt-0.5 tabular-nums-expressive"
                          style={{color: 'var(--m3-on-surface-variant)'}}
                        >
                          {mat.totalMinutes > 0
                            ? `${formatDurationCompact(mat.totalMinutes)} studied`
                            : 'Not studied yet'}
                        </div>
                        {mat.note && (
                          <div
                            className="text-[10.5px] mt-0.5"
                            style={{color: 'var(--m3-on-surface-variant)'}}
                          >
                            {mat.note}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setExtraToDelete(mat.id)}
                        className="p-1.5 rounded-full opacity-55 hover:opacity-100 press-scale shrink-0"
                        style={{color: 'var(--m3-error)'}}
                        aria-label={`Delete ${mat.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </PhoneBottomSheet>

      {/* Material 3 Expressive Long-Press Delete Round Confirmation Dialog */}
      <M3ConfirmDialog
        open={roundToDelete !== null}
        onClose={() => setRoundToDelete(null)}
        onConfirm={() => {
          if (roundToDelete !== null) {
            onDeleteRevisionRound(paper.id, roundToDelete);
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title={`Delete Revision Round ${roundToDelete ?? ''}?`}
        message="All ticks and past papers inside this revision round will be removed. Your base preparation and other rounds stay untouched."
        confirmLabel="Delete round"
        cancelLabel="Keep"
        destructive
      />

      {/* Delete Extra Material Confirmation Dialog */}
      <M3ConfirmDialog
        open={extraToDelete !== null}
        onClose={() => setExtraToDelete(null)}
        onConfirm={() => {
          if (extraToDelete) {
            onDeleteAdditionalMaterial(extraToDelete);
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title="Delete extra material?"
        message="This removes the item from this paper’s Extra list. Base paper preparation is unaffected."
        confirmLabel="Delete"
        cancelLabel="Keep"
        destructive
      />

      {/* Delete Custom Past Paper Session Confirmation Dialog */}
      <M3ConfirmDialog
        open={pastSessionToDelete !== null}
        onClose={() => setPastSessionToDelete(null)}
        onConfirm={() => {
          if (pastSessionToDelete) {
            onRemovePastPaperSession(pastSessionToDelete);
          }
        }}
        icon={<Trash2 className="w-6 h-6" />}
        title={`Delete ${pastSessionToDelete || 'label'}?`}
        message={
          pastDeleteCounts && pastDeleteCounts.total > 0
            ? `Referenced by ${[
                pastDeleteCounts.solvedPastPapers > 0
                  ? `${pastDeleteCounts.solvedPastPapers} solved past ${pastDeleteCounts.solvedPastPapers === 1 ? 'paper' : 'papers'}`
                  : null,
                pastDeleteCounts.studyLogs > 0
                  ? `${pastDeleteCounts.studyLogs} study ${pastDeleteCounts.studyLogs === 1 ? 'log' : 'logs'}`
                  : null,
              ]
                .filter(Boolean)
                .join(' and ')}. Deleting clears those checklist tags while keeping logged study minutes intact.`
            : 'Removes this custom label from your past paper archive. Built-in entries and exam sittings stay protected.'
        }
        confirmLabel="Delete"
        cancelLabel="Keep"
        destructive
      />

      {/* Editable Study Hour Target Sheet */}
      <M3TargetHoursSheet
        open={targetHoursOpen}
        onClose={() => setTargetHoursOpen(false)}
        paperName={paper.name}
        hours={prep.targetHours}
        loggedText={formatDurationCompact(loggedMinutes)}
        onSave={(h) => onSetTargetHours(paper.id, h)}
      />
    </>
  );
}
