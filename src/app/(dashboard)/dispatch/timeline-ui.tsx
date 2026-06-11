"use client";

// Shared timeline UI for the Dispatch Gantt (Board) and Resources views:
// scale / span / navigation controls (synced to ?scale=&from=&span=), the
// column header row and the per-lane background grid cells.

import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { fmtDate } from "@/lib/format";
import {
  DEFAULT_SPAN,
  SCALE_LABELS,
  SPAN_PRESETS,
  TIMELINE_SCALES,
  shiftedFromISO,
  type TimelineParams,
  type TimelineWindow,
} from "./timeline";

/** Fixed left label column shared by every timeline row. */
export const LABEL_COL_CLASS = "w-60 shrink-0 border-r border-ink-100";
const LABEL_COL_PX = 240;

const MIN_SLOT_PX: Record<string, number> = { day: 56, week: 92, month: 110 };

/** Minimum chart width so columns stay readable (horizontal scroll beyond). */
export function timelineMinWidth(win: TimelineWindow): number {
  return LABEL_COL_PX + win.slots.length * (MIN_SLOT_PX[win.scale] ?? 56);
}

/**
 * Day / Week / Month zoom, span presets per scale, ◀ Today ▶ navigation.
 * All state lives in the URL (?scale=&from=&span=) so views are shareable;
 * other params (view, group, status …) are preserved.
 */
export function TimelineControls({ timeline }: { timeline: TimelineParams }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function apply(updates: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-md border border-ink-300 bg-white p-0.5 shadow-sm">
        {TIMELINE_SCALES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => apply({ scale: s, span: String(DEFAULT_SPAN[s]) })}
            className={clsx(
              "rounded px-3 py-1.5 text-sm font-medium transition-colors",
              timeline.scale === s
                ? "bg-ink-900 text-white"
                : "text-ink-600 hover:bg-ink-50"
            )}
            aria-pressed={timeline.scale === s}
          >
            {SCALE_LABELS[s]}
          </button>
        ))}
      </div>

      <select
        aria-label="Window span"
        className="input w-auto"
        value={String(timeline.span)}
        onChange={(e) => apply({ span: e.target.value })}
      >
        {SPAN_PRESETS[timeline.scale].map((p) => (
          <option key={p.value} value={String(p.value)}>
            {p.label}
          </option>
        ))}
      </select>

      <div className="inline-flex items-center rounded-md border border-ink-300 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => apply({ from: shiftedFromISO(timeline, -1) })}
          className="px-2 py-2 text-ink-600 hover:bg-ink-50"
          title="Earlier"
          aria-label="Earlier"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => apply({ from: null })}
          className="border-x border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 hover:bg-ink-50"
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => apply({ from: shiftedFromISO(timeline, 1) })}
          className="px-2 py-2 text-ink-600 hover:bg-ink-50"
          title="Later"
          aria-label="Later"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Window range label, e.g. "28 Jul 2026 → 23 Aug 2026". */
export function windowRangeLabel(win: TimelineWindow): string {
  return `${fmtDate(win.fromISO)} → ${fmtDate(win.lastDayISO)}`;
}

/** Column header row: label cell + one cell per slot + today marker. */
export function TimelineHeader({
  win,
  label,
}: {
  win: TimelineWindow;
  label?: React.ReactNode;
}) {
  return (
    <div className="flex border-b border-ink-200 bg-ink-50/60">
      <div className={clsx(LABEL_COL_CLASS, "px-3 py-2")}>{label}</div>
      <div className="relative flex-1">
        <div className="flex h-full">
          {win.slots.map((s) => (
            <div
              key={s.fromISO}
              className={clsx(
                "border-l border-ink-100 px-1 py-1.5 text-center first:border-l-0",
                s.isWeekend && "bg-ink-100/70"
              )}
              style={{ width: `${s.widthPct}%` }}
            >
              {s.sublabel && (
                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-400">
                  {s.sublabel}
                </p>
              )}
              <p
                className={clsx(
                  "truncate text-xs font-semibold",
                  s.isToday ? "text-brand-600" : "text-ink-700"
                )}
                title={s.label}
              >
                {s.label}
              </p>
            </div>
          ))}
        </div>
        {win.todayPct != null && (
          <div
            className="pointer-events-none absolute inset-y-0 z-10 w-px bg-brand-500"
            style={{ left: `${win.todayPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Background for one lane: slot dividers, weekend shading and the today line
 * (per-row segments join into one continuous marker across the chart).
 */
export function TimelineGridCells({ win }: { win: TimelineWindow }) {
  return (
    <>
      {win.slots.map((s) => (
        <div
          key={s.fromISO}
          className={clsx(
            "absolute inset-y-0 border-l border-ink-100 first:border-l-0",
            s.isWeekend && "bg-ink-50/70"
          )}
          style={{ left: `${s.leftPct}%`, width: `${s.widthPct}%` }}
        />
      ))}
      {win.todayPct != null && (
        <div
          className="pointer-events-none absolute inset-y-0 z-10 w-px bg-brand-500/70"
          style={{ left: `${win.todayPct}%` }}
        />
      )}
    </>
  );
}
