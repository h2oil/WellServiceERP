import { AlertTriangle, Lock, Printer } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { documentTotals, lineTotal } from "@/lib/pricing";
import { canApprove, canWrite, requireUser } from "@/lib/rbac";

import { approveTicket, deleteTicket, rejectTicket, submitTicket, updateWorkSummary } from "../actions";
import {
  LINE_EDITABLE_STATUSES,
  READING_EDITABLE_STATUSES,
  READING_NUMERIC_FIELDS,
  SIGNABLE_STATUSES,
  statusIn,
  SUBMITTABLE_STATUSES,
  TICKET_APPROVED,
  TICKET_DRAFT,
  TICKET_INVOICED,
  TICKET_REJECTED,
  TICKET_SUBMITTED,
} from "../shared";
import { LineItemsEditor } from "./line-items-editor";
import { ReadingsGrid } from "./readings-grid";
import { SignaturePad } from "./signature-pad";

export const metadata = { title: "Field Ticket" };

export default async function TicketPage({ params }: { params: { id: string } }) {
  const session = await requireUser();

  const ticket = await prisma.ticket.findUnique({
    where: { id: params.id },
    include: {
      job: { include: { customer: true, well: true } },
      lines: { orderBy: { sortOrder: "asc" } },
      testReadings: { orderBy: { recordedAt: "asc" } },
      createdBy: { select: { name: true, email: true } },
      approvedBy: { select: { name: true, email: true } },
      invoiceLines: {
        select: { invoice: { select: { id: true, number: true } } },
        take: 1,
      },
    },
  });
  if (!ticket) notFound();

  const role = session.user.role;
  const writable = canWrite(role, "tickets");
  const approver = canApprove(role);

  const linesEditable = writable && statusIn(ticket.status, LINE_EDITABLE_STATUSES);
  const readingsEditable = writable && statusIn(ticket.status, READING_EDITABLE_STATUSES);
  const signable = writable && statusIn(ticket.status, SIGNABLE_STATUSES);

  const currency = ticket.job.customer.currency;
  const totals = documentTotals(ticket.lines, 0);
  const invoice = ticket.invoiceLines[0]?.invoice;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {ticket.number}
            <StatusBadge status={ticket.status} />
          </span>
        }
        subtitle={`Daily work ticket — ${fmtDate(ticket.ticketDate)}`}
        actions={
          <>
            <Link href={`/tickets/${ticket.id}/print`} className="btn-secondary">
              <Printer className="h-4 w-4" />
              Print
            </Link>
            {writable && ticket.status === TICKET_DRAFT && (
              <form action={deleteTicket.bind(null, ticket.id)}>
                <ConfirmButton message="Delete this draft ticket? Lines and readings will be lost. This cannot be undone.">
                  Delete draft
                </ConfirmButton>
              </form>
            )}
          </>
        }
      />

      {ticket.status === TICKET_INVOICED && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-violet-200 bg-violet-50 p-3 text-sm text-violet-800">
          <Lock className="h-4 w-4 shrink-0" />
          <p>
            Invoiced — see invoice{" "}
            {invoice ? (
              <Link href={`/invoices/${invoice.id}`} className="font-semibold underline">
                {invoice.number}
              </Link>
            ) : (
              <span className="text-violet-600">(invoice not found)</span>
            )}
            . This ticket is locked.
          </p>
        </div>
      )}

      {ticket.status === TICKET_REJECTED && ticket.rejectionReason && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <span className="font-semibold">Rejected:</span> {ticket.rejectionReason}
          </p>
        </div>
      )}

      {/* Header cards */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <Detail label="Job">
              <Link
                href={`/dispatch/${ticket.job.id}`}
                className="font-medium text-brand-600 hover:underline"
              >
                {ticket.job.number}
              </Link>
              <p className="text-xs text-ink-400">{ticket.job.title}</p>
            </Detail>
            <Detail label="Customer">{ticket.job.customer.name}</Detail>
            <Detail label="Well">
              {ticket.job.well
                ? `${ticket.job.well.name}${ticket.job.well.field ? ` (${ticket.job.well.field})` : ""}`
                : "—"}
            </Detail>
            <Detail label="Service">{ticket.job.serviceType}</Detail>
            <Detail label="PO number">{ticket.job.poNumber ?? "—"}</Detail>
            <Detail label="Location">{ticket.job.location ?? "—"}</Detail>
            <Detail label="Created by">
              {ticket.createdBy.name ?? ticket.createdBy.email}
            </Detail>
            <Detail label="Approved by">
              {ticket.approvedBy
                ? `${ticket.approvedBy.name ?? ticket.approvedBy.email} · ${fmtDateTime(ticket.approvedAt)}`
                : "—"}
            </Detail>
            <Detail label="Ticket date">{fmtDate(ticket.ticketDate)}</Detail>
          </dl>
        </div>
        <div className="card flex flex-col justify-center gap-1 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
            Ticket value (ex. tax)
          </p>
          <p className="text-3xl font-bold text-ink-900">{money(totals.total, currency)}</p>
          <p className="text-xs text-ink-400">
            {ticket.lines.length} line item{ticket.lines.length === 1 ? "" : "s"} ·{" "}
            {ticket.testReadings.length} reading{ticket.testReadings.length === 1 ? "" : "s"} ·{" "}
            {currency}
          </p>
        </div>
      </div>

      {/* Workflow */}
      {writable && (
        <section className="card mb-6 p-4">
          <h2 className="mb-2 text-sm font-semibold text-ink-900">Workflow</h2>
          {statusIn(ticket.status, SUBMITTABLE_STATUSES) && (
            <div className="flex flex-wrap items-center gap-3">
              <form action={submitTicket.bind(null, ticket.id)}>
                <button type="submit" className="btn-primary">
                  Submit for approval
                </button>
              </form>
              <p className="text-xs text-ink-400">
                Submitting locks line items until the ticket is approved or rejected.
              </p>
            </div>
          )}
          {ticket.status === TICKET_SUBMITTED &&
            (approver ? (
              <div className="flex flex-wrap items-start gap-3">
                <form action={approveTicket.bind(null, ticket.id)}>
                  <button type="submit" className="btn-primary">
                    Approve ticket
                  </button>
                </form>
                <details className="min-w-[16rem]">
                  <summary className="btn-danger cursor-pointer list-none select-none">
                    Reject…
                  </summary>
                  <form action={rejectTicket.bind(null, ticket.id)} className="mt-3 space-y-2">
                    <label className="label" htmlFor="reason">
                      Rejection reason
                    </label>
                    <textarea
                      id="reason"
                      name="reason"
                      rows={3}
                      required
                      minLength={3}
                      className="input"
                      placeholder="What needs to be corrected?"
                    />
                    <button type="submit" className="btn-danger">
                      Confirm rejection
                    </button>
                  </form>
                </details>
              </div>
            ) : (
              <p className="text-sm text-ink-500">
                Awaiting approval by an operations manager or administrator.
              </p>
            ))}
          {ticket.status === TICKET_APPROVED && (
            <p className="text-sm text-ink-500">
              Approved — this ticket is locked and ready for invoicing.
            </p>
          )}
          {ticket.status === TICKET_INVOICED && (
            <p className="text-sm text-ink-500">Invoiced — this ticket is fully locked.</p>
          )}
        </section>
      )}

      {/* Work summary */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-ink-900">Work summary</h2>
        {linesEditable ? (
          <form action={updateWorkSummary.bind(null, ticket.id)} className="card space-y-2 p-4">
            <textarea
              name="workSummary"
              rows={4}
              className="input"
              placeholder="Work performed during the shift…"
              defaultValue={ticket.workSummary ?? ""}
            />
            <div className="flex justify-end">
              <button type="submit" className="btn-secondary">
                Save summary
              </button>
            </div>
          </form>
        ) : (
          <div className="card p-4">
            <p className="whitespace-pre-wrap text-sm text-ink-700">
              {ticket.workSummary || <span className="text-ink-400">No work summary.</span>}
            </p>
          </div>
        )}
      </section>

      {/* Line items */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-ink-900">Line items</h2>
        {linesEditable ? (
          <LineItemsEditor
            ticketId={ticket.id}
            currency={currency}
            initialLines={ticket.lines.map((line) => ({
              catalogItemId: line.catalogItemId,
              description: line.description,
              quantity: line.quantity,
              unit: line.unit,
              unitPrice: line.unitPrice,
              discountPct: line.discountPct,
            }))}
          />
        ) : (
          <StaticLines
            lines={ticket.lines}
            currency={currency}
            subtotal={totals.subtotal}
          />
        )}
      </section>

      {/* Well test readings */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-ink-900">Well test readings</h2>
        {readingsEditable ? (
          <ReadingsGrid
            ticketId={ticket.id}
            initialReadings={ticket.testReadings.map((r) => ({
              recordedAt: r.recordedAt.toISOString(),
              chokeSize: r.chokeSize,
              whp: r.whp,
              wht: r.wht,
              sepPressure: r.sepPressure,
              sepTemp: r.sepTemp,
              oilRate: r.oilRate,
              gasRate: r.gasRate,
              waterRate: r.waterRate,
              gor: r.gor,
              bsw: r.bsw,
              sandRate: r.sandRate,
              h2s: r.h2s,
              co2: r.co2,
              notes: r.notes,
            }))}
          />
        ) : (
          <StaticReadings readings={ticket.testReadings} />
        )}
      </section>

      {/* Customer sign-off */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold text-ink-900">Customer sign-off</h2>
        {signable ? (
          <SignaturePad
            ticketId={ticket.id}
            initialSignedByName={ticket.signedByName ?? ""}
            initialCustomerRepName={ticket.customerRepName ?? ""}
            signatureDataUrl={ticket.signatureDataUrl}
            signedAt={ticket.signedAt ? ticket.signedAt.toISOString() : null}
          />
        ) : (
          <div className="card p-4">
            {ticket.signatureDataUrl ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ticket.signatureDataUrl}
                  alt="Customer signature"
                  className="h-24 w-auto max-w-full rounded-md border border-ink-200 bg-white"
                />
                <div className="text-sm text-ink-600">
                  <p className="font-medium text-ink-900">{ticket.signedByName ?? "—"}</p>
                  {ticket.customerRepName && (
                    <p className="text-xs text-ink-500">Rep: {ticket.customerRepName}</p>
                  )}
                  <p className="text-xs text-ink-400">{fmtDateTime(ticket.signedAt)}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-ink-400">No signature captured.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink-900">{children}</dd>
    </div>
  );
}

function StaticLines({
  lines,
  currency,
  subtotal,
}: {
  lines: {
    id: string;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    discountPct: number;
  }[];
  currency: string;
  subtotal: number;
}) {
  if (lines.length === 0) {
    return <EmptyState title="No line items" hint="This ticket has no billable lines." />;
  }
  return (
    <div className="card overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th>Description</th>
            <th className="text-right">Qty</th>
            <th>Unit</th>
            <th className="text-right">Unit price</th>
            <th className="text-right">Disc %</th>
            <th className="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.id}>
              <td>{line.description}</td>
              <td className="text-right">{line.quantity}</td>
              <td>{line.unit}</td>
              <td className="whitespace-nowrap text-right">{money(line.unitPrice, currency)}</td>
              <td className="text-right">{line.discountPct ? `${line.discountPct}%` : "—"}</td>
              <td className="whitespace-nowrap text-right font-medium">
                {money(lineTotal(line), currency)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5} className="px-4 py-2.5 text-right text-sm font-semibold text-ink-500">
              Subtotal (ex. tax)
            </td>
            <td className="whitespace-nowrap px-4 py-2.5 text-right text-sm font-bold text-ink-900">
              {money(subtotal, currency)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function StaticReadings({
  readings,
}: {
  readings: ({ id: string; recordedAt: Date; notes: string | null } & Record<
    (typeof READING_NUMERIC_FIELDS)[number]["key"],
    number | null
  >)[];
}) {
  if (readings.length === 0) {
    return (
      <EmptyState title="No well test readings" hint="No readings were recorded on this ticket." />
    );
  }
  return (
    <div className="card overflow-x-auto">
      <table className="table-base whitespace-nowrap">
        <thead>
          <tr>
            <th>Time</th>
            {READING_NUMERIC_FIELDS.map((f) => (
              <th key={f.key} className="text-right">
                {f.label}
              </th>
            ))}
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {readings.map((r) => (
            <tr key={r.id}>
              <td>{fmtDateTime(r.recordedAt)}</td>
              {READING_NUMERIC_FIELDS.map((f) => (
                <td key={f.key} className="text-right">
                  {r[f.key] ?? "—"}
                </td>
              ))}
              <td className="max-w-[16rem] truncate" title={r.notes ?? undefined}>
                {r.notes ?? "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
