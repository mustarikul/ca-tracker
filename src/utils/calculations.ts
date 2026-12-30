import {CERT_PAPER_IDS, GRADE_DEFS, ICAB_PAPERS, PAPER_BY_ID, PREREQUISITES, resolvePaperByName} from '../data/icabCurriculum';
import {
  ArticleshipState,
  ChapterPart,
  ChapterProgress,
  ExamSessionRecord,
  ICABGrade,
  PaperDef,
  PaperPrepState,
  PaperProgressBreakdown,
  PastPaperArchiveItem,
  SessionPaperEntry,
  SessionReferenceCounts,
  StudyLogEntry,
  TrackerState,
} from '../types/icab';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return 'Not set';
  const d = parseLocalDate(iso);
  return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}

export function formatShortDate(iso: string): string {
  if (!iso) return 'Not set';
  const d = parseLocalDate(iso);
  return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
}

export interface ArticleshipSummary {
  status: 'unset' | 'upcoming' | 'active' | 'endedPending' | 'completed';
  daysLeft: number; // NEVER negative
  daysUntilStart: number; // NEVER negative
  elapsedDays: number;
  totalDays: number;
  progressPct: number;
}

const LEVEL_SORT_ORDER: Record<string, number> = {
  Certificate: 0,
  Professional: 1,
  Advanced: 2,
};

const PAPER_INDEX_MAP: Record<string, number> = Object.fromEntries(
  ICAB_PAPERS.map((p, idx) => [p.id, idx])
);

/**
 * Canonical sort: Level (Certificate -> Professional -> Advanced) then ICAB paper hierarchy order.
 */
export function comparePapersByLevelAndOrder(paperIdA: string, paperIdB: string): number {
  const pa = PAPER_BY_ID[paperIdA];
  const pb = PAPER_BY_ID[paperIdB];
  const la = pa ? LEVEL_SORT_ORDER[pa.level] ?? 99 : 99;
  const lb = pb ? LEVEL_SORT_ORDER[pb.level] ?? 99 : 99;
  if (la !== lb) return la - lb;
  const ia = PAPER_INDEX_MAP[paperIdA] ?? 999;
  const ib = PAPER_INDEX_MAP[paperIdB] ?? 999;
  return ia - ib;
}

/**
 * Computes articleship days & progress — strictly guarantees zero negative days
 * before start or after end, handles empty/unset dates safely, and marks complete ONLY when user confirms.
 */
export function computeArticleshipSummary(state: ArticleshipState, now = new Date()): ArticleshipSummary {
  if (!state.startDate || !state.endDate) {
    return {
      status: 'unset',
      daysLeft: 0,
      daysUntilStart: 0,
      elapsedDays: 0,
      totalDays: 0,
      progressPct: 0,
    };
  }
  const start = parseLocalDate(state.startDate);
  const end = parseLocalDate(state.endDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / MS_PER_DAY));

  if (state.confirmedComplete) {
    return {
      status: 'completed',
      daysLeft: 0,
      daysUntilStart: 0,
      elapsedDays: totalDays,
      totalDays,
      progressPct: 100,
    };
  }

  if (today.getTime() < start.getTime()) {
    const daysUntilStart = Math.max(0, Math.round((start.getTime() - today.getTime()) / MS_PER_DAY));
    return {
      status: 'upcoming',
      daysLeft: totalDays,
      daysUntilStart,
      elapsedDays: 0,
      totalDays,
      progressPct: 0,
    };
  }

  if (today.getTime() > end.getTime()) {
    return {
      status: 'endedPending',
      daysLeft: 0,
      daysUntilStart: 0,
      elapsedDays: totalDays,
      totalDays,
      progressPct: 100,
    };
  }

  const elapsedDays = Math.max(0, Math.round((today.getTime() - start.getTime()) / MS_PER_DAY));
  const daysLeft = Math.max(0, Math.round((end.getTime() - today.getTime()) / MS_PER_DAY));
  const progressPct = Math.min(100, Math.max(0, (elapsedDays / totalDays) * 100));

  return {
    status: 'active',
    daysLeft,
    daysUntilStart: 0,
    elapsedDays,
    totalDays,
    progressPct,
  };
}

export interface PaperStatusInfo {
  paperId: string;
  isPassed: boolean;
  passedByGrade?: ICABGrade;
  passedSessionName?: string;
  attempts: number;
  hasPendingResult: boolean;
  hasFailedAttempt: boolean;
  hasConversionPending: boolean;
  latestEntry?: SessionPaperEntry;
  latestSessionName?: string;
}

