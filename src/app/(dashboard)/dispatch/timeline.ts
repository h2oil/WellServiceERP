// Dispatch timeline — pure scale/window/date math shared by the server pages
// (Prisma query window) and the client Gantt/Resources views. Everything works
// on ISO date strings (yyyy-MM-dd) and integer day numbers so no Date objects
// ever cross the server/client boundary. All end dates are INCLUSIVE last days
// (a 1-day phase has startDate === endDate).

import { format } from "date-fns";

// ---------------------------------------------------------------------------
// Scales & spans (URL contract: ?scale=&from=&span=)
// ---------------------------------------------------------------------------

export const TIMELINE_SCALES = ["day", "week", "month"] as const;
export type TimelineScale = (typeof TIMELINE_SCALES)[number];

export const SCALE_LABELS: Record<TimelineScale, string> = {
  day: "Day",
  week: "Week",
  month: "Month",
};

/** Window span presets per scale. Span unit: days / weeks / months. */
export const SPAN_PRESETS: Record<TimelineScale, { value: number; label: string }[]> = {
  day: [
    { value: 14, label: "2 weeks" },
    { value: 28, label: "4 weeks" },
    { value: 42, label: "6 weeks" },
  ],
  week: [
    { value: 8, label: "8 weeks" },
    { value: 16, label: "16 weeks" },
    { value: 26, label: "26 weeks" },
  ],
  month: [
    { value: 6, label: "6 months" },
    { value: 12, label: "12 months" },
  ],
};

export const DEFAULT_SPAN: Record<TimelineScale, number> = { day: 14, week: 16, month: 6 };

/** localStorage key for per-job show/hide toggles on the Gantt. */
export const HIDDEN_JOBS_STORAGE_KEY = "dispatch-gantt-hidden";

// ---------------------------------------------------------------------------
// ISO date (yyyy-MM-dd) <-> integer day-number helpers (timezone-safe math)
// ---------------------------------------------------------------------------

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isoToDayNum(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, (m ?? 1) - 1, d ?? 1) / MS_PER_DAY);
}

