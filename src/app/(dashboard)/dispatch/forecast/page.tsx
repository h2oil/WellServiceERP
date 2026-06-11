import clsx from "clsx";
import { format } from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  TrendingUp,
  Users,
} from "lucide-react";
import Link from "next/link";

import { ExportCsvButton } from "@/app/(dashboard)/reports/export-csv-button";
import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { JOB_STATUSES, PHASE_COLORS, PHASE_FALLBACK_COLOR } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { canWrite, requireUser } from "@/lib/rbac";

import { addAvailability, deleteAvailability } from "./actions";
import {
  AvailabilityMatrix,
  type MatrixPerson,
  type MatrixWeek,
  type MatrixWeekTotals,
} from "./availability-matrix";
import { ForecastChart, type ForecastChartPoint } from "./forecast-chart";
import {
  DEFAULT_HORIZON,
  HORIZON_OPTIONS,
  dayToDate,
  dayToIso,
  parseIsoDay,
  rangesOverlap,
  utcDayIndex,
} from "./lib";
import { ShortfallStrip, type StripDay } from "./shortfall-strip";

export const metadata = { title: "Manpower Forecast" };
export const dynamic = "force-dynamic";

// Jobs in these statuses no longer create crew demand.
const EXCLUDED_JOB_STATUSES: (typeof JOB_STATUSES)[number][] = ["CANCELLED", "CLOSED"];

type SearchParams = { from?: string; days?: string };

