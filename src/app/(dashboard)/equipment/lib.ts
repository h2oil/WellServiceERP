// Pure helpers shared by the Equipment Services pages and client components.
// (No "use client"/"use server" — safe to import from both.)

import { differenceInCalendarDays } from "date-fns";

/** Return shape for form-state server actions (create/update/work orders). */
export type EquipmentFormState = { error?: string; ok?: boolean };

export type DateUrgency = "expired" | "soon" | "ok" | "none";

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Classify a compliance date: already passed → "expired", within `soonDays`
 * → "soon", further out → "ok", missing → "none".
 */
export function dateUrgency(
  date: Date | string | null | undefined,
  soonDays = 30,
  now = new Date()
): DateUrgency {
  if (!date) return "none";
  const t = new Date(date).getTime();
  if (t < now.getTime()) return "expired";
  if (t <= now.getTime() + soonDays * DAY_MS) return "soon";
  return "ok";
}

/** Text classes for color-coding compliance dates (red expired / amber soon). */
export const URGENCY_CLASSES: Record<DateUrgency, string> = {
  expired: "font-semibold text-red-600",
  soon: "font-medium text-amber-600",
  ok: "",
  none: "text-ink-400",
};

/** Calendar days from today until `date` (negative if in the past). */
export function daysUntil(date: Date | string): number {
  return differenceInCalendarDays(new Date(date), new Date());
}

/** Inclusive days covered by an assignment; open-ended ranges run to `now`. */
export function spanDays(
  from: Date | null | undefined,
  to: Date | null | undefined,
  now = new Date()
): number {
  if (!from) return 0;
  const end = to ?? now;
  if (end.getTime() < from.getTime()) return 0;
  return differenceInCalendarDays(end, from) + 1;
}

/** Inclusive days of [from, to ?? windowEnd] overlapping [windowStart, windowEnd]. */
export function overlapDays(
  from: Date | null | undefined,
  to: Date | null | undefined,
  windowStart: Date,
  windowEnd: Date
): number {
  if (!from) return 0;
  const start = Math.max(from.getTime(), windowStart.getTime());
  const end = Math.min((to ?? windowEnd).getTime(), windowEnd.getTime());
  if (end < start) return 0;
  return differenceInCalendarDays(new Date(end), new Date(start)) + 1;
}
