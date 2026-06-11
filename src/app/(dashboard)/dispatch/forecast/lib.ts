// Date helpers for the manpower forecast. All range math is done on UTC day
// indices (whole days since the Unix epoch) so that inclusive from/to ranges
// stored as UTC-midnight DateTimes compare exactly, independent of server TZ.

export const MS_PER_DAY = 86_400_000;

/** UTC calendar day index for a DateTime (time-of-day is dropped). */
export function utcDayIndex(d: Date): number {
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / MS_PER_DAY);
}

/** UTC midnight Date for a day index. */
export function dayToDate(day: number): Date {
  return new Date(day * MS_PER_DAY);
}

/** ISO date string (YYYY-MM-DD) for a day index. */
export function dayToIso(day: number): string {
  return dayToDate(day).toISOString().slice(0, 10);
}

/** Parse a strict YYYY-MM-DD string into a day index, or null if invalid. */
export function parseIsoDay(s: string | undefined): number | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isNaN(ms) ? null : Math.floor(ms / MS_PER_DAY);
}

/** Inclusive day-range overlap test. */
export function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

export const HORIZON_OPTIONS = [30, 60, 90, 120, 180] as const;
export const DEFAULT_HORIZON = 120;