/**
 * Derive immutable pass state and attempt count across all sessions for each paper.
 * - Passed grades: A, B, ex, ep (or cn when conversionCompleted === true)
 * - Once passed, later entries NEVER revert isPassed.
 * - 'ep' counts as passed ONCE, 0 attempts.
 * - 'F' counts as 0 attempts and NEVER enters Hall of Shame.
 */
export function computePaperStatuses(sessions: ExamSessionRecord[]): Record<string, PaperStatusInfo> {
  const result: Record<string, PaperStatusInfo> = {};

  for (const paper of ICAB_PAPERS) {
    result[paper.id] = {
      paperId: paper.id,
      isPassed: false,
      attempts: 0,
      hasPendingResult: false,
      hasFailedAttempt: false,
      hasConversionPending: false,
    };
  }

  // Chronological oldest -> newest (Unknown Session always strictly first)
  const ordered = [...sessions].sort(compareSessionsChronologically);

  for (const session of ordered) {
    for (const entry of session.entries) {
      const info = result[entry.paperId];
      if (!info) continue;

      info.latestEntry = entry;
      info.latestSessionName = session.name;

      if (entry.status === 'pending') {
        info.hasPendingResult = true;
      }

      if (entry.status === 'graded' && entry.grade) {
        const meta = GRADE_DEFS[entry.grade];
        if (meta.countsAsAttempt) {
          info.attempts += 1;
        }
        if (meta.goesToHallOfShame) {
          info.hasFailedAttempt = true;
        }
        if (entry.grade === 'cn' && !entry.conversionCompleted) {
          info.hasConversionPending = true;
        }

        const countsPassed =
          meta.countsAsPassed || (entry.grade === 'cn' && Boolean(entry.conversionCompleted));
        if (countsPassed && !info.isPassed) {
          info.isPassed = true;
          info.passedByGrade = entry.grade;
          info.passedSessionName = session.name;
        }
      }
    }
  }

  return result;
}

export function checkEligibility(
  paperId: string,
  statuses: Record<string, PaperStatusInfo>,
  selectedInCurrentSessionIds: string[] = []
): {eligible: boolean; missingReasons: string[]} {
  const prereqs = PREREQUISITES[paperId] || [];
  const missingReasons: string[] = [];

  const missingCerts = prereqs.filter((id) => CERT_PAPER_IDS.includes(id) && !statuses[id]?.isPassed);
  const missingOther = prereqs.filter((id) => !CERT_PAPER_IDS.includes(id) && !statuses[id]?.isPassed);

  if (missingCerts.length === CERT_PAPER_IDS.length) {
    missingReasons.push('All 7 Certificate Level papers are required first');
  } else if (missingCerts.length > 0) {
    const names = missingCerts.map((id) => PAPER_BY_ID[id]?.shortName || id).join(', ');
    missingReasons.push(`Missing Certificate paper${missingCerts.length > 1 ? 's' : ''}: ${names}`);
  }

  for (const id of missingOther) {
    missingReasons.push(`Requires ${PAPER_BY_ID[id]?.name || id} (passed or exempted)`);
  }

  if (paperId === 'adv-cs') {
    const otherAdvanced = ['adv-cr', 'adv-sbml'];
    const unattemptedAdvanced = otherAdvanced.filter((id) => {
      const st = statuses[id];
      const alreadyAttemptedOrPassed = (st?.attempts ?? 0) > 0 || st?.isPassed || st?.hasPendingResult;
      const targetedTogether = selectedInCurrentSessionIds.includes(id);
      return !alreadyAttemptedOrPassed && !targetedTogether;
    });

    if (unattemptedAdvanced.length > 0) {
      const names = unattemptedAdvanced.map((id) => PAPER_BY_ID[id]?.name || id).join(' and ');
      missingReasons.push(`${names} must be attempted previously or sat together with Case Study`);
    }
  }

  return {
    eligible: missingReasons.length === 0,
    missingReasons,
  };
}

/**
 * Computes weighted progress for a paper using:
 * - Past papers: 30% (rolling latest N sessions only!)
 * - Chapter Contents: 20%
 * - Interactive Questions: 20%
 * - Self-Test Questions: 30%
 * Automatically rescales chapter weights proportionally if total != 100%,
 * and scales up other shares if a chapter lacks one of the 3 parts.
 * Case Study is tracked by past cases and study hours only.
 */
