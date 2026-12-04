/**
 * 7 tägliche und 4 wöchentliche Kopien. Die Woche ist die ISO-Woche in
 * Europe/Berlin. Von jeder Woche bleibt die neueste Datei, zusätzlich
 * die neuesten Tageskopien. Eine Datei kann beides sein.
 */
export interface RetentionOptions {
  retainDaily: number;
  retainWeekly: number;
}

export function berlinIsoWeek(instant: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return isoWeekKey(pick('year'), pick('month'), pick('day'));
}

export function isoWeekKey(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export function selectBackupsToDelete<T extends { name: string; createdAt: Date }>(
  artifacts: T[],
  options: RetentionOptions,
): T[] {
  const sorted = [...artifacts].sort((a, b) => {
    const delta = b.createdAt.getTime() - a.createdAt.getTime();
    if (delta !== 0) return delta;
    return b.name.localeCompare(a.name);
  });
  const keep = new Set<T>();
  for (const item of sorted.slice(0, Math.max(0, options.retainDaily))) keep.add(item);

  const seenWeeks = new Set<string>();
  let weeksKept = 0;
  for (const item of sorted) {
    if (weeksKept >= options.retainWeekly) break;
    const week = berlinIsoWeek(item.createdAt);
    if (seenWeeks.has(week)) continue;
    seenWeeks.add(week);
    weeksKept += 1;
    keep.add(item);
  }
  return sorted.filter((item) => !keep.has(item));
}
