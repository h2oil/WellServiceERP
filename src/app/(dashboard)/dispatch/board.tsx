// Board view (server side): fetches jobs intersecting the requested timeline
// window — every status except CANCELLED, with phases, crew, equipment count —
// serializes them to ISO date strings and hands off to the interactive client
// Gantt in gantt.tsx. Status summary chips are rendered here (server data).

import Link from "next/link";

import { StatusBadge } from "@/components/status-badge";
import { JOB_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";

import { GanttBoard } from "./gantt";
import {
  buildTimelineWindow,
  dateToISODate,
  type GanttJob,
  type TimelineParams,
} from "./timeline";
import { JOB_STATUS } from "./workflow";

export async function ScheduleBoard({ timeline }: { timeline: TimelineParams }) {
  const win = buildTimelineWindow(timeline);
  const winStart = new Date(win.fromISO); // UTC midnight of first visible day
  const winEnd = new Date(win.toISOExclusive); // exclusive upper bound

  const [jobs, statusCounts] = await Promise.all([
    prisma.job.findMany({
      where: {
        status: { not: JOB_STATUS.CANCELLED },
        scheduledStart: { not: null, lt: winEnd },
        OR: [
          { scheduledEnd: { gte: winStart } }, // inclusive last day
          { scheduledEnd: null, scheduledStart: { gte: winStart } },
        ],
      },
      include: {
        customer: { select: { name: true } },
        well: { select: { name: true } },
        assignments: { include: { user: { select: { name: true, email: true } } } },
        phases: { orderBy: [{ startDate: "asc" }, { sortOrder: "asc" }] },
        _count: { select: { equipment: true } },
      },
      orderBy: [{ scheduledStart: "asc" }, { number: "asc" }],
    }),
    prisma.job.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const data: GanttJob[] = jobs.map((job) => {
    const start = job.scheduledStart!; // filtered non-null above
    const end = job.scheduledEnd && job.scheduledEnd > start ? job.scheduledEnd : start;
    return {
      id: job.id,
      number: job.number,
      title: job.title,
      status: job.status,
      priority: job.priority,
      customer: job.customer.name,
      well: job.well?.name ?? null,
      startISO: dateToISODate(start),
      endISO: dateToISODate(end),
      crew: job.assignments.map((a) => ({
        id: a.id,
        name: a.user.name ?? a.user.email ?? "Unknown",
        roleOnJob: a.roleOnJob,
      })),
      equipmentCount: job._count.equipment,
      phases: job.phases.map((p) => ({
        id: p.id,
        name: p.name,
        startISO: dateToISODate(p.startDate),
        endISO: dateToISODate(p.endDate),
        crewSize: p.crewSize,
        notes: p.notes,
      })),
    };
  });

  const countByStatus = new Map(statusCounts.map((s) => [s.status, s._count._all]));

  return (
    <div className="space-y-4">
      {/* Status summary chips (all jobs, not just the window) */}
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

      <GanttBoard jobs={data} timeline={timeline} />
    </div>
  );
}