export function computePaperProgress(
  paper: PaperDef,
  prep: PaperPrepState,
  allSessionsNewestFirst: string[],
  studyLogs: StudyLogEntry[],
  useRevisionRoundNo = 0
): PaperProgressBreakdown {
  const effectiveChapters: Record<number, ChapterProgress> =
    useRevisionRoundNo > 0 && prep.revisionRounds[useRevisionRoundNo - 1]
      ? prep.revisionRounds[useRevisionRoundNo - 1].chapters
      : prep.chapters;

  const effectivePastPapers: string[] =
    useRevisionRoundNo > 0 && prep.revisionRounds[useRevisionRoundNo - 1]
      ? prep.revisionRounds[useRevisionRoundNo - 1].pastPapers
      : prep.pastPapers;

  const maxTarget = Math.max(1, allSessionsNewestFirst.length);
  const target = Math.min(Math.max(1, prep.pastPaperTarget || 10), maxTarget);
  const activeWindow = allSessionsNewestFirst.slice(0, target);
  const solvedInWindow = activeWindow.filter((s) => effectivePastPapers.includes(s)).length;
  const pastPaperRatio = target > 0 ? solvedInWindow / target : 0;

  if (paper.caseStudyOnly) {
    const loggedMinutes = studyLogs
      .filter((l) => l.paperId === paper.id && l.kind !== 'additional')
      .reduce((acc, l) => acc + l.durationMinutes, 0);
    const hours = loggedMinutes / 60;
    const targetHours = Math.max(0, prep.targetHours || 0);
    const hasHourGoal = targetHours > 0;
    const hoursRatio = hasHourGoal ? Math.min(1, hours / targetHours) : 0;
    const totalPct = hasHourGoal
      ? (pastPaperRatio * 0.5 + hoursRatio * 0.5) * 100
      : pastPaperRatio * 100;

    return {
      totalPct,
      pastPaperPct: pastPaperRatio * 100,
      pastPapersSolvedInWindow: solvedInWindow,
      pastPaperTarget: target,
      contentsPct: 0,
      interactivePct: 0,
      selfTestPct: 0,
      completedChapters: 0,
      totalChapters: 0,
      weightSumOriginal: 100,
      wasRescaled: false,
      caseStudyHours: hours,
      caseStudyTargetHours: targetHours,
    };
  }

  if (paper.chapters.length === 0) {
    return {
      totalPct: 0,
      pastPaperPct: 0,
      pastPapersSolvedInWindow: 0,
      pastPaperTarget: target,
      contentsPct: 0,
      interactivePct: 0,
      selfTestPct: 0,
      completedChapters: 0,
      totalChapters: 0,
      weightSumOriginal: 0,
      wasRescaled: false,
    };
  }

  const baseShares: Record<ChapterPart, number> = {
    contents: 0.2,
    interactive: 0.2,
    selfTest: 0.3,
  };

  const weightSumOriginal = paper.chapters.reduce((sum, ch) => sum + Math.max(0, ch.weightPct), 0);
  const wasRescaled = Math.abs(weightSumOriginal - 100) > 0.01 && weightSumOriginal > 0;
  const effectiveWeightSum = weightSumOriginal > 0 ? weightSumOriginal : paper.chapters.length;

  let contentsDoneWeight = 0;
  let contentsAvailWeight = 0;
  let iqDoneWeight = 0;
  let iqAvailWeight = 0;
  let stDoneWeight = 0;
  let stAvailWeight = 0;
  let chapterWeightedContribution = 0;
  let completedChapters = 0;

  for (const ch of paper.chapters) {
    const rawW = weightSumOriginal > 0 ? Math.max(0, ch.weightPct) : 1;
    const normW = rawW / effectiveWeightSum; // sums to 1 across paper
    const parts: ChapterPart[] = ch.availableParts?.length
      ? ch.availableParts
      : ['contents', 'interactive', 'selfTest'];

    const progress = effectiveChapters[ch.no] || {contents: false, interactive: false, selfTest: false};
    const isChapterDone = parts.every((p) => Boolean(progress[p]));
    if (isChapterDone) completedChapters += 1;

    // Rescale part shares inside chapter if a part is missing
    const partShareSum = parts.reduce((acc, p) => acc + baseShares[p], 0) || 1;
    let chContribution = 0;

    for (const p of parts) {
      const scaledPartShare = (baseShares[p] / partShareSum) * 0.7; // total chapter portion = 70%
      const done = Boolean(progress[p]);
      if (done) {
        chContribution += scaledPartShare;
      }
      if (p === 'contents') {
        contentsAvailWeight += normW;
        if (done) contentsDoneWeight += normW;
      } else if (p === 'interactive') {
        iqAvailWeight += normW;
        if (done) iqDoneWeight += normW;
      } else if (p === 'selfTest') {
        stAvailWeight += normW;
        if (done) stDoneWeight += normW;
      }
    }

    chapterWeightedContribution += normW * chContribution;
  }

  const totalPct = Math.min(100, (pastPaperRatio * 0.3 + chapterWeightedContribution) * 100);

  return {
    totalPct,
    pastPaperPct: pastPaperRatio * 100,
    pastPapersSolvedInWindow: solvedInWindow,
    pastPaperTarget: target,
    contentsPct: contentsAvailWeight > 0 ? (contentsDoneWeight / contentsAvailWeight) * 100 : 0,
    interactivePct: iqAvailWeight > 0 ? (iqDoneWeight / iqAvailWeight) * 100 : 0,
    selfTestPct: stAvailWeight > 0 ? (stDoneWeight / stAvailWeight) * 100 : 0,
    completedChapters,
    totalChapters: paper.chapters.length,
    weightSumOriginal,
    wasRescaled,
  };
}

