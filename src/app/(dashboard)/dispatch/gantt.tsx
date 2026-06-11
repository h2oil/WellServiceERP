"use client";

// Interactive schedule Gantt (Board view). Receives serialized jobs for the
// visible window from the server component in board.tsx and renders
// phase-segmented bars with grouping, collapse, per-job show/hide and the
// shared timeline controls. Group-by lives in ?group=; hidden job ids persist
// in localStorage ("dispatch-gantt-hidden").

import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal, Users, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { EmptyState } from "@/components/empty-state";
import {
  JOB_STATUSES,
  PHASE_COLORS,
  PHASE_FALLBACK_COLOR,
  PHASE_TYPES,
} from "@/lib/constants";
import { fmtDate, fmtStatus } from "@/lib/format";

import {
  HIDDEN_JOBS_STORAGE_KEY,
  barPosition,
  buildTimelineWindow,
  inclusiveDays,
  type BarPosition,
  type GanttJob,
  type GanttPhase,
  type TimelineParams,
  type TimelineWindow,
} from "./timeline";
import {
  LABEL_COL_CLASS,
  TimelineControls,
  TimelineGridCells,
  TimelineHeader,
  timelineMinWidth,
  windowRangeLabel,
} from "./timeline-ui";
import { JOB_STATUS, type JobStatus } from "./workflow";

// Bar colors for jobs without phases — keyed by canonical status constants.
const STATUS_BAR_COLORS: Record<JobStatus, string> = {
  [JOB_STATUS.PLANNED]: "#3b82f6",
  [JOB_STATUS.DISPATCHED]: "#8b5cf6",
  [JOB_STATUS.IN_PROGRESS]: "#f59e0b",
  [JOB_STATUS.COMPLETED]: "#10b981",
  [JOB_STATUS.INVOICED]: "#a855f7",
  [JOB_STATUS.CLOSED]: "#94a3b8",
  [JOB_STATUS.CANCELLED]: "#ef4444",
};

const GROUP_OPTIONS = [
  { value: "customer", label: "Customer" },
  { value: "status", label: "Status" },
  { value: "none", label: "None" },
] as const;
type GroupBy = (typeof GROUP_OPTIONS)[number]["value"];

