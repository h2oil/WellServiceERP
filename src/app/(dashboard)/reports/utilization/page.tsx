import { addDays, startOfDay } from "date-fns";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { ExportCsvButton } from "../export-csv-button";
import { diffDays } from "../report-utils";

export const metadata = { title: "Equipment utilization" };
export const dynamic = "force-dynamic";

const WINDOW_DAYS = 90;

export default async function UtilizationReportPage() {
  const today = startOfDay(new Date());
  const windowStart = addDays(today, -(WINDOW_DAYS - 1)); // inclusive 90-day window

  const [fleet, assignments] = await Promise.all([
    prisma.equipment.findMany({
      orderBy: [{ category: "asc" }, { assetCode: "asc" }],
    }),
    prisma.jobEquipment.findMany({
      where: { job: { status: { not: "CANCELLED" } } },
      include: {
        job: { select: { scheduledStart: true, scheduledEnd: true } },
      },
    }),
  ]);

  // Days assigned per unit: JobEquipment ranges clipped to the window.
  // Null fromDate falls back to the job's scheduled start; null toDate = ongoing → today.
  const daysByEquipment = new Map<string, number>();
  for (const a of assignments) {
    const start = a.fromDate ?? a.job.scheduledStart;
    if (!start) continue;
    const end = a.toDate ?? today;
    const clipStart = start > windowStart ? start : windowStart;
    const clipEnd = end < today ? end : today;
    if (clipEnd < clipStart) continue;
    const days = diffDays(startOfDay(clipStart), startOfDay(clipEnd)) + 1; // inclusive
    daysByEquipment.set(a.equipmentId, (daysByEquipment.get(a.equipmentId) ?? 0) + days);
  }

  const units = fleet.map((e) => {
    const days = Math.min(WINDOW_DAYS, daysByEquipment.get(e.id) ?? 0);
    return {
      id: e.id,
      assetCode: e.assetCode,
      name: e.name,
      category: e.category,
      status: e.status,
      dayRate: e.dayRate,
      days,
      pct: Math.round((days / WINDOW_DAYS) * 100),
    };
  });

  // Group by category with category average utilization.
  const categories = Array.from(new Set(units.map((u) => u.category)))
    .sort()
    .map((category) => {
      const inCategory = units.filter((u) => u.category === category);
      const avgPct = Math.round(inCategory.reduce((s, u) => s + u.pct, 0) / inCategory.length);
      return { category, units: inCategory, avgPct };
    });

  const fleetAvgPct =
    units.length > 0 ? Math.round(units.reduce((s, u) => s + u.pct, 0) / units.length) : 0;
  const activeUnits = units.filter((u) => u.days > 0).length;

  // Top earning units: days on job × internal reference day rate.
  const topEarners = units
    .filter((u) => u.days > 0 && u.dayRate != null && u.dayRate > 0)
    .map((u) => ({ ...u, earnings: round2(u.days * (u.dayRate ?? 0)) }))
    .sort((a, b) => b.earnings - a.earnings)
    .slice(0, 10);

  return (
    <>
      <PageHeader
        title="Equipment utilization"
        subtitle={`Days assigned to jobs in the last ${WINDOW_DAYS} days (${fmtDate(windowStart)} – ${fmtDate(today)})`}
        actions={
          <Link href="/reports" className="btn-secondary">
            All reports
          </Link>
        }
      />

      {units.length === 0 ? (
        <EmptyState title="No equipment in the fleet" hint="Add equipment to track utilization." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Fleet size" value={units.length} hint="All units" />
            <StatCard
              label="Average utilization"
              value={`${fleetAvgPct}%`}
              hint={`Across the fleet, last ${WINDOW_DAYS} days`}
              tone={fleetAvgPct >= 50 ? "positive" : "default"}
            />
            <StatCard
              label="Units used"
              value={`${activeUnits} / ${units.length}`}
              hint="At least one day on a job"
            />
            <StatCard
              label="Top earner"
              value={
                topEarners.length > 0 ? (
                  <span className="text-lg">{topEarners[0].assetCode}</span>
                ) : (
                  "—"
                )
              }
              hint={
                topEarners.length > 0
                  ? `≈ ${money(topEarners[0].earnings)} over ${topEarners[0].days} days`
                  : "No earning units in window"
              }
            />
          </div>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Utilization by unit</h2>
              <ExportCsvButton
                filename="equipment-utilization-90d"
                headers={["Category", "Asset code", "Name", "Status", "Days on job", "Utilization %"]}
                rows={units.map((u) => [u.category, u.assetCode, u.name, u.status, u.days, u.pct])}
              />
            </div>
            <div className="divide-y divide-ink-100">
              {categories.map((cat) => (
                <div key={cat.category} className="px-4 py-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                      {cat.category}
                    </p>
                    <p className="text-xs text-ink-400">
                      category average{" "}
                      <span className="font-semibold text-ink-700">{cat.avgPct}%</span>
                    </p>
                  </div>
                  <div className="space-y-2">
                    {cat.units.map((u) => (
                      <div
                        key={u.id}
                        className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[220px_1fr_120px] sm:gap-3"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/equipment/${u.id}`}
                            className="text-sm font-medium text-brand-600 hover:underline"
                          >
                            {u.assetCode}
                          </Link>
                          <p className="truncate text-xs text-ink-400">{u.name}</p>
                        </div>
                        <div className="h-4 w-full overflow-hidden rounded bg-ink-100">
                          <div
                            className="h-full rounded bg-brand-600"
                            style={{ width: `${u.pct}%` }}
                          />
                        </div>
                        <p className="text-right text-xs text-ink-500">
                          <span className="font-semibold text-ink-900">{u.pct}%</span>{" "}
                          ({u.days}/{WINDOW_DAYS}d)
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Top earning units</h2>
              <p className="mt-0.5 text-xs text-ink-400">
                Days on job × internal reference day rate — indicative, not invoiced revenue.
              </p>
            </div>
            {topEarners.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-400">
                No units with day rates were on jobs in this window.
              </p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Unit</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th className="text-right">Day rate</th>
                    <th className="text-right">Days</th>
                    <th className="text-right">Est. earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {topEarners.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <Link
                          href={`/equipment/${u.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {u.assetCode}
                        </Link>
                        <p className="text-xs text-ink-400">{u.name}</p>
                      </td>
                      <td>{u.category}</td>
                      <td>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="text-right">{money(u.dayRate)}</td>
                      <td className="text-right">{u.days}</td>
                      <td className="text-right font-medium text-ink-900">{money(u.earnings)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </>
  );
}
