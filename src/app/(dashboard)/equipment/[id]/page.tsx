import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/db";
import { dateInputValue, fmtDate, money } from "@/lib/format";
import { requireUser } from "@/lib/rbac";

import {
  cancelWorkOrder,
  completeWorkOrder,
  createWorkOrder,
  startWorkOrder,
  updateEquipment,
} from "../actions";
import { DueDate } from "../due-date";
import { EquipmentForm } from "../equipment-form";
import { DAY_MS, dateUrgency, daysUntil, overlapDays, spanDays } from "../lib";
import { WorkOrderForm } from "../work-order-form";

export const metadata = { title: "Equipment Unit" };

function urgencyCaption(date: Date | null): string | null {
  if (!date) return null;
  const urgency = dateUrgency(date);
  if (urgency === "expired") {
    const overdue = -daysUntil(date);
    return overdue <= 0 ? "Expired today" : `${overdue} day${overdue === 1 ? "" : "s"} overdue`;
  }
  if (urgency === "soon") {
    const left = daysUntil(date);
    return left <= 0 ? "Due today" : `Due in ${left} day${left === 1 ? "" : "s"}`;
  }
  return null;
}

export default async function EquipmentDetailPage({ params }: { params: { id: string } }) {
  await requireUser();

  const unit = await prisma.equipment.findUnique({
    where: { id: params.id },
    include: {
      services: {
        orderBy: { createdAt: "desc" },
        include: { performedBy: { select: { name: true, email: true } } },
      },
      jobAssignments: {
        orderBy: { fromDate: "desc" },
        include: { job: { select: { id: true, number: true, title: true, status: true } } },
      },
    },
  });
  if (!unit) notFound();

  const users = (
    await prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    })
  ).map((u) => ({ id: u.id, name: u.name ?? u.email ?? "Unnamed user" }));

  const certExpired = dateUrgency(unit.certificationExpiry) === "expired";

  // Utilization: days assigned to jobs, all time and in the trailing 90 days.
  const now = new Date();
  const windowStart = new Date(now.getTime() - 90 * DAY_MS);
  const totalDays = unit.jobAssignments.reduce(
    (sum, a) => sum + spanDays(a.fromDate, a.toDate, now),
    0
  );
  const days90 = unit.jobAssignments.reduce(
    (sum, a) => sum + overlapDays(a.fromDate, a.toDate, windowStart, now),
    0
  );
  const utilizationPct = Math.min(100, Math.round((days90 / 90) * 100));

  const subtitleParts = [
    unit.category,
    unit.manufacturer,
    unit.serialNumber ? `S/N ${unit.serialNumber}` : null,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {unit.assetCode} — {unit.name}
            <StatusBadge status={unit.status} />
          </span>
        }
        subtitle={subtitleParts.join(" · ")}
        actions={
          <Link href="/equipment" className="btn-secondary">
            Back to register
          </Link>
        }
      />

      {certExpired && (
        <div className="card mb-6 flex items-center gap-3 border-2 border-red-600 bg-red-50 px-4 py-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          <p className="text-sm font-bold text-red-700">
            DO NOT DISPATCH — certification expired {fmtDate(unit.certificationExpiry)}
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* ----------------------------------------------- Work orders --- */}
          <section className="card overflow-hidden">
            <div className="border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Service work orders</h2>
            </div>
            {unit.services.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-400">
                No work orders yet — raise the first one below.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>Due</th>
                      <th>Completed</th>
                      <th>Technician</th>
                      <th className="text-right">Cost</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unit.services.map((service) => {
                      const active =
                        service.status === "OPEN" || service.status === "IN_PROGRESS";
                      return (
                        <tr key={service.id}>
                          <td>
                            <StatusBadge status={service.type} />
                          </td>
                          <td className="max-w-xs">
                            <p className="font-medium text-ink-900">{service.title}</p>
                            {service.findings && (
                              <p className="mt-0.5 text-xs italic text-ink-500">
                                Findings: {service.findings}
                              </p>
                            )}
                          </td>
                          <td>
                            <StatusBadge status={service.status} />
                          </td>
                          <td className="whitespace-nowrap">
                            {active ? (
                              <DueDate date={service.dueDate} soonDays={7} />
                            ) : (
                              fmtDate(service.dueDate)
                            )}
                          </td>
                          <td className="whitespace-nowrap">{fmtDate(service.completedDate)}</td>
                          <td className="whitespace-nowrap">
                            {service.performedBy?.name ?? service.performedBy?.email ?? "—"}
                          </td>
                          <td className="whitespace-nowrap text-right">
                            {service.cost != null ? money(service.cost) : "—"}
                          </td>
                          <td className="text-right">
                            {active && (
                              <div className="flex flex-wrap items-start justify-end gap-1.5">
                                {service.status === "OPEN" && (
                                  <form action={startWorkOrder}>
                                    <input type="hidden" name="id" value={service.id} />
                                    <button className="btn-secondary px-2.5 py-1 text-xs">
                                      Start
                                    </button>
                                  </form>
                                )}
                                <details>
                                  <summary className="btn-secondary cursor-pointer list-none px-2.5 py-1 text-xs">
                                    Complete
                                  </summary>
                                  <form
                                    action={completeWorkOrder}
                                    className="mt-2 w-64 space-y-2 rounded-md border border-ink-200 bg-ink-50 p-3 text-left"
                                  >
                                    <input type="hidden" name="id" value={service.id} />
                                    <div>
                                      <label className="label">Findings</label>
                                      <textarea
                                        name="findings"
                                        rows={2}
                                        className="input"
                                        defaultValue={service.findings ?? ""}
                                      />
                                    </div>
                                    <div>
                                      <label className="label">Cost (USD)</label>
                                      <input
                                        name="cost"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className="input"
                                        defaultValue={service.cost ?? ""}
                                      />
                                    </div>
                                    {service.type === "INSPECTION" && (
                                      <div>
                                        <label className="label">
                                          Next inspection due (optional)
                                        </label>
                                        <input
                                          name="nextInspectionDue"
                                          type="date"
                                          className="input"
                                        />
                                        <p className="mt-1 text-xs text-ink-400">
                                          Last inspection will be set to today.
                                        </p>
                                      </div>
                                    )}
                                    {service.type === "CERTIFICATION" && (
                                      <div>
                                        <label className="label">
                                          New certification expiry (optional)
                                        </label>
                                        <input
                                          name="certificationExpiry"
                                          type="date"
                                          className="input"
                                        />
                                      </div>
                                    )}
                                    <button className="btn-primary w-full">
                                      Mark completed
                                    </button>
                                  </form>
                                </details>
                                <form action={cancelWorkOrder}>
                                  <input type="hidden" name="id" value={service.id} />
                                  <ConfirmButton
                                    message="Cancel this work order?"
                                    className="btn-danger px-2.5 py-1 text-xs"
                                  >
                                    Cancel
                                  </ConfirmButton>
                                </form>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-ink-200 px-4 py-4">
              <h3 className="mb-3 text-sm font-semibold text-ink-900">New work order</h3>
              <WorkOrderForm equipmentId={unit.id} users={users} action={createWorkOrder} />
            </div>
          </section>

          {/* ----------------------------------------------- Job history --- */}
          <section className="card overflow-hidden">
            <div className="border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Job history</h2>
              <p className="mt-0.5 text-xs text-ink-500">
                Last 90 days: {days90} day{days90 === 1 ? "" : "s"} on job ·{" "}
                {utilizationPct}% utilization · {totalDays} day
                {totalDays === 1 ? "" : "s"} on job all time
              </p>
            </div>
            {unit.jobAssignments.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-400">
                This unit has not been assigned to any jobs yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Title</th>
                      <th>Status</th>
                      <th>From</th>
                      <th>To</th>
                      <th className="text-right">Days</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unit.jobAssignments.map((assignment) => (
                      <tr key={assignment.id}>
                        <td>
                          <Link
                            href={`/dispatch/${assignment.job.id}`}
                            className="font-medium text-brand-600 hover:underline"
                          >
                            {assignment.job.number}
                          </Link>
                        </td>
                        <td className="max-w-xs truncate">{assignment.job.title}</td>
                        <td>
                          <StatusBadge status={assignment.job.status} />
                        </td>
                        <td className="whitespace-nowrap">{fmtDate(assignment.fromDate)}</td>
                        <td className="whitespace-nowrap">
                          {assignment.toDate ? fmtDate(assignment.toDate) : "Ongoing"}
                        </td>
                        <td className="whitespace-nowrap text-right">
                          {spanDays(assignment.fromDate, assignment.toDate, now) || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-6">
          {/* -------------------------------- Certification & inspection --- */}
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink-900">Certification & inspection</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="label mb-0.5">Certification expiry</dt>
                <dd>
                  <DueDate date={unit.certificationExpiry} />
                  {urgencyCaption(unit.certificationExpiry) && (
                    <span className="ml-2 text-xs text-ink-500">
                      ({urgencyCaption(unit.certificationExpiry)})
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="label mb-0.5">Last inspection</dt>
                <dd>{fmtDate(unit.lastInspection)}</dd>
              </div>
              <div>
                <dt className="label mb-0.5">Next inspection due</dt>
                <dd>
                  <DueDate date={unit.nextInspectionDue} />
                  {urgencyCaption(unit.nextInspectionDue) && (
                    <span className="ml-2 text-xs text-ink-500">
                      ({urgencyCaption(unit.nextInspectionDue)})
                    </span>
                  )}
                </dd>
              </div>
            </dl>
            {certExpired && (
              <p className="mt-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                DO NOT DISPATCH — certification expired
              </p>
            )}
          </section>

          {/* ---------------------------------------------- Unit details --- */}
          <section className="card p-5">
            <h2 className="mb-4 text-sm font-semibold text-ink-900">Unit details</h2>
            <EquipmentForm
              action={updateEquipment}
              submitLabel="Save changes"
              initial={{
                id: unit.id,
                assetCode: unit.assetCode,
                name: unit.name,
                category: unit.category,
                manufacturer: unit.manufacturer ?? "",
                serialNumber: unit.serialNumber ?? "",
                status: unit.status,
                baseLocation: unit.baseLocation ?? "",
                dayRate: unit.dayRate,
                pressureRating: unit.pressureRating ?? "",
                certificationExpiry: dateInputValue(unit.certificationExpiry),
                lastInspection: dateInputValue(unit.lastInspection),
                nextInspectionDue: dateInputValue(unit.nextInspectionDue),
                notes: unit.notes ?? "",
              }}
            />
          </section>
        </div>
      </div>

    </>
  );
}