export default async function ForecastPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireUser();
  const writer = canWrite(session.user.role, "dispatch");

  // ---- Horizon (?from=YYYY-MM-DD, ?days=30|60|90|120|180) ------------------
  const todayIdx = utcDayIndex(new Date());
  const fromDay = parseIsoDay(searchParams.from) ?? todayIdx;
  const daysParam = Number(searchParams.days);
  const days = (HORIZON_OPTIONS as readonly number[]).includes(daysParam)
    ? daysParam
    : DEFAULT_HORIZON;
  const endDay = fromDay + days - 1;
  const halfShift = Math.floor(days / 2);

  // ---- Data ----------------------------------------------------------------
  const [jobsRaw, windowsRaw, assignmentsRaw, activeUsers] = await Promise.all([
    prisma.job.findMany({
      where: { status: { notIn: EXCLUDED_JOB_STATUSES }, phases: { some: {} } },
      include: { customer: { select: { name: true } }, phases: true },
      orderBy: { number: "asc" },
    }),
    prisma.availabilityWindow.findMany({
      where: { user: { isActive: true } },
      include: { user: { select: { id: true, name: true, email: true, jobTitle: true } } },
      orderBy: { fromDate: "asc" },
    }),
    prisma.jobAssignment.findMany({
      where: { job: { status: { notIn: EXCLUDED_JOB_STATUSES } } },
      include: {
        user: { select: { id: true, name: true, email: true, jobTitle: true } },
        job: { select: { number: true, scheduledStart: true, scheduledEnd: true } },
      },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, jobTitle: true },
    }),
  ]);

  // ---- Normalise to inclusive UTC day ranges -------------------------------
  const horizonJobs = jobsRaw
    .map((job) => ({
      ...job,
      phaseRanges: job.phases
        .map((ph) => ({
          id: ph.id,
          name: ph.name,
          notes: ph.notes,
          sortOrder: ph.sortOrder,
          crew: ph.crewSize,
          start: utcDayIndex(ph.startDate),
          end: utcDayIndex(ph.endDate),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.start - b.start),
    }))
    .filter((job) =>
      job.phaseRanges.some((r) => rangesOverlap(r.start, r.end, fromDay, endDay))
    );

  const windows = windowsRaw
    .map((w) => ({
      id: w.id,
      userId: w.userId,
      user: w.user,
      note: w.note,
      fromDate: w.fromDate,
      toDate: w.toDate,
      start: utcDayIndex(w.fromDate),
      end: utcDayIndex(w.toDate),
    }))
    .filter((w) => rangesOverlap(w.start, w.end, fromDay, endDay));

  const assignments = assignmentsRaw
    .map((a) => {
      // Assignments without explicit dates fall back to the job schedule;
      // undatable assignments cannot be placed on the timeline and are skipped.
      const from = a.fromDate ?? a.job.scheduledStart;
      const to = a.toDate ?? a.job.scheduledEnd;
      if (!from || !to) return null;
      return {
        userId: a.userId,
        user: a.user,
        jobNumber: a.job.number,
        start: utcDayIndex(from),
        end: utcDayIndex(to),
      };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null)
    .filter((a) => rangesOverlap(a.start, a.end, fromDay, endDay));

  // ---- Daily demand / supply / shortfall ------------------------------------
  const allPhaseRanges = horizonJobs.flatMap((job) =>
    job.phaseRanges.map((r) => ({ ...r, customer: job.customer.name }))
  );
  const customers = Array.from(new Set(horizonJobs.map((j) => j.customer.name))).sort();

  type DayRow = {
    day: number;
    iso: string;
    demandByCustomer: Record<string, number>;
    demand: number;
    supply: number;
    assigned: number;
    shortfall: number;
  };

  const dayRows: DayRow[] = [];
  for (let d = fromDay; d <= endDay; d++) {
    const demandByCustomer: Record<string, number> = {};
    let demand = 0;
    for (const r of allPhaseRanges) {
      if (r.start <= d && d <= r.end) {
        demandByCustomer[r.customer] = (demandByCustomer[r.customer] ?? 0) + r.crew;
        demand += r.crew;
      }
    }
    const supplySet = new Set<string>();
    for (const w of windows) if (w.start <= d && d <= w.end) supplySet.add(w.userId);
    const assignedSet = new Set<string>();
    for (const a of assignments) if (a.start <= d && d <= a.end) assignedSet.add(a.userId);
    dayRows.push({
      day: d,
      iso: dayToIso(d),
      demandByCustomer,
      demand,
      supply: supplySet.size,
      assigned: assignedSet.size,
      shortfall: supplySet.size - demand,
    });
  }

  // ---- Headline stats --------------------------------------------------------
  const peak = dayRows.reduce((best, r) => (r.demand > best.demand ? r : best), dayRows[0]);
  const worst = dayRows.reduce((best, r) => (r.shortfall < best.shortfall ? r : best), dayRows[0]);
  const understaffedDays = dayRows.filter((r) => r.shortfall < 0).length;
  const rosterSize = new Set(windows.map((w) => w.userId)).size;
  const todayRow = dayRows.find((r) => r.day === todayIdx);
  const benchToday = todayRow ? todayRow.supply - todayRow.assigned : null;

  // ---- Chart + CSV data -------------------------------------------------------
  const chartData: ForecastChartPoint[] = dayRows.map((r) => {
    const date = dayToDate(r.day);
    const point: Record<string, number | string> = {
      date: r.iso,
      label: format(date, "dd MMM"),
      full: fmtDate(date),
      available: r.supply,
    };
    for (const c of customers) point[c] = r.demandByCustomer[c] ?? 0;
    return point as ForecastChartPoint;
  });

  const csvHeaders = ["Date", ...customers, "Total needed", "Available", "Assigned", "Shortfall"];
  const csvRows = dayRows.map((r) => [
    r.iso,
    ...customers.map((c) => r.demandByCustomer[c] ?? 0),
    r.demand,
    r.supply,
    r.assigned,
    r.shortfall,
  ]);

  // ---- Shortfall strip ---------------------------------------------------------
  const stripDays: StripDay[] = dayRows.map((r, i) => {
    const date = dayToDate(r.day);
    const month = r.iso.slice(0, 7);
    const prevMonth = i > 0 ? dayRows[i - 1].iso.slice(0, 7) : null;
    return {
      iso: r.iso,
      monthLabel: month !== prevMonth ? format(date, "MMM yyyy") : null,
      tip: `${fmtDate(date)} — needed ${r.demand}, available ${r.supply}, shortfall ${r.shortfall}`,
      shortfall: r.shortfall,
      isToday: r.day === todayIdx,
    };
  });

  // ---- Weekly availability matrix ------------------------------------------------
  const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
    const start = fromDay + i * 7;
    return { start, end: Math.min(start + 6, endDay) };
  });
  const matrixWeeks: MatrixWeek[] = weeks.map((w) => ({
    startIso: dayToIso(w.start),
    label: format(dayToDate(w.start), "dd MMM"),
  }));
  const weekTotals: MatrixWeekTotals[] = weeks.map((w) => {
    let available = 0;
    let needed = 0;
    for (let d = w.start; d <= w.end; d++) {
      const r = dayRows[d - fromDay];
      available = Math.max(available, r.supply);
      needed = Math.max(needed, r.demand);
    }
    return { available, needed };
  });

  type PersonAgg = {
    id: string;
    name: string;
    jobTitle: string | null;
    windows: { start: number; end: number }[];
    assignments: { start: number; end: number; jobNumber: string }[];
  };
  const personMap = new Map<string, PersonAgg>();
  function person(user: { id: string; name: string | null; email: string | null; jobTitle: string | null }) {
    let p = personMap.get(user.id);
    if (!p) {
      p = {
        id: user.id,
        name: user.name ?? user.email ?? "Unknown",
        jobTitle: user.jobTitle,
        windows: [],
        assignments: [],
      };
      personMap.set(user.id, p);
    }
    return p;
  }
  for (const w of windows) person(w.user).windows.push({ start: w.start, end: w.end });
  for (const a of assignments)
    person(a.user).assignments.push({ start: a.start, end: a.end, jobNumber: a.jobNumber });

  const matrixPeople: MatrixPerson[] = Array.from(personMap.values())
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => ({
      id: p.id,
      name: p.name,
      jobTitle: p.jobTitle,
      cells: weeks.map((w) => {
        let availableDays = 0;
        for (let d = w.start; d <= w.end; d++) {
          if (p.windows.some((win) => win.start <= d && d <= win.end)) availableDays += 1;
        }
        const jobNumbers = Array.from(
          new Set(
            p.assignments
              .filter((a) => rangesOverlap(a.start, a.end, w.start, w.end))
              .map((a) => a.jobNumber)
          )
        ).sort();
        const weekLen = w.end - w.start + 1;
        const tip = `${p.name} — week of ${fmtDate(dayToDate(w.start))}: ${
          jobNumbers.length > 0 ? `assigned ${jobNumbers.join(", ")}; ` : ""
        }available ${availableDays}/${weekLen} day(s)`;
        return { availableDays, jobNumbers, tip };
      }),
    }));

  // ---- Manage availability list (windows touching the horizon) --------------------
  const manageWindows = [...windows].sort(
    (a, b) =>
      (a.user.name ?? a.user.email ?? "").localeCompare(b.user.name ?? b.user.email ?? "") ||
      a.start - b.start
  );

  const hasDemand = horizonJobs.length > 0;

  return (
    <>
      <PageHeader
        title="Manpower Forecast"
        subtitle={`Crew demand vs personnel availability — ${fmtDate(dayToDate(fromDay))} → ${fmtDate(
          dayToDate(endDay)
        )} (${days} days)`}
        actions={<DispatchTabs />}
      />

      {/* Horizon controls */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={horizonHref(fromDay - halfShift, days)}
            className="btn-secondary"
            aria-label={`Back ${halfShift} days`}
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <Link href={`/dispatch/forecast?days=${days}`} className="btn-secondary">
            Today
          </Link>
          <Link
            href={horizonHref(fromDay + halfShift, days)}
            className="btn-secondary"
            aria-label={`Forward ${halfShift} days`}
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="inline-flex rounded-md border border-ink-300 bg-white p-0.5 shadow-sm">
          {HORIZON_OPTIONS.map((opt) => (
            <Link
              key={opt}
              href={horizonHref(fromDay, opt)}
              className={clsx(
                "rounded px-3 py-1.5 text-sm font-medium transition-colors",
                opt === days ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"
              )}
            >
              {opt}d
            </Link>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        {/* a. Headline stats */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Peak demand"
            value={`${peak.demand}`}
            hint={
              peak.demand > 0
                ? `people needed on ${fmtDate(dayToDate(peak.day))}`
                : "No crew demand in this horizon"
            }
          />
          <StatCard
            label="Worst shortfall"
            value={`${worst.shortfall}`}
            tone={worst.shortfall < 0 ? "negative" : "positive"}
            hint={`on ${fmtDate(dayToDate(worst.day))} (available − needed)`}
          />
          <StatCard
            label="Understaffed days"
            value={understaffedDays}
            tone={understaffedDays > 0 ? "negative" : "positive"}
            hint={`of ${days} days in horizon`}
          />
          <StatCard
            label="Roster size"
            value={rosterSize}
            hint={
              benchToday !== null && todayRow
                ? `Bench today: ${benchToday} (${todayRow.supply} available − ${todayRow.assigned} assigned)`
                : "Today is outside this horizon"
            }
          />
        </div>

        {!hasDemand ? (
          <EmptyState
            title="No scheduled job phases in this horizon"
            hint="Add phases with crew sizes to planned jobs, or shift the horizon to a period with scheduled campaigns."
            action={
              <Link href="/dispatch" className="btn-secondary">
                Open dispatch board
              </Link>
            }
          />
        ) : (
          <>
            {/* b. Demand vs supply chart */}
            <section className="card p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink-900">Personnel needed vs available</h2>
                  <p className="text-xs text-ink-400">
                    Daily crew demand stacked by customer; the line is distinct personnel with an
                    availability window that day.
                  </p>
                </div>
                <ExportCsvButton
                  filename={`manpower-forecast-${dayToIso(fromDay)}-${days}d`}
                  headers={csvHeaders}
                  rows={csvRows}
                />
              </div>
              <ForecastChart data={chartData} customers={customers} />
            </section>

            {/* c. Shortfall strip */}
            <section className="card p-4">
              <h2 className="mb-1 text-sm font-semibold text-ink-900">Daily staffing balance</h2>
              <p className="mb-3 text-xs text-ink-400">
                Available minus needed, per day — hover a cell for the breakdown.
              </p>
              <ShortfallStrip days={stripDays} />
            </section>

            {/* d. Campaign schedule */}
            <section className="card">
              <div className="border-b border-ink-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-ink-900">Campaign schedule</h2>
                <p className="text-xs text-ink-400">
                  Jobs with phases in the horizon, grouped by customer — crew size is the headcount
                  required per day during the phase.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Campaign / phase</th>
                      <th>Schedule</th>
                      <th className="text-right">Days</th>
                      <th className="text-right">Crew</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((customerName) => (
                      <CampaignGroup
                        key={customerName}
                        customerName={customerName}
                        jobs={horizonJobs.filter((j) => j.customer.name === customerName)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* e. Availability matrix */}
        <section className="card">
          <div className="border-b border-ink-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-ink-900">Personnel availability by week</h2>
            <p className="text-xs text-ink-400">
              One column per week starting {fmtDate(dayToDate(fromDay))} — assignments override
              availability; footer compares peak weekly need against peak weekly availability.
            </p>
          </div>
          <div className="p-2">
            {matrixPeople.length === 0 ? (
              <EmptyState
                title="No personnel availability or assignments in this horizon"
                hint="Add availability windows below to build the supply side of the forecast."
              />
            ) : (
              <AvailabilityMatrix weeks={matrixWeeks} people={matrixPeople} totals={weekTotals} />
            )}
          </div>
        </section>

        {/* f. Manage availability */}
        {writer && (
          <section className="card">
            <div className="border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Manage availability</h2>
              <p className="text-xs text-ink-400">
                Record when personnel are on rotation / in country. Windows are inclusive of both
                dates.
              </p>
            </div>
            <div className="space-y-4 p-4">
              <form
                action={addAvailability}
                className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6"
              >
                <div className="lg:col-span-2">
                  <label htmlFor="availability-user" className="label">
                    Person
                  </label>
                  <select
                    id="availability-user"
                    name="userId"
                    className="input"
                    required
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Select person…
                    </option>
                    {activeUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name ?? u.email}
                        {u.jobTitle ? ` — ${u.jobTitle}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="availability-from" className="label">
                    From
                  </label>
                  <input
                    id="availability-from"
                    type="date"
                    name="fromDate"
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="availability-to" className="label">
                    To
                  </label>
                  <input id="availability-to" type="date" name="toDate" className="input" required />
                </div>
                <div>
                  <label htmlFor="availability-note" className="label">
                    Note
                  </label>
                  <input
                    id="availability-note"
                    name="note"
                    className="input"
                    placeholder="Rotation on"
                    maxLength={200}
                  />
                </div>
                <div>
                  <button type="submit" className="btn-primary w-full">
                    <Plus className="h-4 w-4" /> Add
                  </button>
                </div>
              </form>

              {manageWindows.length === 0 ? (
                <p className="text-sm text-ink-400">
                  No availability windows touch this horizon yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Person</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Note</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {manageWindows.map((w, i) => {
                        const prev = manageWindows[i - 1];
                        const firstOfUser = !prev || prev.userId !== w.userId;
                        return (
                          <tr key={w.id}>
                            <td className="font-medium text-ink-900">
                              {firstOfUser ? (
                                <>
                                  {w.user.name ?? w.user.email}
                                  {w.user.jobTitle && (
                                    <span className="block text-xs font-normal text-ink-400">
                                      {w.user.jobTitle}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-ink-300">〃</span>
                              )}
                            </td>
                            <td>{fmtDate(w.fromDate)}</td>
                            <td>{fmtDate(w.toDate)}</td>
                            <td className="text-ink-500">{w.note ?? "—"}</td>
                            <td className="text-right">
                              <form action={deleteAvailability} className="inline-block">
                                <input type="hidden" name="id" value={w.id} />
                                <ConfirmButton message="Remove this availability window?">
                                  Remove
                                </ConfirmButton>
                              </form>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function horizonHref(fromDay: number, days: number): string {
  return `/dispatch/forecast?from=${dayToIso(fromDay)}&days=${days}`;
}

function DispatchTabs() {
  const base =
    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors";
  const inactive = "text-ink-600 hover:bg-ink-50";
  return (
    <div className="inline-flex rounded-md border border-ink-300 bg-white p-0.5 shadow-sm">
      <Link href="/dispatch" className={clsx(base, inactive)}>
        <CalendarDays className="h-4 w-4" /> Board
      </Link>
      <Link href="/dispatch?view=list" className={clsx(base, inactive)}>
        <List className="h-4 w-4" /> List
      </Link>
      <Link href="/dispatch?view=resources" className={clsx(base, inactive)}>
        <Users className="h-4 w-4" /> Resources
      </Link>
      <span className={clsx(base, "bg-ink-900 text-white")}>
        <TrendingUp className="h-4 w-4" /> Forecast
      </span>
    </div>
  );
}

type HorizonJob = {
  id: string;
  number: string;
  title: string;
  status: string;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  phaseRanges: {
    id: string;
    name: string;
    notes: string | null;
    crew: number;
    start: number;
    end: number;
  }[];
};

function CampaignGroup({ customerName, jobs }: { customerName: string; jobs: HorizonJob[] }) {
  return (
    <>
      <tr>
        <td colSpan={4} className="bg-ink-50 font-semibold text-ink-700">
          {customerName}
        </td>
      </tr>
      {jobs.map((job) => (
        <CampaignJob key={job.id} job={job} />
      ))}
    </>
  );
}

function CampaignJob({ job }: { job: HorizonJob }) {
  return (
    <>
      <tr>
        <td>
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dispatch/${job.id}`}
              className="font-medium text-ink-900 hover:text-brand-600 hover:underline"
            >
              {job.number} — {job.title}
            </Link>
            <StatusBadge status={job.status} />
          </span>
        </td>
        <td className="whitespace-nowrap text-ink-500">
          {fmtDate(job.scheduledStart)} → {fmtDate(job.scheduledEnd)}
        </td>
        <td className="text-right text-ink-400">—</td>
        <td className="text-right text-ink-400">—</td>
      </tr>
      {job.phaseRanges.map((ph) => (
        <tr key={ph.id}>
          <td className="pl-10">
            <span className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 flex-none rounded-full"
                style={{ backgroundColor: PHASE_COLORS[ph.name] ?? PHASE_FALLBACK_COLOR }}
              />
              <span className="text-ink-700">{ph.name}</span>
              {ph.notes && <span className="text-xs text-ink-400">{ph.notes}</span>}
            </span>
          </td>
          <td className="whitespace-nowrap text-ink-500">
            {fmtDate(dayToDate(ph.start))} → {fmtDate(dayToDate(ph.end))}
          </td>
          <td className="text-right tabular-nums">{ph.end - ph.start + 1}</td>
          <td className="text-right font-medium tabular-nums text-ink-900">{ph.crew}</td>
        </tr>
      ))}
    </>
  );
}
