import clsx from "clsx";
import { AlertTriangle, Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { EQUIPMENT_CATEGORIES, EQUIPMENT_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtStatus, money } from "@/lib/format";
import { requireUser } from "@/lib/rbac";

import { CategoryFilter } from "./category-filter";
import { DueDate } from "./due-date";
import { DAY_MS, dateUrgency } from "./lib";

export const metadata = { title: "Equipment" };

type SearchParams = { q?: string; status?: string; category?: string };

type FleetAlert = { id: string; assetCode: string; name: string; reasons: string[] };

export default async function EquipmentPage({ searchParams }: { searchParams: SearchParams }) {
  await requireUser();

  const q = searchParams.q?.trim() ?? "";
  const status = (EQUIPMENT_STATUSES as readonly string[]).includes(searchParams.status ?? "")
    ? searchParams.status
    : undefined;
  const category = (EQUIPMENT_CATEGORIES as readonly string[]).includes(
    searchParams.category ?? ""
  )
    ? searchParams.category
    : undefined;

  const fleet = await prisma.equipment.findMany({
    orderBy: { assetCode: "asc" },
    include: {
      _count: {
        select: { services: { where: { status: { in: ["OPEN", "IN_PROGRESS"] } } } },
      },
    },
  });

  // --- Fleet-wide stats (unaffected by filters) ---------------------------
  const now = new Date();
  const statusCounts = Object.fromEntries(
    EQUIPMENT_STATUSES.map((s) => [s, fleet.filter((u) => u.status === s).length])
  );
  const certsExpiring60 = fleet.filter(
    (u) =>
      u.certificationExpiry && u.certificationExpiry.getTime() <= now.getTime() + 60 * DAY_MS
  ).length;
  const overdueInspections = fleet.filter(
    (u) => dateUrgency(u.nextInspectionDue) === "expired"
  ).length;

  // --- Alerts: expired/overdue (red) and expiring within 30 days (amber) ---
  const redAlerts: FleetAlert[] = [];
  const amberAlerts: FleetAlert[] = [];
  for (const unit of fleet) {
    const certUrgency = dateUrgency(unit.certificationExpiry);
    const inspUrgency = dateUrgency(unit.nextInspectionDue);

    const redReasons: string[] = [];
    if (certUrgency === "expired") {
      redReasons.push(`certification expired ${fmtDate(unit.certificationExpiry)}`);
    }
    if (inspUrgency === "expired") {
      redReasons.push(`inspection overdue since ${fmtDate(unit.nextInspectionDue)}`);
    }
    if (redReasons.length > 0) {
      redAlerts.push({ id: unit.id, assetCode: unit.assetCode, name: unit.name, reasons: redReasons });
      continue;
    }

    const amberReasons: string[] = [];
    if (certUrgency === "soon") {
      amberReasons.push(`certification expires ${fmtDate(unit.certificationExpiry)}`);
    }
    if (inspUrgency === "soon") {
      amberReasons.push(`inspection due ${fmtDate(unit.nextInspectionDue)}`);
    }
    if (amberReasons.length > 0) {
      amberAlerts.push({ id: unit.id, assetCode: unit.assetCode, name: unit.name, reasons: amberReasons });
    }
  }

  // --- Filtered table rows -------------------------------------------------
  const needle = q.toLowerCase();
  const rows = fleet.filter(
    (u) =>
      (!status || u.status === status) &&
      (!category || u.category === category) &&
      (!needle ||
        u.assetCode.toLowerCase().includes(needle) ||
        u.name.toLowerCase().includes(needle) ||
        (u.serialNumber ?? "").toLowerCase().includes(needle))
  );

  function chipHref(chipStatus?: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (chipStatus) params.set("status", chipStatus);
    const qs = params.toString();
    return qs ? `/equipment?${qs}` : "/equipment";
  }

  return (
    <>
      <PageHeader
        title="Equipment"
        subtitle="Fleet register, certification tracking and service work orders"
        actions={
          <Link href="/equipment/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            New equipment
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Available" value={statusCounts.AVAILABLE} tone="positive" />
        <StatCard label="On Job" value={statusCounts.ON_JOB} />
        <StatCard label="Maintenance" value={statusCounts.MAINTENANCE} tone="warning" />
        <StatCard label="Out of Service" value={statusCounts.OUT_OF_SERVICE} tone="negative" />
        <StatCard
          label="Certs expiring ≤60d"
          value={certsExpiring60}
          tone={certsExpiring60 > 0 ? "warning" : "default"}
          hint="Includes expired"
        />
        <StatCard
          label="Overdue inspections"
          value={overdueInspections}
          tone={overdueInspections > 0 ? "negative" : "default"}
        />
      </div>

      {(redAlerts.length > 0 || amberAlerts.length > 0) && (
        <div className="mb-6 space-y-3">
          {redAlerts.length > 0 && (
            <div className="card border-red-300 bg-red-50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Expired certification / overdue inspection — do not dispatch
              </p>
              <ul className="mt-2 space-y-1 text-sm text-red-700">
                {redAlerts.map((alert) => (
                  <li key={alert.id}>
                    <Link
                      href={`/equipment/${alert.id}`}
                      className="font-semibold underline underline-offset-2 hover:text-red-900"
                    >
                      {alert.assetCode}
                    </Link>{" "}
                    {alert.name} — {alert.reasons.join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {amberAlerts.length > 0 && (
            <div className="card border-amber-300 bg-amber-50 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Expiring within 30 days
              </p>
              <ul className="mt-2 space-y-1 text-sm text-amber-700">
                {amberAlerts.map((alert) => (
                  <li key={alert.id}>
                    <Link
                      href={`/equipment/${alert.id}`}
                      className="font-semibold underline underline-offset-2 hover:text-amber-900"
                    >
                      {alert.assetCode}
                    </Link>{" "}
                    {alert.name} — {alert.reasons.join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search code, name, serial…" />
        <CategoryFilter />
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={chipHref()}
            className={clsx(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              !status
                ? "border-ink-900 bg-ink-900 text-white"
                : "border-ink-300 bg-white text-ink-600 hover:bg-ink-50"
            )}
          >
            All
          </Link>
          {EQUIPMENT_STATUSES.map((s) => (
            <Link
              key={s}
              href={chipHref(s)}
              className={clsx(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                status === s
                  ? "border-ink-900 bg-ink-900 text-white"
                  : "border-ink-300 bg-white text-ink-600 hover:bg-ink-50"
              )}
            >
              {fmtStatus(s)}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No equipment found"
          hint={
            fleet.length === 0
              ? "Add your first unit to start tracking certification and service work orders."
              : "Try clearing the search or filters."
          }
          action={
            fleet.length === 0 ? (
              <Link href="/equipment/new" className="btn-primary">
                <Plus className="h-4 w-4" />
                New equipment
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Asset code</th>
                <th>Name</th>
                <th>Category</th>
                <th>Status</th>
                <th>Pressure rating</th>
                <th>Base location</th>
                <th className="text-right">Day rate</th>
                <th>Cert expiry</th>
                <th>Next inspection</th>
                <th className="text-right">Open WOs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((unit) => (
                <tr key={unit.id}>
                  <td>
                    <Link
                      href={`/equipment/${unit.id}`}
                      className="font-medium text-brand-600 hover:underline"
                    >
                      {unit.assetCode}
                    </Link>
                  </td>
                  <td className="max-w-xs truncate">{unit.name}</td>
                  <td className="whitespace-nowrap text-ink-500">{unit.category}</td>
                  <td>
                    <StatusBadge status={unit.status} />
                  </td>
                  <td className="whitespace-nowrap">{unit.pressureRating ?? "—"}</td>
                  <td className="whitespace-nowrap">{unit.baseLocation ?? "—"}</td>
                  <td className="whitespace-nowrap text-right">
                    {unit.dayRate != null ? money(unit.dayRate) : "—"}
                  </td>
                  <td className="whitespace-nowrap">
                    <DueDate date={unit.certificationExpiry} />
                  </td>
                  <td className="whitespace-nowrap">
                    <DueDate date={unit.nextInspectionDue} />
                  </td>
                  <td className="text-right">
                    {unit._count.services > 0 ? (
                      <span className="font-semibold">{unit._count.services}</span>
                    ) : (
                      <span className="text-ink-400">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