export function formatDurationCompact(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ParsedLegacyResult {
  rawLine: string;
  paper?: PaperDef;
  grade?: ICABGrade;
  wasAlias: boolean;
}

/**
 * Parses lines like "Business Strategy: B" or "Tax Planning & Compliance - ex"
 */
export function parseLegacyResultSheet(text: string): ParsedLegacyResult[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return lines.map((line) => {
    const match = line.match(/^(.+?)[:\-–,=]\s*([A-Fa-f]|ex|ep|cn)$/i);
    if (!match) {
      return {rawLine: line, wasAlias: false};
    }
    const rawName = match[1].trim();
    const rawGrade = match[2].trim();
    const normalizedGrade: ICABGrade | undefined =
      rawGrade.toLowerCase() === 'ex'
        ? 'ex'
        : rawGrade.toLowerCase() === 'ep'
        ? 'ep'
        : rawGrade.toLowerCase() === 'cn'
        ? 'cn'
        : (rawGrade.toUpperCase() as ICABGrade);

    const paper = resolvePaperByName(rawName);
    const wasAlias = Boolean(paper && paper.name.toLowerCase() !== rawName.toLowerCase());

    return {rawLine: line, paper, grade: normalizedGrade, wasAlias};
  });
}

export function getUpcomingSessionCountdown(targetIsoDate: string, now = new Date()) {
  if (!targetIsoDate) {
    return {days: 0, hours: 0, minutes: 0, isPast: false, isToday: false};
  }
  const target = parseLocalDate(targetIsoDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const diff = Math.max(0, target.getTime() - now.getTime());
  const days = Math.floor(diff / MS_PER_DAY);
  const hours = Math.floor((diff % MS_PER_DAY) / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  return {
    days,
    hours,
    minutes,
    isToday: today.getTime() === target.getTime(),
    isPast: today.getTime() > target.getTime(),
  };
}

/**
 * Returns true only once the session has actually ended:
 * - If endDate is set: today > endDate
 * - Otherwise: today > startDate (exam start day has already passed)
 */
export function hasSessionEnded(
  session: {startDate: string; endDate?: string},
  now = new Date()
): boolean {
  const anchorIso = session.endDate || session.startDate;
  if (!anchorIso) return false;
  const anchor = parseLocalDate(anchorIso);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return today.getTime() > anchor.getTime();
}

export type SessionLifecycle = 'upcoming' | 'today' | 'past';

/**
 * Single source of truth for where a sitting sits relative to today (local midnight).
 */
export function getSessionLifecycle(
  session: {startDate: string; endDate?: string},
  now = new Date()
): SessionLifecycle {
  if (!session.startDate) return 'past';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const start = parseLocalDate(session.startDate);
  const end = parseLocalDate(session.endDate || session.startDate);
  if (today.getTime() > end.getTime()) return 'past';
  if (today.getTime() >= start.getTime() && today.getTime() <= end.getTime()) return 'today';
  return 'upcoming';
}

export function isUnknownSessionLabel(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return (
    !lower ||
    lower.includes('unknown') ||
    lower.includes('cannot recall') ||
    lower.includes('earlier')
  );
}

/**
 * Failsafe guard: a past session or unknown/dateless placeholder can NEVER be set active upcoming.
 */
export function canBeActiveUpcomingSession(
  session: {name?: string; startDate: string; endDate?: string},
  now = new Date()
): boolean {
  if (!session.startDate) return false;
  if (session.name && isUnknownSessionLabel(session.name)) return false;
  return !hasSessionEnded(session, now);
}

/**
 * Returns the single valid active upcoming session shared by Journey, Sessions, and Android Widgets.
 * Never falls back to an expired/past sitting.
 */
export function getActiveUpcomingSession(
  sessions: ExamSessionRecord[],
  now = new Date()
): ExamSessionRecord | undefined {
  return sessions.find((s) => s.isUpcoming && canBeActiveUpcomingSession(s, now));
}

export function compareSessionsChronologically(
  a: {name: string; startDate: string},
  b: {name: string; startDate: string}
): number {
  const aUnknown = isUnknownSessionLabel(a.name);
  const bUnknown = isUnknownSessionLabel(b.name);
  if (aUnknown !== bUnknown) return aUnknown ? -1 : 1;
  return (a.startDate || '').localeCompare(b.startDate || '');
}

/**
 * Shared month/year parser for converting labels like "May 2027" into ISO start dates.
 */
export function inferSessionStartDateFromName(name: string, fallbackYear?: number): string {
  const lower = name.toLowerCase();
  if (isUnknownSessionLabel(name)) return '1970-01-01';
  const yMatch = name.match(/(20\d{2})/);
  const year = yMatch ? yMatch[1] : String(fallbackYear ?? new Date().getFullYear());
  const monthMap: [string, string][] = [
    ['jan', '01'], ['feb', '02'], ['mar', '03'], ['apr', '04'],
    ['may', '05'], ['jun', '06'], ['jul', '07'], ['aug', '08'],
    ['sep', '09'], ['oct', '10'], ['nov', '11'], ['dec', '12'],
  ];
  const found = monthMap.find(([m]) => lower.includes(m));
  return `${year}-${found ? found[1] : '06'}-01`;
}

/**
 * Case-insensitive deduplication preserving universal session list ordering.
 */
export function dedupeSessionLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export interface SuggestedUpcomingSession {
  name: string;
  startDate: string;
  policyNote?: string;
}

/**
 * Future-proof ICAB half-yearly exam sitting presets (May & November).
 * Explicitly surfaces May 2027 & November 2027 while still rolling forward automatically
 * into 2028, 2029, ... so users never hit a dead end when circulars change.
 */
export function getSuggestedUpcomingSessions(
  now = new Date(),
  existingNames: string[] = [],
  count = 4
): SuggestedUpcomingSession[] {
  const existingLower = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const startYear = Math.max(now.getFullYear(), 2027);
  const candidates: SuggestedUpcomingSession[] = [];

  for (let year = now.getFullYear(); year <= startYear + 3; year++) {
    for (const slot of [
      {monthName: 'May', iso: `${year}-05-01`},
      {monthName: 'November', iso: `${year}-11-01`},
    ]) {
      const name = `${slot.monthName} ${year}`;
      if (hasSessionEnded({startDate: slot.iso}, now)) continue;
      if (existingLower.has(name.toLowerCase())) continue;
      candidates.push({
        name,
        startDate: slot.iso,
        policyNote: year === 2027 ? 'Current policy' : undefined,
      });
      if (candidates.length >= count) return candidates;
    }
  }
  return candidates;
}

/**
 * Returns past-paper eligible session labels (excludes future upcoming sittings that haven't
 * started yet so adding May 2027 / November 2027 never skews the rolling 10-paper denominator).
 */
export function getPastPaperEligibleSessions(
  pastPaperSessions: string[],
  sessions: ExamSessionRecord[],
  now = new Date(),
  includeSolvedLabels: string[] = []
): string[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const solvedLower = new Set(includeSolvedLabels.map((s) => s.trim().toLowerCase()));
  const futureSessionNames = new Set(
    sessions
      .filter((s) => s.startDate && parseLocalDate(s.startDate).getTime() > today.getTime())
      .map((s) => s.name.trim().toLowerCase())
  );

  return dedupeSessionLabels(pastPaperSessions).filter((label) => {
    const key = label.trim().toLowerCase();
    if (solvedLower.has(key)) return true;
    if (futureSessionNames.has(key)) return false;
    return true;
  });
}

/**
 * Derives the unified Past Paper Archive from:
 * 1. Past/today ExamSessionRecord sittings (auto-included once startDate <= today)
 * 2. User-added custom archive/mock labels (customPastPaperLabels)
 * 3. Built-in historical ICAB archive (builtInLabels)
 *
 * Future sittings are excluded automatically until exam day arrives.
 */
export function buildPastPaperArchive(
  sessions: ExamSessionRecord[],
  customPastPaperLabels: string[],
  builtInLabels: string[],
  archiveOrder?: string[],
  now = new Date()
): PastPaperArchiveItem[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const byKey = new Map<string, PastPaperArchiveItem>();
  const builtInLower = new Set(builtInLabels.map((l) => l.trim().toLowerCase()));

  // 1. Non-future real exam sittings (newest first)
  const pastSittings = sessions
    .filter((s) => {
      if (!s.name.trim() || isUnknownSessionLabel(s.name)) return false;
      if (!s.startDate) return true;
      return parseLocalDate(s.startDate).getTime() <= today.getTime();
    })
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  for (const s of pastSittings) {
    const trimmed = s.name.trim();
    const key = trimmed.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {
        label: trimmed,
        source: builtInLower.has(key) ? 'builtin' : 'sitting',
        sessionId: s.id,
      });
    }
  }

  // 2. Custom archive/mock labels
  for (const raw of customPastPaperLabels) {
    const trimmed = raw.trim();
    if (!trimmed || isUnknownSessionLabel(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {
        label: trimmed,
        source: builtInLower.has(key) ? 'builtin' : 'custom',
      });
    }
  }

  // 3. Built-in historical archive baseline
  for (const raw of builtInLabels) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, {label: trimmed, source: 'builtin'});
    }
  }

  const ordered: PastPaperArchiveItem[] = [];
  const used = new Set<string>();

  if (Array.isArray(archiveOrder) && archiveOrder.length > 0) {
    for (const raw of archiveOrder) {
      const key = raw.trim().toLowerCase();
      const item = byKey.get(key);
      if (item && !used.has(key)) {
        ordered.push(item);
        used.add(key);
      }
    }
  }

  // Append any newly arrived sittings, custom labels, or built-ins not yet in archiveOrder
  // Put newly arrived sittings & custom labels before older built-ins for relevance
  const remaining = Array.from(byKey.entries()).filter(([k]) => !used.has(k));
  const sittingRest = remaining.filter(([, v]) => v.source === 'sitting').map(([, v]) => v);
  const customRest = remaining.filter(([, v]) => v.source === 'custom').map(([, v]) => v);
  const builtinRest = remaining.filter(([, v]) => v.source === 'builtin').map(([, v]) => v);

  return [...ordered, ...sittingRest, ...customRest, ...builtinRest];
}

/**
 * Counts all references to a session/archive label so delete confirmations can warn accurately.
 */
export function getSessionReferenceCounts(
  state: Pick<TrackerState, 'paperPrep' | 'studyLogs' | 'sessions'>,
  label: string,
  sessionId?: string
): SessionReferenceCounts {
  const key = label.trim().toLowerCase();
  let solvedPastPapers = 0;

  for (const prep of Object.values(state.paperPrep)) {
    solvedPastPapers += prep.pastPapers.filter((s) => s.trim().toLowerCase() === key).length;
    for (const round of prep.revisionRounds) {
      solvedPastPapers += round.pastPapers.filter((s) => s.trim().toLowerCase() === key).length;
    }
  }

  const studyLogs = state.studyLogs.filter(
    (l) => (l.pastPaperSession || '').trim().toLowerCase() === key
  ).length;

  const matchedSession = sessionId
    ? state.sessions.find((s) => s.id === sessionId)
    : state.sessions.find((s) => s.name.trim().toLowerCase() === key);
  const examEntries = matchedSession ? matchedSession.entries.length : 0;

  return {
    solvedPastPapers,
    studyLogs,
    examEntries,
    total: solvedPastPapers + studyLogs + examEntries,
  };
}
