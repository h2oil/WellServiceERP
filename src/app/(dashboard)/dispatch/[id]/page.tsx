import clsx from "clsx";
import { differenceInCalendarDays } from "date-fns";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import {
  PHASE_COLORS,
  PHASE_FALLBACK_COLOR,
  PHASE_TYPES,
  ROLE_LABELS,
  type Role,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { dateInputValue, fmtDate, fmtDateTime, money } from "@/lib/format";
import { documentTotals } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

import {
  addPhase,
  assignCrew,
  assignEquipment,
  deletePhase,
  removeCrew,
  removeEquipment,
  transitionJob,
  updateJobDetails,
  updatePhase,
} from "../actions";
import {
  CREW_ROLES,
  EQUIPMENT_HOLDING_JOB_STATUSES,
  OPEN_JOB_STATUSES,
  arePhasesEditable,
  assignmentWindow,
  certWarning,
  crewConflicts,
  equipmentBlockReason,
  isJobEditable,
  jobWindow,
  transitionsFor,
  windowLabel,
} from "../workflow";

export const metadata = { title: "Job" };

export default async function JobDetailPage({ params }: { params: { id: string } }) {
  const session = await requireUser();
  const writer = canWrite(session.user.role, "dispatch");

  const job = await prisma.job.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      well: true,
      quote: { select: { id: true, number: true } },
      phases: { orderBy: [{ sortOrder: "asc" }, { startDate: "asc" }] },
      assignments: { include: { user: true }, orderBy: { fromDate: "asc" } },
      equipment: { include: { equipment: true }, orderBy: { fromDate: "asc" } },
      tickets: { include: { lines: true }, orderBy: { ticketDate: "desc" } },
      invoices: { include: { lines: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!job) notFound();

  const editable = isJobEditable(job.status);
  const phasesEditable = arePhasesEditable(job.status);
  const window = jobWindow(job);
  const transitions = transitionsFor(job.status);
  const currency = job.customer.currency;

  // Phases: end dates are inclusive last days, so a 1-day phase counts as 1.
  const phaseRows = job.phases.map((p) => ({
    ...p,
    days: differenceInCalendarDays(p.endDate, p.startDate) + 1,
  }));
  const totalCrewDays = phaseRows.reduce((sum, p) => sum + p.days * p.crewSize, 0);

  // Crew picker pool: active users in dispatchable roles, not already on this
  // job, with their assignments on other open jobs (for double-booking warnings).
  const crewPool =
    writer && editable
      ? await prisma.user.findMany({
          where: {
            isActive: true,
            role: { in: [...CREW_ROLES] },
            id: { notIn: job.assignments.map((a) => a.userId) },
          },
          orderBy: { name: "asc" },
          include: {
            jobAssignments: {
              where: {
                jobId: { not: job.id },
                job: { status: { in: [...OPEN_JOB_STATUSES] } },
              },
              include: {
                job: {
                  select: {
                    id: true,
                    number: true,
                    status: true,
                    scheduledStart: true,
                    scheduledEnd: true,
                  },
                },
              },
            },
          },
        })
      : [];

  const crewOptions = crewPool.map((user) => ({
    user,
    conflicts: crewConflicts(user.jobAssignments, window),
  }));
  const doubleBooked = crewOptions.filter((o) => o.conflicts.length > 0);

  // Equipment picker pool: units not on this job, annotated with block reasons
  // (out of service / maintenance / expired cert / on another active job).
  const equipmentPool =
    writer && editable
      ? await prisma.equipment.findMany({
          where: { id: { notIn: job.equipment.map((e) => e.equipmentId) } },
          orderBy: { assetCode: "asc" },
          include: {
            jobAssignments: {
              where: {
                jobId: { not: job.id },
                job: { status: { in: [...EQUIPMENT_HOLDING_JOB_STATUSES] } },
              },
              include: {
                job: {
                  select: {
                    id: true,
                    number: true,
                    status: true,
                    scheduledStart: true,
                    scheduledEnd: true,
                  },
                },
              },
            },
          },
        })
      : [];

  const equipmentOptions = equipmentPool.map((unit) => {
    const blocked = equipmentBlockReason(unit, window);
    const cert = certWarning(unit.certificationExpiry);
    const busy = unit.jobAssignments[0];
    const availability = busy
      ? `On ${busy.job.number} (${windowLabel(assignmentWindow(busy))}) — no overlap with this job's window`
      : "Available";
    return { unit, blocked, cert, availability };
  });

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {job.number}
            <StatusBadge status={job.status} />
            <StatusBadge status={job.priority} />
          </span>
        }
        subtitle={
          <>
            <span className="font-medium text-ink-700">{job.title}</span>
            {" · "}
            <Link
              href={`/customers/${job.customerId}`}
              className="font-medium text-brand-600 hover:underline"
            >
              {job.customer.name}
            </Link>
            {job.well && <> · {job.well.name}</>}
            {" · "}
            {job.serviceType}
            {job.quote && (
              <>
                {" · from quote "}
                <Link
                  href={`/quotes/${job.quote.id}`}
                  className="font-medium text-brand-600 hover:underline"
                >
                  {job.quote.number}
                </Link>
              </>
            )}
          </>
        }
        actions={
          writer && transitions.length > 0 ? (
            <>
              {transitions.map((t) => (
                <form key={t.action} action={transitionJob}>
                  <input type="hidden" name="jobId" value={job.id} />
                  <input type="hidden" name="transition" value={t.action} />
                  {t.confirm ? (
                    <ConfirmButton message={t.confirm}>{t.label}</ConfirmButton>
                  ) : (
                    <button type="submit" className="btn-primary">
                      {t.label}
                    </button>
                  )}
                </form>
              ))}
            </>
          ) : undefined
        }
      />

      <div className="space-y-6">
        {/* Schedule + references */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Schedule
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <Field label="Scheduled start" value={fmtDate(job.scheduledStart)} />
              <Field label="Scheduled end" value={fmtDate(job.scheduledEnd)} />
              <Field label="Actual start" value={fmtDateTime(job.actualStart)} />
              <Field label="Actual end" value={fmtDateTime(job.actualEnd)} />
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              References
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <Field label="PO number" value={job.poNumber || "—"} />
              <Field label="AFE number" value={job.afeNumber || "—"} />
              <Field label="Cost center" value={job.costCenter || "—"} />
              <Field label="Location" value={job.location || "—"} />
              {job.description && (
                <Field label="Description" value={job.description} className="col-span-2" />
              )}
            </dl>
          </section>
        </div>

        {/* Edit schedule & references (only before COMPLETED) */}
        {writer && editable && (
          <details className="card">
            <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-brand-600">
              Edit schedule &amp; references
            </summary>
            <form
              action={updateJobDetails}
              className="grid gap-4 border-t border-ink-100 p-5 sm:grid-cols-2 lg:grid-cols-3"
            >
              <input type="hidden" name="jobId" value={job.id} />
              <div>
                <label className="label" htmlFor="edit-scheduledStart">
                  Scheduled start
                </label>
                <input
                  id="edit-scheduledStart"
                  name="scheduledStart"
                  type="date"
                  className="input"
                  defaultValue={dateInputValue(job.scheduledStart)}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-scheduledEnd">
                  Scheduled end
                </label>
                <input
                  id="edit-scheduledEnd"
                  name="scheduledEnd"
                  type="date"
                  className="input"
                  defaultValue={dateInputValue(job.scheduledEnd)}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-location">
                  Location
                </label>
                <input
                  id="edit-location"
                  name="location"
                  className="input"
                  defaultValue={job.location ?? ""}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-poNumber">
                  PO number
                </label>
                <input
                  id="edit-poNumber"
                  name="poNumber"
                  className="input"
                  defaultValue={job.poNumber ?? ""}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-afeNumber">
                  AFE number
                </label>
                <input
                  id="edit-afeNumber"
                  name="afeNumber"
                  className="input"
                  defaultValue={job.afeNumber ?? ""}
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-costCenter">
                  Cost center
                </label>
                <input
                  id="edit-costCenter"
                  name="costCenter"
                  className="input"
                  defaultValue={job.costCenter ?? ""}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <button type="submit" className="btn-primary">
                  Save changes
                </button>
              </div>
            </form>
          </details>
        )}

        {/* Phases — Gantt segments & crew demand (end dates inclusive) */}
        <section className="card">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Phases
            </h2>
            <span className="text-xs text-ink-400">
              {phaseRows.length} phase{phaseRows.length === 1 ? "" : "s"} ·{" "}
              {totalCrewDays} crew-day{totalCrewDays === 1 ? "" : "s"} planned
            </span>
          </div>

          {phaseRows.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-400">
              No phases planned yet.
              {writer && phasesEditable
                ? " Add phases below to drive the dispatch Gantt and the crew forecast."
                : ""}
            </p>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>Start</th>
                  <th>End (incl.)</th>
                  <th className="text-right">Days</th>
                  <th className="text-right">Crew</th>
                  <th className="text-right">Crew-days</th>
                  <th>Notes</th>
                  {writer && phasesEditable && <th />}
                </tr>
              </thead>
              <tbody>
                {phaseRows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="inline-flex items-center gap-2 font-medium text-ink-900">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: PHASE_COLORS[p.name] ?? PHASE_FALLBACK_COLOR,
                          }}
                        />
                        {p.name}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">{fmtDate(p.startDate)}</td>
                    <td className="whitespace-nowrap">{fmtDate(p.endDate)}</td>
                    <td className="text-right">{p.days}</td>
                    <td className="text-right">{p.crewSize}</td>
                    <td className="text-right">{p.days * p.crewSize}</td>
                    <td className="max-w-[14rem] truncate text-ink-500" title={p.notes ?? undefined}>
                      {p.notes || "—"}
                    </td>
                    {writer && phasesEditable && (
                      <td className="text-right">
                        <form action={deletePhase}>
                          <input type="hidden" name="phaseId" value={p.id} />
                          <ConfirmButton
                            message={`Delete phase "${p.name}" from ${job.number}?`}
                            className="text-xs font-medium text-brand-600 hover:underline"
                          >
                            Delete
                          </ConfirmButton>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {writer && phasesEditable && phaseRows.length > 0 && (
            <div className="border-t border-ink-100">
              {phaseRows.map((p) => (
                <details key={p.id} className="border-b border-ink-100 last:border-b-0">
                  <summary className="cursor-pointer px-5 py-2 text-xs font-medium text-brand-600">
                    Edit {p.name} · {fmtDate(p.startDate)} → {fmtDate(p.endDate)}
                  </summary>
                  <form
                    action={updatePhase}
                    className="grid gap-3 bg-ink-50/50 p-5 sm:grid-cols-2 lg:grid-cols-6"
                  >
                    <input type="hidden" name="phaseId" value={p.id} />
                    <PhaseFields
                      idPrefix={`phase-${p.id}`}
                      defaults={{
                        name: p.name,
                        start: dateInputValue(p.startDate),
                        end: dateInputValue(p.endDate),
                        crewSize: p.crewSize,
                        notes: p.notes ?? "",
                      }}
                    />
                    <div className="self-end">
                      <button type="submit" className="btn-secondary w-full">
                        Save phase
                      </button>
                    </div>
                  </form>
                </details>
              ))}
            </div>
          )}

          {writer && phasesEditable && (
            <form
              action={addPhase}
              className="grid gap-3 border-t border-ink-100 bg-ink-50/50 p-5 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input type="hidden" name="jobId" value={job.id} />
              <PhaseFields
                idPrefix="phase-new"
                defaults={{
                  name: "",
                  start: dateInputValue(job.scheduledStart),
                  end: dateInputValue(job.scheduledEnd),
                  crewSize: 0,
                  notes: "",
                }}
              />
              <div className="self-end">
                <button type="submit" className="btn-secondary w-full">
                  Add phase
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Crew */}
        <section className="card">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">Crew</h2>
            <span className="text-xs text-ink-400">
              {job.assignments.length} assigned
            </span>
          </div>

          {job.assignments.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-400">No crew assigned yet.</p>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role on job</th>
                  <th>From</th>
                  <th>To</th>
                  {writer && editable && <th />}
                </tr>
              </thead>
              <tbody>
                {job.assignments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="font-medium text-ink-900">
                        {a.user.name ?? a.user.email}
                      </span>
                      <span className="ml-2 text-xs text-ink-400">
                        {ROLE_LABELS[a.user.role as Role] ?? a.user.role}
                      </span>
                    </td>
                    <td>{a.roleOnJob}</td>
                    <td className="whitespace-nowrap">{fmtDate(a.fromDate)}</td>
                    <td className="whitespace-nowrap">{fmtDate(a.toDate)}</td>
                    {writer && editable && (
                      <td className="text-right">
                        <form action={removeCrew}>
                          <input type="hidden" name="assignmentId" value={a.id} />
                          <ConfirmButton
                            message={`Remove ${a.user.name ?? "this user"} from ${job.number}?`}
                            className="text-xs font-medium text-brand-600 hover:underline"
                          >
                            Remove
                          </ConfirmButton>
                        </form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {writer && editable && (
            <form
              action={assignCrew}
              className="grid gap-3 border-t border-ink-100 bg-ink-50/50 p-5 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input type="hidden" name="jobId" value={job.id} />
              <div className="lg:col-span-2">
                <label className="label" htmlFor="crew-userId">
                  Crew member
                </label>
                {crewOptions.length === 0 ? (
                  <p className="text-sm text-ink-400">No eligible users available.</p>
                ) : (
                  <select id="crew-userId" name="userId" required className="input" defaultValue="">
                    <option value="" disabled>
                      Select user…
                    </option>
                    {crewOptions.map(({ user, conflicts }) => (
                      <option key={user.id} value={user.id}>
                        {user.name ?? user.email} ({ROLE_LABELS[user.role as Role] ?? user.role})
                        {conflicts.length > 0 ? " ⚠ double-booked" : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="label" htmlFor="crew-roleOnJob">
                  Role on job
                </label>
                <input
                  id="crew-roleOnJob"
                  name="roleOnJob"
                  className="input"
                  defaultValue="Operator"
                />
              </div>
              <div>
                <label className="label" htmlFor="crew-fromDate">
                  From
                </label>
                <input
                  id="crew-fromDate"
                  name="fromDate"
                  type="date"
                  className="input"
                  defaultValue={dateInputValue(job.scheduledStart)}
                />
              </div>
              <div>
                <label className="label" htmlFor="crew-toDate">
                  To
                </label>
                <input
                  id="crew-toDate"
                  name="toDate"
                  type="date"
                  className="input"
                  defaultValue={dateInputValue(job.scheduledEnd)}
                />
              </div>
              <div className="self-end">
                <button type="submit" className="btn-secondary w-full" disabled={crewOptions.length === 0}>
                  Assign crew
                </button>
              </div>
              {doubleBooked.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700 sm:col-span-2 lg:col-span-6">
                  {doubleBooked.map(({ user, conflicts }) => (
                    <p key={user.id}>
                      <span className="font-semibold">{user.name ?? user.email}</span> is
                      already assigned to {conflicts.join("; ")} in this window.
                    </p>
                  ))}
                </div>
              )}
            </form>
          )}
        </section>

        {/* Equipment */}
        <section className="card">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
              Equipment
            </h2>
            <span className="text-xs text-ink-400">
              {job.equipment.length} unit{job.equipment.length === 1 ? "" : "s"}
            </span>
          </div>

          {job.equipment.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-400">No equipment assigned yet.</p>
          ) : (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Certification</th>
                  <th>From</th>
                  <th>To</th>
                  {writer && editable && <th />}
                </tr>
              </thead>
              <tbody>
                {job.equipment.map((e) => {
                  const cert = certWarning(e.equipment.certificationExpiry);
                  return (
                    <tr key={e.id}>
                      <td className="font-medium text-ink-900">{e.equipment.assetCode}</td>
                      <td>{e.equipment.name}</td>
                      <td>{e.equipment.category}</td>
                      <td>
                        <StatusBadge status={e.equipment.status} />
                      </td>
                      <td>
                        {cert ? (
                          <span
                            className={clsx(
                              "text-xs font-medium",
                              cert.level === "expired" ? "text-red-600" : "text-amber-600"
                            )}
                          >
                            {cert.message}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-500">
                            {fmtDate(e.equipment.certificationExpiry)}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(e.fromDate)}</td>
                      <td className="whitespace-nowrap">{fmtDate(e.toDate)}</td>
                      {writer && editable && (
                        <td className="text-right">
                          <form action={removeEquipment}>
                            <input type="hidden" name="jobEquipmentId" value={e.id} />
                            <ConfirmButton
                              message={`Remove ${e.equipment.assetCode} from ${job.number}?`}
                              className="text-xs font-medium text-brand-600 hover:underline"
                            >
                              Remove
                            </ConfirmButton>
                          </form>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {writer && editable && (
            <form action={assignEquipment} className="space-y-3 border-t border-ink-100 bg-ink-50/50 p-5">
              <input type="hidden" name="jobId" value={job.id} />
              <p className="label mb-0">Assign equipment</p>
              {equipmentOptions.length === 0 ? (
                <p className="text-sm text-ink-400">
                  Every unit in the register is already on this job.
                </p>
              ) : (
                <>
                  <div className="max-h-72 divide-y divide-ink-100 overflow-y-auto rounded-md border border-ink-200 bg-white">
                    {equipmentOptions.map(({ unit, blocked, cert, availability }) => (
                      <label
                        key={unit.id}
                        className={clsx(
                          "flex items-start gap-3 px-3 py-2",
                          blocked
                            ? "cursor-not-allowed bg-ink-50/60 opacity-70"
                            : "cursor-pointer hover:bg-ink-50"
                        )}
                      >
                        <input
                          type="radio"
                          name="equipmentId"
                          value={unit.id}
                          disabled={!!blocked}
                          required={!blocked}
                          className="mt-1"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-semibold text-ink-900">{unit.assetCode}</span>
                            <span className="text-ink-600">{unit.name}</span>
                            <span className="text-xs text-ink-400">{unit.category}</span>
                            <StatusBadge status={unit.status} />
                          </span>
                          {blocked ? (
                            <span className="mt-0.5 block text-xs font-medium text-red-600">
                              Blocked — {blocked}
                            </span>
                          ) : (
                            <>
                              <span
                                className={clsx(
                                  "mt-0.5 block text-xs",
                                  availability === "Available"
                                    ? "text-emerald-600"
                                    : "text-ink-500"
                                )}
                              >
                                {availability}
                              </span>
                              {cert && (
                                <span className="block text-xs font-medium text-amber-600">
                                  {cert.message}
                                </span>
                              )}
                            </>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <label className="label" htmlFor="eq-fromDate">
                        From
                      </label>
                      <input
                        id="eq-fromDate"
                        name="fromDate"
                        type="date"
                        className="input"
                        defaultValue={dateInputValue(job.scheduledStart)}
                      />
                    </div>
                    <div>
                      <label className="label" htmlFor="eq-toDate">
                        To
                      </label>
                      <input
                        id="eq-toDate"
                        name="toDate"
                        type="date"
                        className="input"
                        defaultValue={dateInputValue(job.scheduledEnd)}
                      />
                    </div>
                    <button type="submit" className="btn-secondary">
                      Assign equipment
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </section>

        {/* Field tickets + invoices */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                Field tickets
              </h2>
              <Link
                href={`/tickets/new?jobId=${job.id}`}
                className="text-sm font-medium text-brand-600 hover:underline"
              >
                New field ticket
              </Link>
            </div>
            {job.tickets.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-400">No field tickets yet.</p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Number</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="text-right">Value (net)</th>
                  </tr>
                </thead>
                <tbody>
                  {job.tickets.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link
                          href={`/tickets/${t.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {t.number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(t.ticketDate)}</td>
                      <td>
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="text-right font-medium">
                        {money(documentTotals(t.lines, 0).subtotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="card">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-3">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                Invoices
              </h2>
              <span className="text-xs text-ink-400">
                {job.invoices.length} invoice{job.invoices.length === 1 ? "" : "s"}
              </span>
            </div>
            {job.invoices.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-400">No invoices for this job yet.</p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Number</th>
                    <th>Issue date</th>
                    <th>Status</th>
                    <th className="text-right">Value (net)</th>
                  </tr>
                </thead>
                <tbody>
                  {job.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {inv.number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">{fmtDate(inv.issueDate)}</td>
                      <td>
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="text-right font-medium">
                        {money(documentTotals(inv.lines, 0).subtotal, inv.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

/**
 * Shared inputs for the add/edit phase forms. The phase name is a preset
 * select (PHASE_TYPES) with a free-text fallback: pick "Custom…" and type a
 * name. The server action uses the select when set, otherwise the text field.
 */
function PhaseFields({
  idPrefix,
  defaults,
}: {
  idPrefix: string;
  defaults: { name: string; start: string; end: string; crewSize: number; notes: string };
}) {
  const isPreset = (PHASE_TYPES as readonly string[]).includes(defaults.name);
  return (
    <>
      <div>
        <label className="label" htmlFor={`${idPrefix}-type`}>
          Phase *
        </label>
        <select
          id={`${idPrefix}-type`}
          name="phaseType"
          className="input"
          defaultValue={isPreset ? defaults.name : ""}
        >
          <option value="">Custom…</option>
          {PHASE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-custom`}>
          Custom name
        </label>
        <input
          id={`${idPrefix}-custom`}
          name="customName"
          className="input"
          placeholder="If Custom… selected"
          defaultValue={isPreset ? "" : defaults.name}
        />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-start`}>
          Start *
        </label>
        <input
          id={`${idPrefix}-start`}
          name="startDate"
          type="date"
          required
          className="input"
          defaultValue={defaults.start}
        />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-end`}>
          End (incl.) *
        </label>
        <input
          id={`${idPrefix}-end`}
          name="endDate"
          type="date"
          required
          className="input"
          defaultValue={defaults.end}
        />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-crew`}>
          Crew size
        </label>
        <input
          id={`${idPrefix}-crew`}
          name="crewSize"
          type="number"
          min={0}
          max={50}
          className="input"
          defaultValue={defaults.crewSize}
        />
      </div>
      <div className="sm:col-span-2 lg:col-span-6">
        <label className="label" htmlFor={`${idPrefix}-notes`}>
          Notes
        </label>
        <input
          id={`${idPrefix}-notes`}
          name="notes"
          className="input"
          placeholder="e.g. night shift cover, client witness required…"
          defaultValue={defaults.notes}
        />
      </div>
    </>
  );
}

function Field({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink-800">{value}</dd>
    </div>
  );
}
