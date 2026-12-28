import {useState} from 'react';
import {
  Check,
  ChevronRight,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {GRADE_DEFS, ICAB_PAPERS, PAPER_BY_ID} from '../../data/icabCurriculum';
import {ChapterPart, PaperDef, PaperLevel, TrackerState} from '../../types/icab';
import {
  computePaperProgress,
  computePaperStatuses,
  formatDurationCompact,
} from '../../utils/calculations';
import {ExpressiveProgress, PhoneBottomSheet} from '../m3/M3Controls';

interface PapersScreenProps {
  state: TrackerState;
  onToggleChapterPart: (paperId: string, chapterNo: number, part: ChapterPart, roundNo: number) => void;
  onTogglePastPaper: (paperId: string, sessionName: string, roundNo: number) => void;
  onSetPastPaperTarget: (paperId: string, target: number) => void;
  onSetTargetHours: (paperId: string, hours: number) => void;
  onSetActiveRound: (paperId: string, roundNo: number) => void;
  onStartRevisionRound: (paperId: string) => void;
  onAddPastPaperSession: (label: string) => void;
  onRemovePastPaperSession: (label: string) => void;
}

export function PapersScreen({
  state,
  onToggleChapterPart,
  onTogglePastPaper,
  onSetPastPaperTarget,
  onSetTargetHours,
  onSetActiveRound,
  onStartRevisionRound,
  onAddPastPaperSession,
  onRemovePastPaperSession,
}: PapersScreenProps) {
  const [levelFilter, setLevelFilter] = useState<'All' | PaperLevel>('All');
  const [selectedPaperId, setSelectedPaperId] = useState<string | null>(null);
  const [newPastSession, setNewPastSession] = useState('');
  const [detailSection, setDetailSection] = useState<'chapters' | 'pastPapers'>('chapters');

  const statuses = computePaperStatuses(state.sessions);
  const filtered = ICAB_PAPERS.filter((p) => levelFilter === 'All' || p.level === levelFilter);
  const selectedPaper: PaperDef | null = selectedPaperId ? PAPER_BY_ID[selectedPaperId] : null;
  const selectedPrep = selectedPaper ? state.paperPrep[selectedPaper.id] : null;

  return (
    <div className="space-y-4 pb-28">
      <div className="pt-1">
        <h1 className="text-[22px] font-bold tracking-tight">Papers</h1>
        <p className="text-[12px] mt-0.5" style={{color: 'var(--m3-on-surface-variant)'}}>
          30% past papers · 20% contents · 20% IQ · 30% self-test
        </p>
      </div>

      {/* Level filter segmented strip */}
      <div
        className="flex items-center gap-1 p-1 rounded-full"
        style={{backgroundColor: 'var(--m3-surface-container-high)'}}
      >
        {(['All', 'Certificate', 'Professional', 'Advanced'] as const).map((lvl) => {
          const active = levelFilter === lvl;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className="flex-1 h-8 rounded-full text-[11px] font-semibold transition-all whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color: active ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
                boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              {lvl === 'Certificate' ? 'Cert' : lvl === 'Professional' ? 'Prof' : lvl === 'Advanced' ? 'Adv' : 'All'}
            </button>
          );
        })}
      </div>

      {/* Paper rows */}
      <div className="space-y-2.5">
        {filtered.map((paper) => {
          const prep = state.paperPrep[paper.id];
          const status = statuses[paper.id];
          const breakdown = computePaperProgress(
            paper,
            prep,
            state.pastPaperSessions,
            state.studyLogs,
            0
          );
          const latestRoundNo = prep.revisionRounds.length;
          const latestRoundBreakdown =
            latestRoundNo > 0
              ? computePaperProgress(
                  paper,
                  prep,
                  state.pastPaperSessions,
                  state.studyLogs,
                  latestRoundNo
                )
              : null;

          const gradeMeta = status?.passedByGrade ? GRADE_DEFS[status.passedByGrade] : null;

          return (
            <button
              key={paper.id}
              type="button"
              onClick={() => {
                setSelectedPaperId(paper.id);
                setDetailSection(paper.caseStudyOnly ? 'pastPapers' : 'chapters');
              }}
              className="w-full text-left rounded-[22px] p-4 transition-all press-scale hover:opacity-95"
              style={{backgroundColor: 'var(--m3-surface-container-low)'}}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                    <span className="font-semibold">{paper.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{paper.level}</span>
                    {status?.attempts > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums-expressive">
                          {status.attempts} attempt{status.attempts > 1 ? 's' : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-[14px] font-semibold leading-snug mt-0.5 truncate">
                    {paper.name}
                  </h3>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {status?.isPassed && gradeMeta ? (
                    <span
                      className="text-[11px] font-bold"
                      style={{color: 'var(--m3-success)'}}
                    >
                      Passed ({gradeMeta.label})
                    </span>
                  ) : paper.studyComingSoon ? (
                    <span
                      className="text-[11px] font-semibold"
                      style={{color: 'var(--m3-on-surface-variant)'}}
                    >
                      Coming Soon
                    </span>
                  ) : (
                    <span
                      className="text-[13px] font-bold tabular-nums-expressive"
                      style={{color: 'var(--m3-primary)'}}
                    >
                      {Math.round(breakdown.totalPct)}%
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 opacity-50" />
                </div>
              </div>

              {!paper.studyComingSoon && (
                <div className="mt-2.5 space-y-1.5">
                  <ExpressiveProgress
                    value={breakdown.totalPct}
                    height={7}
                    tone={status?.isPassed ? 'success' : 'primary'}
                  />
                  <div
                    className="flex items-center justify-between text-[11px] tabular-nums-expressive"
                    style={{color: 'var(--m3-on-surface-variant)'}}
                  >
                    {paper.caseStudyOnly ? (
                      <span>
                        Past cases {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget} ·{' '}
                        {Math.round((breakdown.caseStudyHours || 0) * 10) / 10}h /{' '}
                        {breakdown.caseStudyTargetHours}h
                      </span>
                    ) : (
                      <span>
                        {breakdown.completedChapters}/{breakdown.totalChapters} chapters · Past{' '}
                        {breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget}
                      </span>
                    )}
                    {latestRoundBreakdown && (
                      <span className="font-semibold" style={{color: 'var(--m3-tertiary)'}}>
                        Rev R{latestRoundNo}: {Math.round(latestRoundBreakdown.totalPct)}%
                      </span>
                    )}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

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
          onAddPastPaperSession={onAddPastPaperSession}
          onRemovePastPaperSession={onRemovePastPaperSession}
        />
      )}
    </div>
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
  onAddPastPaperSession,
  onRemovePastPaperSession,
}: {
  paper: PaperDef;
  prep: TrackerState['paperPrep'][string];
  state: TrackerState;
  detailSection: 'chapters' | 'pastPapers';
  setDetailSection: (v: 'chapters' | 'pastPapers') => void;
  newPastSession: string;
  setNewPastSession: (v: string) => void;
  onClose: () => void;
  onToggleChapterPart: (paperId: string, chapterNo: number, part: ChapterPart, roundNo: number) => void;
  onTogglePastPaper: (paperId: string, sessionName: string, roundNo: number) => void;
  onSetPastPaperTarget: (paperId: string, target: number) => void;
  onSetTargetHours: (paperId: string, hours: number) => void;
  onSetActiveRound: (paperId: string, roundNo: number) => void;
  onStartRevisionRound: (paperId: string) => void;
  onAddPastPaperSession: (label: string) => void;
  onRemovePastPaperSession: (label: string) => void;
}) {
  const activeRound = Math.min(prep.activeRoundView, prep.revisionRounds.length);
  const breakdown = computePaperProgress(
    paper,
    prep,
    state.pastPaperSessions,
    state.studyLogs,
    activeRound
  );
  const statuses = computePaperStatuses(state.sessions);
  const status = statuses[paper.id];

  const effectiveChapters =
    activeRound > 0 && prep.revisionRounds[activeRound - 1]
      ? prep.revisionRounds[activeRound - 1].chapters
      : prep.chapters;
  const effectivePast =
    activeRound > 0 && prep.revisionRounds[activeRound - 1]
      ? prep.revisionRounds[activeRound - 1].pastPapers
      : prep.pastPapers;

  const maxTarget = state.pastPaperSessions.length;
  const activeWindow = state.pastPaperSessions.slice(0, Math.min(prep.pastPaperTarget, maxTarget));
  const loggedMinutes = state.studyLogs
    .filter((l) => l.paperId === paper.id)
    .reduce((acc, l) => acc + l.durationMinutes, 0);

  if (paper.studyComingSoon) {
    return (
      <PhoneBottomSheet
        open={true}
        onClose={onClose}
        title={paper.name}
        subtitle={`${paper.code} · Certificate Level`}
      >
        <div
          className="rounded-[24px] p-5 text-center space-y-2.5 my-2"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          <div
            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style={{backgroundColor: 'var(--m3-primary-container)', color: 'var(--m3-on-primary-container)'}}
          >
            <Lock className="w-5 h-5" />
          </div>
          <h4 className="text-[16px] font-bold">Study features Coming Soon</h4>
          <p className="text-[12px] leading-relaxed" style={{color: 'var(--m3-on-surface-variant)'}}>
            Chapter checklists and past paper tracking for Certificate Level papers are coming in a
            future update. Grades, exemptions, and passes still count toward your 17-paper total and
            eligibility checks.
          </p>
          <p className="text-[12px] font-semibold pt-1">
            Status:{' '}
            {status?.isPassed
              ? `Passed (${status.passedByGrade})`
              : `${status?.attempts || 0} attempt(s) logged`}
          </p>
        </div>
      </PhoneBottomSheet>
    );
  }

  return (
    <PhoneBottomSheet
      open={true}
      onClose={onClose}
      title={paper.name}
      subtitle={`${paper.code} · ${paper.level}${paper.aliases ? ` · Legacy: ${paper.aliases[0]}` : ''}`}
    >
      <div className="space-y-4">
        {/* Progress Summary + Revision Rounds switcher */}
        <div
          className="rounded-[22px] p-4 space-y-3"
          style={{backgroundColor: 'var(--m3-surface-container-high)'}}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-medium" style={{color: 'var(--m3-on-surface-variant)'}}>
                {activeRound === 0 ? 'Base preparation' : `Revision round ${activeRound}`}
              </span>
              <div className="text-[28px] font-bold leading-tight tabular-nums-expressive">
                {Math.round(breakdown.totalPct)}%
              </div>
            </div>
            <button
              type="button"
              onClick={() => onStartRevisionRound(paper.id)}
              className="h-9 px-3 rounded-full text-[11px] font-semibold flex items-center gap-1.5 press-scale"
              style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New round
            </button>
          </div>

          <ExpressiveProgress
            value={breakdown.totalPct}
            height={10}
            tone={activeRound > 0 ? 'tertiary' : 'primary'}
          />

          {!paper.caseStudyOnly ? (
            <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] tabular-nums-expressive pt-1">
              {[
                {label: 'Past 30%', pct: breakdown.pastPaperPct},
                {label: 'CC 20%', pct: breakdown.contentsPct},
                {label: 'IQ 20%', pct: breakdown.interactivePct},
                {label: 'ST 30%', pct: breakdown.selfTestPct},
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl py-1.5 px-1"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                >
                  <div className="font-bold">{Math.round(m.pct)}%</div>
                  <div className="text-[10px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                    {m.label}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between text-[12px] pt-1">
              <span>
                Study hours: <strong>{formatDurationCompact(loggedMinutes)}</strong> /{' '}
                {prep.targetHours}h
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSetTargetHours(paper.id, Math.max(5, prep.targetHours - 5))}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onSetTargetHours(paper.id, prep.targetHours + 5)}
                  className="w-7 h-7 rounded-full flex items-center justify-center"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Round Tabs */}
          {prep.revisionRounds.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
              <button
                type="button"
                onClick={() => onSetActiveRound(paper.id, 0)}
                className="px-3 py-1 rounded-full text-[11px] font-semibold shrink-0"
                style={{
                  backgroundColor: activeRound === 0 ? 'var(--m3-primary)' : 'var(--m3-surface-container-lowest)',
                  color: activeRound === 0 ? 'var(--m3-on-primary)' : 'var(--m3-on-surface)',
                }}
              >
                Base ticks
              </button>
              {prep.revisionRounds.map((r) => (
                <button
                  key={r.roundNo}
                  type="button"
                  onClick={() => onSetActiveRound(paper.id, r.roundNo)}
                  className="px-3 py-1 rounded-full text-[11px] font-semibold shrink-0"
                  style={{
                    backgroundColor:
                      activeRound === r.roundNo ? 'var(--m3-tertiary)' : 'var(--m3-surface-container-lowest)',
                    color: activeRound === r.roundNo ? 'var(--m3-on-tertiary)' : 'var(--m3-on-surface)',
                  }}
                >
                  Revision R{r.roundNo}
                </button>
              ))}
            </div>
          )}

          {breakdown.wasRescaled && (
            <p className="text-[11px]" style={{color: 'var(--m3-tertiary)'}}>
              Weights totalled {breakdown.weightSumOriginal}% and were scaled proportionally to 100%.
            </p>
          )}
        </div>

        {/* Section switcher (Chapters vs Past Papers) */}
        {!paper.caseStudyOnly && (
          <div
            className="flex p-1 rounded-full"
            style={{backgroundColor: 'var(--m3-surface-container-high)'}}
          >
            <button
              type="button"
              onClick={() => setDetailSection('chapters')}
              className="flex-1 h-8 rounded-full text-[12px] font-semibold"
              style={{
                backgroundColor:
                  detailSection === 'chapters' ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color:
                  detailSection === 'chapters' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
              }}
            >
              Chapters ({paper.chapters.length})
            </button>
            <button
              type="button"
              onClick={() => setDetailSection('pastPapers')}
              className="flex-1 h-8 rounded-full text-[12px] font-semibold"
              style={{
                backgroundColor:
                  detailSection === 'pastPapers' ? 'var(--m3-surface-container-lowest)' : 'transparent',
                color:
                  detailSection === 'pastPapers' ? 'var(--m3-on-surface)' : 'var(--m3-on-surface-variant)',
              }}
            >
              Past Papers ({breakdown.pastPapersSolvedInWindow}/{breakdown.pastPaperTarget})
            </button>
          </div>
        )}

        {/* Chapters checklist */}
        {!paper.caseStudyOnly && detailSection === 'chapters' && (
          <div className="space-y-2 pb-2">
            {paper.chapters.map((ch) => {
              const cp = effectiveChapters[ch.no] || {contents: false, interactive: false, selfTest: false};
              const isComplete = cp.contents && cp.interactive && cp.selfTest;
              return (
                <div
                  key={ch.no}
                  className="rounded-[18px] p-3 border"
                  style={{
                    backgroundColor: isComplete
                      ? 'color-mix(in srgb, var(--m3-success-container) 45%, var(--m3-surface-container-low))'
                      : 'var(--m3-surface-container-lowest)',
                    borderColor: isComplete ? 'var(--m3-success)' : 'var(--m3-outline-variant)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="text-[12px] font-semibold leading-snug">
                      {ch.no}. {ch.title}
                    </div>
                    <span
                      className="text-[11px] font-semibold shrink-0 tabular-nums-expressive"
                      style={{color: isComplete ? 'var(--m3-success)' : 'var(--m3-on-surface-variant)'}}
                    >
                      {isComplete ? 'Done · ' : ''}
                      {ch.weightPct}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {key: 'contents', label: 'Contents'},
                        {key: 'interactive', label: 'Interactive Q'},
                        {key: 'selfTest', label: 'Self-Test'},
                      ] as const
                    ).map((pt) => {
                      const done = Boolean(cp[pt.key]);
                      return (
                        <button
                          key={pt.key}
                          type="button"
                          onClick={() => onToggleChapterPart(paper.id, ch.no, pt.key, activeRound)}
                          className="h-8 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 transition-all press-scale"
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
                          {done && <Check className="w-3 h-3 shrink-0" />}
                          <span className="truncate">{pt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Past papers checklist (rolling forward!) */}
        {(paper.caseStudyOnly || detailSection === 'pastPapers') && (
          <div className="space-y-3 pb-2">
            <div
              className="rounded-2xl p-3 flex items-center justify-between gap-2"
              style={{backgroundColor: 'var(--m3-surface-container-high)'}}
            >
              <div className="text-[12px]">
                <div className="font-semibold">
                  Rolling target: latest {prep.pastPaperTarget} sessions
                </div>
                <div className="text-[11px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                  Adding a new session pushes out the oldest (max {maxTarget})
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetPastPaperTarget(paper.id, prep.pastPaperTarget - 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-bold tabular-nums-expressive">
                  {prep.pastPaperTarget}
                </span>
                <button
                  type="button"
                  onClick={() => onSetPastPaperTarget(paper.id, prep.pastPaperTarget + 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center"
                  style={{backgroundColor: 'var(--m3-surface-container-lowest)'}}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Add new past session (rolling forward) */}
            <div className="flex gap-2">
              <input
                type="text"
                value={newPastSession}
                onChange={(e) => setNewPastSession(e.target.value)}
                placeholder="Add new session (e.g., May 2027)"
                className="flex-1 h-10 px-3 rounded-2xl text-[12px] border outline-none"
                style={{
                  backgroundColor: 'var(--m3-surface-container-lowest)',
                  borderColor: 'var(--m3-outline-variant)',
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (newPastSession.trim()) {
                    onAddPastPaperSession(newPastSession);
                    setNewPastSession('');
                  }
                }}
                className="h-10 px-4 rounded-full text-[12px] font-semibold press-scale shrink-0"
                style={{backgroundColor: 'var(--m3-primary)', color: 'var(--m3-on-primary)'}}
              >
                Add
              </button>
            </div>

            <div className="space-y-1.5">
              {state.pastPaperSessions.map((sess) => {
                const inWindow = activeWindow.includes(sess);
                const solved = effectivePast.includes(sess);
                return (
                  <div
                    key={sess}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border transition-opacity ${
                      inWindow ? 'opacity-100' : 'opacity-55'
                    }`}
                    style={{
                      backgroundColor: solved
                        ? 'var(--m3-primary-container)'
                        : 'var(--m3-surface-container-lowest)',
                      borderColor: 'var(--m3-outline-variant)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onTogglePastPaper(paper.id, sess, activeRound)}
                      className="flex-1 flex items-center gap-2.5 text-left min-w-0"
                    >
                      <span
                        className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: solved ? 'var(--m3-primary)' : 'var(--m3-surface-container-high)',
                          color: solved ? 'var(--m3-on-primary)' : 'transparent',
                        }}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium truncate">{sess}</div>
                        <div className="text-[10px]" style={{color: 'var(--m3-on-surface-variant)'}}>
                          {inWindow ? 'Active rolling window' : 'Rolled out (older than target)'}
                        </div>
                      </div>
                    </button>
                    {state.pastPaperSessions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemovePastPaperSession(sess)}
                        className="p-1.5 rounded-full opacity-60 hover:opacity-100"
                        aria-label={`Remove ${sess}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </PhoneBottomSheet>
  );
}
