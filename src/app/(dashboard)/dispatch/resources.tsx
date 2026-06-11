// Resources view (server side): "who is where". Builds personnel lanes
// (availability windows + job assignments, all non-cancelled jobs) and
// equipment lanes (JobEquipment) intersecting the timeline window, serializes
// them to ISO date strings and hands off to the client view. Assignment dates
// fall back to the job's scheduled dates; all "to" dates are inclusive.

import { prisma } from "@/lib/db";

import { ResourcesView } from "./resources-view";
import {
  buildTimelineWindow,
  dateToISODate,
  isoToDayNum,
  type EquipmentLane,
  type PersonLane,
  type ResourceBar,
  type TimelineParams,
  type TimelineWindow,
} from "./timeline";
import { FIELD_TECH_ROLE, JOB_STATUS } from "./workflow";

type JobRef = {
  id: string;
  number: string;
  title: string;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
};

/**
 * Serialize an assignment link to a window-clipped bar, falling back to the
 * job's scheduled dates. Returns null when undated or outside the window.
 */
function toBar(
  win: TimelineWindow,
  link: { id: string; fromDate: Date | null; toDate: Date | null; job: JobRef },
  detail: string | null
): ResourceBar | null {
  const start = link.fromDate ?? link.job.scheduledStart;
  if (!start) return null;
  const rawEnd = link.toDate ?? link.job.scheduledEnd ?? start;
  const end = rawEnd > start ? rawEnd : start;
  const startISO = dateToISODate(start);
  const endISO = dateToISODate(end);
  const winEndNum = win.startDayNum + win.totalDays;
  if (isoToDayNum(endISO) + 1 <= win.startDayNum || isoToDayNum(startISO) >= winEndNum) {
    return null;
  }
  return {
    id: link.id,
    jobId: link.job.id,
    jobNumber: link.job.number,
    jobTitle: link.job.title,
    startISO,
    endISO,
    detail,
  };
}

const JOB_REF_SELECT = {
  id: true,
  number: true,
  title: true,
  scheduledStart: true,
  scheduledEnd: true,
} as const;

export async function ResourcesBoard({ timeline }: { timeline: TimelineParams }) {
  const win = buildTimelineWindow(timeline);
  const winStart = new Date(win.fromISO);
  const winEnd = new Date(win.toISOExclusive); // exclusive upper bound

  const [users, equipment] = await Promise.all([
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: {
        availabilityWindows: {
          where: { fromDate: { lt: winEnd }, toDate: { gte: winStart } },
          orderBy: { fromDate: "asc" },
        },
        jobAssignments: {
          where: { job: { status: { not: JOB_STATUS.CANCELLED } } },
          include: { job: { select: JOB_REF_SELECT } },
        },
      },
    }),
    prisma.equipment.findMany({
      where: {
        jobAssignments: { some: { job: { status: { not: JOB_STATUS.CANCELLED } } } },
      },
      orderBy: { assetCode: "asc" },
      include: {
        jobAssignments: {
          where: { job: { status: { not: JOB_STATUS.CANCELLED } } },
          include: { job: { select: JOB_REF_SELECT } },
        },
      },
    }),
  ]);

  const people: PersonLane[] = [];
  const idle: PersonLane[] = [];
  for (const user of users) {
    const bars = user.jobAssignments
      .map((a) => toBar(win, a, a.roleOnJob))
      .filter((b): b is ResourceBar => b !== null)
      .sort((a, b) => a.startISO.localeCompare(b.startISO));
    const avail = user.availabilityWindows.map((w) => ({
      id: w.id,
      startISO: dateToISODate(w.fromDate),
      endISO: dateToISODate(w.toDate),
      note: w.note,
    }));
    const lane: PersonLane = {
      id: user.id,
      name: user.name ?? user.email ?? "Unknown",
      jobTitle: user.jobTitle,
      bars,
      avail,
    };
    if (bars.length > 0 || avail.length > 0) people.push(lane);
    else if (user.role === FIELD_TECH_ROLE) idle.push(lane);
  }

  const now = new Date();
  const equipmentLanes: EquipmentLane[] = equipment
    .map((unit) => ({
      id: unit.id,
      assetCode: unit.assetCode,
      name: unit.name,
      certExpired:
        unit.certificationExpiry !== null && unit.certificationExpiry.getTime() < now.getTime(),
      bars: unit.jobAssignments
        .map((a) => toBar(win, a, null))
        .filter((b): b is ResourceBar => b !== null)
        .sort((a, b) => a.startISO.localeCompare(b.startISO)),
    }))
    .filter((lane) => lane.bars.length > 0);

  return (
    <ResourcesView
      timeline={timeline}
      people={people}
      idle={idle}
      equipment={equipmentLanes}
    />
  );
}