function phaseColor(name: string): string {
  return PHASE_COLORS[name] ?? PHASE_FALLBACK_COLOR;
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function GanttBoard({
  jobs,
  timeline,
}: {
  jobs: GanttJob[];
  timeline: TimelineParams;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const win = useMemo(
    () => buildTimelineWindow(timeline),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timeline.scale, timeline.span, timeline.fromISO]
  );

  const groupParam = searchParams.get("group") ?? "";
  const group: GroupBy = GROUP_OPTIONS.some((o) => o.value === groupParam)
    ? (groupParam as GroupBy)
    : "customer";

  function setGroup(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "customer") params.delete("group");
    else params.set("group", next);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // --- per-job show/hide (persisted in localStorage) -----------------------
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [filterOpen, setFilterOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HIDDEN_JOBS_STORAGE_KEY);
      if (raw) {
        const ids = JSON.parse(raw) as unknown;
        if (Array.isArray(ids)) {
          setHidden(new Set(ids.filter((x): x is string => typeof x === "string")));
        }
      }
    } catch {
      // Corrupt storage — start clean.
    }
  }, []);

  function persistHidden(next: Set<string>) {
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_JOBS_STORAGE_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // Storage unavailable — keep in-memory state only.
    }
  }

  function toggleJob(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persistHidden(next);
  }

  const visibleJobs = useMemo(
    () => jobs.filter((j) => !hidden.has(j.id)),
    [jobs, hidden]
  );
  const hiddenCount = jobs.length - visibleJobs.length;

  // --- grouping & collapse --------------------------------------------------
  type Group = { key: string; name: string; jobs: GanttJob[] };
  const groups = useMemo<Group[]>(() => {
    const sorted = [...visibleJobs].sort(
      (a, b) => a.startISO.localeCompare(b.startISO) || a.number.localeCompare(b.number)
    );
    if (group === "none") {
      return sorted.length > 0 ? [{ key: "__all", name: "All jobs", jobs: sorted }] : [];
    }
    const map = new Map<string, GanttJob[]>();
    for (const j of sorted) {
      const key = group === "customer" ? j.customer : j.status;
      const arr = map.get(key);
      if (arr) arr.push(j);
      else map.set(key, [j]);
    }
    const entries: Group[] = Array.from(map.entries()).map(([key, js]) => ({
      key,
      name: group === "status" ? fmtStatus(key) : key,
      jobs: js,
    }));
    if (group === "status") {
      const order = JOB_STATUSES as readonly string[];
      entries.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    } else {
      entries.sort((a, b) => a.name.localeCompare(b.name));
    }
    return entries;
  }, [visibleJobs, group]);

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  function toggleGroup(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // --- legend: phase names actually visible in the window -------------------
  const legendPhases = useMemo(() => {
    const names = new Set<string>();
    for (const j of visibleJobs) {
      for (const p of j.phases) {
        if (barPosition(win, p.startISO, p.endISO)) names.add(p.name);
      }
    }
    const order = PHASE_TYPES as readonly string[];
    return Array.from(names).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? order.length : ia) - (ib === -1 ? order.length : ib) ||
        a.localeCompare(b);
    });
  }, [visibleJobs, win]);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <TimelineControls timeline={timeline} />

        <label className="flex items-center gap-2 text-sm text-ink-500">
          Group by
          <select
            aria-label="Group jobs by"
            className="input w-auto"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            {GROUP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <div className="relative">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
          >
            <SlidersHorizontal className="h-4 w-4" /> Jobs
            {hiddenCount > 0 && (
              <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-700">
                {hiddenCount} hidden
              </span>
            )}
          </button>
          {filterOpen && (
            <div className="card absolute left-0 z-30 mt-1 w-80 p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                  Show / hide jobs
                </p>
                <div className="flex gap-2 text-xs font-medium">
                  <button
                    type="button"
                    className="text-brand-600 hover:underline"
                    onClick={() =>
                      persistHidden(
                        new Set(
                          Array.from(hidden).filter((id) => !jobs.some((j) => j.id === id))
                        )
                      )
                    }
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="text-brand-600 hover:underline"
                    onClick={() =>
                      persistHidden(
                        new Set(Array.from(hidden).concat(jobs.map((j) => j.id)))
                      )
                    }
                  >
                    None
                  </button>
                </div>
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {jobs.length === 0 ? (
                  <p className="py-2 text-sm text-ink-400">No jobs in this window.</p>
                ) : (
                  jobs.map((j) => (
                    <label
                      key={j.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-ink-50"
                    >
                      <input
                        type="checkbox"
                        checked={!hidden.has(j.id)}
                        onChange={() => toggleJob(j.id)}
                      />
                      <span className="font-medium text-ink-800">{j.number}</span>
                      <span className="min-w-0 truncate text-ink-500" title={j.title}>
                        {j.title}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <span className="ml-auto text-sm text-ink-400">
          {windowRangeLabel(win)} · {visibleJobs.length} job
          {visibleJobs.length === 1 ? "" : "s"}
          {hiddenCount > 0 ? ` (${hiddenCount} hidden)` : ""}
        </span>
      </div>

      {/* Phase legend */}
      {legendPhases.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
          <span className="font-semibold uppercase tracking-wide text-ink-400">Phases</span>
          {legendPhases.map((n) => (
            <span key={n} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: phaseColor(n) }}
              />
              {n}
            </span>
          ))}
        </div>
      )}

      {/* Chart */}
      {visibleJobs.length === 0 ? (
        <EmptyState
          title="Nothing on the board"
          hint={
            hiddenCount > 0
              ? `All ${jobs.length} job${jobs.length === 1 ? " is" : "s are"} hidden — use the Jobs filter to show them.`
              : `No jobs are scheduled between ${fmtDate(win.fromISO)} and ${fmtDate(
                  win.lastDayISO
                )}. Move the window or create a job with scheduled dates.`
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <div style={{ minWidth: timelineMinWidth(win) }}>
            <TimelineHeader
              win={win}
              label={
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Job
                </span>
              }
            />

            {groups.map((g) => {
              const collapseKey = `${group}:${g.key}`;
              const isCollapsed = group !== "none" && collapsed.has(collapseKey);
              const minStart = g.jobs.reduce(
                (m, j) => (j.startISO < m ? j.startISO : m),
                g.jobs[0].startISO
              );
              const maxEnd = g.jobs.reduce(
                (m, j) => (j.endISO > m ? j.endISO : m),
                g.jobs[0].endISO
              );

              return (
                <div key={g.key}>
                  {group !== "none" && (
                    <div className="flex border-b border-ink-100 bg-ink-50/80">
                      <div className={clsx(LABEL_COL_CLASS, "min-w-0 px-3 py-1.5")}>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleGroup(collapseKey)}
                            className="rounded p-0.5 text-ink-500 hover:bg-ink-200/60"
                            aria-label={
                              isCollapsed ? `Expand ${g.name}` : `Collapse ${g.name}`
                            }
                          >
                            <ChevronDown
                              className={clsx(
                                "h-4 w-4 transition-transform",
                                isCollapsed && "-rotate-90"
                              )}
                            />
                          </button>
                          <span className="truncate text-xs font-semibold text-ink-700">
                            {g.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-ink-200/70 px-1.5 text-[10px] font-semibold text-ink-600">
                            {g.jobs.length} job{g.jobs.length === 1 ? "" : "s"}
                          </span>
                        </div>
                        <p className="ml-6 truncate text-[10px] text-ink-400">
                          {fmtDate(minStart)} → {fmtDate(maxEnd)}
                        </p>
                      </div>
                      <div className="relative min-h-[2.5rem] flex-1">
                        <TimelineGridCells win={win} />
                        {isCollapsed &&
                          g.jobs.map((j) => <JobBars key={j.id} job={j} win={win} slim />)}
                      </div>
                    </div>
                  )}

                  {!isCollapsed &&
                    g.jobs.map((job) => <JobRow key={job.id} job={job} win={win} />)}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function JobRow({ job, win }: { job: GanttJob; win: TimelineWindow }) {
  return (
    <div className="flex border-b border-ink-100 last:border-b-0">
      <div className={clsx(LABEL_COL_CLASS, "min-w-0 px-3 py-2")}>
        <div className="flex items-baseline gap-2">
          <Link
            href={`/dispatch/${job.id}`}
            className="shrink-0 text-xs font-semibold text-brand-600 hover:underline"
          >
            {job.number}
          </Link>
          <span className="min-w-0 truncate text-xs text-ink-700" title={job.title}>
            {job.title}
          </span>
        </div>
        <p className="truncate text-[11px] text-ink-400">
          {job.customer}
          {job.well ? ` · ${job.well}` : ""}
        </p>
        <div className="mt-1 flex items-center gap-1">
          {job.crew.length > 0 ? (
            <>
              {job.crew.slice(0, 4).map((c) => (
                <span
                  key={c.id}
                  title={`${c.name} — ${c.roleOnJob}`}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-ink-700 text-[8px] font-semibold text-white"
                >
                  {initials(c.name)}
                </span>
              ))}
              {job.crew.length > 4 && (
                <span className="text-[10px] text-ink-500">+{job.crew.length - 4}</span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1 text-[10px] text-ink-400">
              <Users className="h-3 w-3" /> No crew
            </span>
          )}
          <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-ink-500">
            <Wrench className="h-3 w-3" />
            {job.equipmentCount}
          </span>
        </div>
      </div>
      <div className="relative min-h-[4rem] flex-1">
        <TimelineGridCells win={win} />
        <JobBars job={job} win={win} />
      </div>
    </div>
  );
}

/**
 * The bar(s) of one job, clamped to the window. With phases: a thin schedule
 * track plus one colored segment per phase; without: a single status-colored
 * bar. Chevrons mark bars continuing beyond the visible window.
 */
function JobBars({
  job,
  win,
  slim = false,
}: {
  job: GanttJob;
  win: TimelineWindow;
  slim?: boolean;
}) {
  const heightClass = slim ? "h-3" : "h-6";
  const jobPos = barPosition(win, job.startISO, job.endISO);
  const scheduleLabel = `${fmtDate(job.startISO)} → ${fmtDate(job.endISO)}`;

  if (job.phases.length > 0) {
    const segments: { phase: GanttPhase; pos: BarPosition }[] = [];
    for (const p of job.phases) {
      const pos = barPosition(win, p.startISO, p.endISO);
      if (pos) segments.push({ phase: p, pos });
    }
    if (!jobPos && segments.length === 0) return null;
    return (
      <>
        {jobPos && (
          <div
            className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ink-200"
            style={{ left: `${jobPos.leftPct}%`, width: `${jobPos.widthPct}%` }}
            title={`${job.number} — ${job.title} (${scheduleLabel})`}
          />
        )}
        {segments.map(({ phase, pos }) => (
          <div
            key={phase.id}
            className={clsx(
              "absolute top-1/2 z-10 -translate-y-1/2",
              heightClass,
              !pos.clipLeft && "rounded-l",
              !pos.clipRight && "rounded-r",
              slim && "opacity-80"
            )}
            style={{
              left: `${pos.leftPct}%`,
              width: `${pos.widthPct}%`,
              backgroundColor: phaseColor(phase.name),
            }}
            title={`${job.number} · ${phase.name} — ${fmtDate(phase.startISO)} → ${fmtDate(
              phase.endISO
            )} (${inclusiveDays(phase.startISO, phase.endISO)}d, crew ${phase.crewSize})${
              phase.notes ? ` — ${phase.notes}` : ""
            }`}
          >
            {pos.clipLeft && (
              <ChevronLeft className="absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 text-white/90" />
            )}
            {pos.clipRight && (
              <ChevronRight className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 text-white/90" />
            )}
          </div>
        ))}
      </>
    );
  }

  if (!jobPos) return null;
  return (
    <div
      className={clsx(
        "absolute top-1/2 z-10 -translate-y-1/2",
        heightClass,
        !jobPos.clipLeft && "rounded-l",
        !jobPos.clipRight && "rounded-r",
        slim && "opacity-80"
      )}
      style={{
        left: `${jobPos.leftPct}%`,
        width: `${jobPos.widthPct}%`,
        backgroundColor:
          STATUS_BAR_COLORS[job.status as JobStatus] ?? PHASE_FALLBACK_COLOR,
      }}
      title={`${job.number} — ${job.title} (${scheduleLabel}) · ${fmtStatus(job.status)}`}
    >
      {jobPos.clipLeft && (
        <ChevronLeft className="absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 text-white/90" />
      )}
      {jobPos.clipRight && (
        <ChevronRight className="absolute right-0 top-1/2 h-3 w-3 -translate-y-1/2 text-white/90" />
      )}
    </div>
  );
}
