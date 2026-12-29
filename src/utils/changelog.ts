/**
 * Extracts crisp user-facing changelog highlights from either a structured
 * `changelog` string array (from version.json) or raw GitHub release notes.
 */
export function extractChangelogItems(
  changelog?: unknown,
  releaseNotes?: string,
  maxItems = 8
): string[] {
  const cleanLine = (line: string): string =>
    line
      .replace(/^\s*[-*•+]\s+/, '')
      .replace(/^\s*\d+\.\s+/, '')
      .replace(/\s*\(#\d+\)\s*$/, '')
      .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+$/i, '')
      .replace(/^[a-f0-9]{7,40}\s+/i, '')
      .replace(/^(feat|fix|perf|refactor|ui|style|docs|chore)(\([^)]*\))?:\s*/i, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .trim();

  const isUseful = (text: string): boolean => {
    if (!text || text.length < 4) return false;
    const lower = text.toLowerCase();
    if (lower.startsWith('full changelog:')) return false;
    if (lower.startsWith('what\'s changed')) return false;
    if (lower.startsWith('incremental signed ca tracker release')) return false;
    if (lower.startsWith('new contributors')) return false;
    if (lower.startsWith('merge pull request')) return false;
    if (lower.startsWith('merge branch')) return false;
    return true;
  };

  if (Array.isArray(changelog)) {
    const items = changelog
      .filter((item): item is string => typeof item === 'string')
      .map(cleanLine)
      .filter(isUseful);
    if (items.length > 0) {
      return Array.from(new Set(items)).slice(0, maxItems);
    }
  }

  const raw = (releaseNotes || '').trim();
  if (!raw) return [];

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const bulletLines = lines.filter((l) => /^[-*•+]\s+/.test(l) || /^\d+\.\s+/.test(l));
  const source = bulletLines.length > 0 ? bulletLines : lines;

  const cleaned = source.map(cleanLine).filter(isUseful);
  return Array.from(new Set(cleaned)).slice(0, maxItems);
}