export function dayNumToISO(n: number): string {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Local-midnight Date for date-fns label formatting only (never arithmetic). */
export function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayISO(): string {
  const now = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Serialize a DB DateTime (stored at UTC midnight) to its ISO date part. */
export function dateToISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Inclusive day count of a range (1-day range => 1). */
export function inclusiveDays(startISO: string, endISO: string): number {
  return Math.max(1, isoToDayNum(endISO) - isoToDayNum(startISO) + 1);
}

/** 0 = Sunday … 6 = Saturday (day 0 = 1970-01-01, a Thursday). */
function dayOfWeek(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}

function isWeekendDayNum(n: number): boolean {
  const dow = dayOfWeek(n);
  return dow === 0 || dow === 6;
}

/** Day number of the Monday starting the ISO week containing n. */
function mondayOf(n: number): number {
  return n - ((dayOfWeek(n) + 6) % 7);
}

function monthStartISO(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

export function addMonthsISO(iso: string, k: number): string {
  const [y, m] = iso.split("-").map(Number);
  const t = y * 12 + (m - 1) + k;
  const yy = Math.floor(t / 12);
  const mm = ((t % 12) + 12) % 12;
  return `${String(yy).padStart(4, "0")}-${String(mm + 1).padStart(2, "0")}-01`;
}

function daysInMonthOf(iso: string): number {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// ---------------------------------------------------------------------------
// URL param resolution (shareable/bookmarkable windows)
// ---------------------------------------------------------------------------

export type TimelineParams = { scale: TimelineScale; span: number; fromISO: string };

export function defaultFromISO(scale: TimelineScale, today: string = todayISO()): string {
  if (scale === "day") return today;
  if (scale === "week") return dayNumToISO(mondayOf(isoToDayNum(today)));
  return monthStartISO(today);
}

function alignFromISO(scale: TimelineScale, fromISO: string): string {
  if (scale === "day") return fromISO;
  if (scale === "week") return dayNumToISO(mondayOf(isoToDayNum(fromISO)));
  return monthStartISO(fromISO);
}

/**
 * Resolve `?scale=&from=&span=` into a valid window: unknown scales fall back
 * to "day", spans snap to a preset of the scale, `from` is aligned to the
 * scale's natural boundary (as-is / ISO-week Monday / 1st of month).
 */
export function resolveTimelineParams(
  sp: { scale?: string; from?: string; span?: string },
  today: string = todayISO()
): TimelineParams {
  const scale = (TIMELINE_SCALES as readonly string[]).includes(sp.scale ?? "")
    ? (sp.scale as TimelineScale)
    : "day";
  const spanNum = Number(sp.span);
  const span = SPAN_PRESETS[scale].some((p) => p.value === spanNum)
    ? spanNum
    : DEFAULT_SPAN[scale];
  const rawFrom = ISO_DATE_RE.test(sp.from ?? "") ? sp.from! : defaultFromISO(scale, today);
  return { scale, span, fromISO: alignFromISO(scale, rawFrom) };
}

/** New `from` after one ◀/▶ step (half the window, min one unit). */
export function shiftedFromISO(params: TimelineParams, dir: -1 | 1): string {
  const { scale, span, fromISO } = params;
  const step = Math.max(1, Math.round(span / 2));
  if (scale === "day") return dayNumToISO(isoToDayNum(fromISO) + dir * step);
  if (scale === "week") return dayNumToISO(isoToDayNum(fromISO) + dir * step * 7);
  return addMonthsISO(fromISO, dir * step);
}

// ---------------------------------------------------------------------------
// Window & slots (columns)
// ---------------------------------------------------------------------------

export type TimelineSlot = {
  fromISO: string;
  days: number;
  leftPct: number;
  widthPct: number;
  /** Main column label ("28 Jul" / "w/c 28 Jul" / "Jul 2026"). */
  label: string;
  /** Small upper label (weekday at day scale, ISO week no. at week scale). */
  sublabel?: string;
  isWeekend: boolean;
  isToday: boolean;
};

export type TimelineWindow = TimelineParams & {
  /** First day NOT in the window. */
  toISOExclusive: string;
  /** Last visible day (inclusive). */
  lastDayISO: string;
  startDayNum: number;
  totalDays: number;
  slots: TimelineSlot[];
  todayISO: string;
  /** Center of today as % across the window; null outside / at month scale. */
  todayPct: number | null;
};

export function buildTimelineWindow(
  params: TimelineParams,
  today: string = todayISO()
): TimelineWindow {
  const { scale, span, fromISO } = params;
  const startDayNum = isoToDayNum(fromISO);
  const todayNum = isoToDayNum(today);

  const raw: { fromISO: string; days: number }[] = [];
  if (scale === "day") {
    for (let i = 0; i < span; i++) raw.push({ fromISO: dayNumToISO(startDayNum + i), days: 1 });
  } else if (scale === "week") {
    for (let i = 0; i < span; i++) {
      raw.push({ fromISO: dayNumToISO(startDayNum + i * 7), days: 7 });
    }
  } else {
    let cur = fromISO;
    for (let i = 0; i < span; i++) {
      raw.push({ fromISO: cur, days: daysInMonthOf(cur) });
      cur = addMonthsISO(cur, 1);
    }
  }
  const totalDays = raw.reduce((sum, s) => sum + s.days, 0);

  let offset = 0;
  const slots: TimelineSlot[] = raw.map((s) => {
    const d = isoToLocalDate(s.fromISO);
    const slotStart = isoToDayNum(s.fromISO);
    const slot: TimelineSlot = {
      fromISO: s.fromISO,
      days: s.days,
      leftPct: (offset / totalDays) * 100,
      widthPct: (s.days / totalDays) * 100,
      label:
        scale === "day"
          ? format(d, "d MMM")
          : scale === "week"
            ? `w/c ${format(d, "d MMM")}`
            : format(d, "MMM yyyy"),
      sublabel:
        scale === "day" ? format(d, "EEE") : scale === "week" ? format(d, "'W'II") : undefined,
      isWeekend: scale === "day" && isWeekendDayNum(slotStart),
      isToday: todayNum >= slotStart && todayNum < slotStart + s.days,
    };
    offset += s.days;
    return slot;
  });

  const todayInWindow = todayNum >= startDayNum && todayNum < startDayNum + totalDays;
  return {
    scale,
    span,
    fromISO,
    toISOExclusive: dayNumToISO(startDayNum + totalDays),
    lastDayISO: dayNumToISO(startDayNum + totalDays - 1),
    startDayNum,
    totalDays,
    slots,
    todayISO: today,
    todayPct:
      scale !== "month" && todayInWindow
        ? ((todayNum - startDayNum + 0.5) / totalDays) * 100
        : null,
  };
}

// ---------------------------------------------------------------------------
// Bar positioning (% of window width, with clamp indicators)
// ---------------------------------------------------------------------------

export type BarPosition = {
  leftPct: number;
  widthPct: number;
  /** True when the bar continues beyond the visible window on that side. */
  clipLeft: boolean;
  clipRight: boolean;
};

/** Position of the half-open day range [startNum, endNumExclusive). */
export function rangePosition(
  win: TimelineWindow,
  startNum: number,
  endNumExclusive: number
): BarPosition | null {
  const ws = win.startDayNum;
  const we = ws + win.totalDays;
  if (endNumExclusive <= ws || startNum >= we) return null;
  const s = Math.max(startNum, ws);
  const e = Math.min(endNumExclusive, we);
  return {
    leftPct: ((s - ws) / win.totalDays) * 100,
    widthPct: ((e - s) / win.totalDays) * 100,
    clipLeft: startNum < ws,
    clipRight: endNumExclusive > we,
  };
}

/** Position of an inclusive ISO date range; null when fully outside. */
export function barPosition(
  win: TimelineWindow,
  startISO: string,
  endISO: string
): BarPosition | null {
  const s = isoToDayNum(startISO);
  const e = Math.max(isoToDayNum(endISO) + 1, s + 1);
  return rangePosition(win, s, e);
}

// ---------------------------------------------------------------------------
// Stable per-job colors (resources view)
// ---------------------------------------------------------------------------

export const JOB_COLOR_PALETTE = [
  "#2563eb",
  "#7c3aed",
  "#0d9488",
  "#ea580c",
  "#db2777",
  "#65a30d",
  "#0284c7",
  "#b45309",
  "#9333ea",
  "#0f766e",
  "#e11d48",
  "#4f46e5",
  "#15803d",
  "#c2410c",
  "#1d4ed8",
  "#a21caf",
] as const;

/** Deterministic palette color keyed by job id (stable across windows). */
export function jobColor(jobId: string): string {
  let h = 0;
  for (let i = 0; i < jobId.length; i++) h = (h * 31 + jobId.charCodeAt(i)) | 0;
  return JOB_COLOR_PALETTE[Math.abs(h) % JOB_COLOR_PALETTE.length];
}

// ---------------------------------------------------------------------------
// Serialized (JSON-safe) shapes passed from server components to the client
// ---------------------------------------------------------------------------

export type GanttPhase = {
  id: string;
  name: string;
  startISO: string;
  endISO: string; // inclusive
  crewSize: number;
  notes: string | null;
};

export type GanttJob = {
  id: string;
  number: string;
  title: string;
  status: string;
  priority: string;
  customer: string;
  well: string | null;
  startISO: string;
  endISO: string; // inclusive (falls back to startISO when open-ended)
  crew: { id: string; name: string; roleOnJob: string }[];
  equipmentCount: number;
  phases: GanttPhase[];
};

export type ResourceBar = {
  id: string;
  jobId: string;
  jobNumber: string;
  jobTitle: string;
  startISO: string;
  endISO: string; // inclusive
  detail: string | null; // e.g. role on job
};

export type AvailabilitySpan = {
  id: string;
  startISO: string;
  endISO: string; // inclusive
  note: string | null;
};

export type PersonLane = {
  id: string;
  name: string;
  jobTitle: string | null;
  bars: ResourceBar[];
  avail: AvailabilitySpan[];
};

export type EquipmentLane = {
  id: string;
  assetCode: string;
  name: string;
  certExpired: boolean;
  bars: ResourceBar[];
};
