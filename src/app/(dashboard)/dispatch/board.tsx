import clsx from "clsx";
import {
  addDays,
  differenceInCalendarDays,
  endOfDay,
  format,
  isSameDay,
  isWeekend,
  startOfDay,
} from "date-fns";
import { Users, Wrench } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { JOB_PRIORITIES, JOB_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { OPEN_JOB_STATUSES } from "./workflow";

const WINDOW_DAYS = 14;
const GRID_COLS = "grid-cols-[repeat(14,minmax(72px,1fr))]";

type Priority = (typeof JOB_PRIORITIES)[number];

const PRIORITY_BAR: Record<Priority, string> = {
  LOW: "border-l-ink-300",
  NORMAL: "border-l-blue-500",
  HIGH: "border-l-amber-500",
  URGENT: "border-l-red-600",
};

function initials(name: string | null): string {
  if (!name) return "?";
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** 14-day schedule board starting today: columns = days, rows = active jobs. */
export async function ScheduleBoard() {
  const today = startOfDay(new Date());
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(today, i));
  const windowEnd = endOfDay(days[WINDOW_DAYS - 1]);

  const [jobs, statusCounts] = await Promise.all([
    prisma.job.findMany({
      where: {
        status: { in: [...OPEN_JOB_STATUSES] },
        scheduledStart: { not: null, lte: windowEnd },
        OR: [
          { scheduledEnd: { gte: today } },
          { scheduledEnd: null, scheduledStart: { gte: today } },
        ],
      },
      include: {
        customer: { select: { name: true } },
        well: { select: { name: true } },
        assignments: { include: { user: { select: { name: true } } } },
        _count: { select: { equipment: true } },
      },
      orderBy: [{ scheduledStart: "asc" }, { number: "asc" }],
    }),
    prisma.job.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const countByStatus = new Map(statusCounts.map((s) => [s.status, s._count._all]));

  return (
    <div className="space-y-4">
      {/* Status summary chips */}
      <div className="flex flex-wrap items-center gap-2">
        {JOB_STATUSES.filter((s) => (countByStatus.get(s) ?? 0) > 0).map((s) => (
          <Link
            key={s}
            href={`/dispatch?view=list&status=${s}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white py-1 pl-1.5 pr-2.5 shadow-sm hover:border-ink-300"
            title={`Show ${s} jobs in the list view`}
          >
            <StatusBadge status={s} />
            <span className="text-xs font-semibold text-ink-700">
              {countByStatus.get(s)}
            </span>
          </Link>
        ))}
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          title="Nothing on the board"
          hint={`No active jobs are scheduled between ${fmtDate(today)} and ${fmtDate(
            days[WINDOW_DAYS - 1]
          )}. Create a job and give it scheduled dates to see it here.`}
        />
      ) : (
        <div className="card overflow-x-auto">
          <div className="min-w-[1080px]">
            {/* Day header */}
            <div className={clsx("grid border-b border-ink-200", GRID_COLS)}>
              {days.map((d, i) => (
                <div
                  key={i}
                  className={clsx(
                    "border-l border-ink-100 px-2 py-2 text-center first:border-l-0",
                    isWeekend(d) && "bg-ink-50/60"
                  )}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                    {format(d, "EEE")}
                  </p>
                  <p
                    className={clsx(
                      "text-sm font-semibold",
                      isSameDay(d, today) ? "text-brand-600" : "text-ink-700"
                    )}
                  >
                    {format(d, "d MMM")}
                  </p>
                </div>
              ))}
            </div>

            {/* One row per job, bar spanning its scheduled days */}
            {jobs.map((job) => {
              const start = job.scheduledStart ?? today;
              const end = job.scheduledEnd ?? start;
              const startIdx = Math.max(0, differenceInCalendarDays(start, today));
              const endIdx = Math.max(
                startIdx,
                Math.min(WINDOW_DAYS - 1, differenceInCalendarDays(end, today))
              );
              const barClass =
                PRIORITY_BAR[job.priority as Priority] ?? PRIORITY_BAR.NORMAL;

              return (
                <div
                  key={job.id}
                  className={clsx("grid border-b border-ink-100 last:border-b-0", GRID_COLS)}
                >
                  {days.map((d, i) => (
                    <div
                      key={i}
                      className={clsx(
                        "min-h-[4.5rem] border-l border-ink-100 first:border-l-0",
                        isWeekend(d) && "bg-ink-50/60"
                      )}
                      style={{ gridColumn: `${i + 1} / ${i + 2}`, gridRow: 1 }}
                    />
                  ))}
                  <Link
                    href={`/dispatch/${job.id}`}
                    style={{ gridColumn: `${startIdx + 1} / ${endIdx + 2}`, gridRow: 1 }}
                    className={clsx(
                      "z-10 m-1.5 block min-w-0 rounded-md border border-ink-200 border-l-4 bg-white p-2 shadow-sm transition-colors hover:border-brand-400",
                      barClass
                    )}
                    title={`${job.number} — ${job.title} (${fmtDate(
                      job.scheduledStart
                    )} → ${fmtDate(job.scheduledEnd)})`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-ink-900">
                        {job.number}
                      </span>
                      <StatusBadge status={job.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-ink-500">
                      {job.customer.name}
                      {job.well ? ` · ${job.well.name}` : ""}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1">
                      {job.assignments.length > 0 ? (
                        job.assignments.slice(0, 5).map((a) => (
                          <span
                            key={a.id}
                            title={a.user.name ?? undefined}
                            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ink-700 text-[10px] font-semibold text-white"
                          >
                            {initials(a.user.name)}
                          </span>
                        ))
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-400">
                          <Users className="h-3 w-3" /> No crew
                        </span>
                      )}
                      {job.assignments.length > 5 && (
                        <span className="text-[10px] text-ink-500">
                          +{job.assignments.length - 5}
                        </span>
                      )}
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-ink-500">
                        <Wrench className="h-3 w-3" />
                        {job._count.equipment}
                      </span>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
