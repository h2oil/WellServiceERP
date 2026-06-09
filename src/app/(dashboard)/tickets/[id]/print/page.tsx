import { ArrowLeft, Droplets } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusBadge } from "@/components/status-badge";
import { COMPANY } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { documentTotals, lineTotal } from "@/lib/pricing";

import { READING_NUMERIC_FIELDS } from "../../shared";
import { PrintButton } from "./print-button";

export const metadata = { title: "Print Field Ticket" };

export default async function TicketPrintPage({ params }: { params: { id: string } }) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: params.id },
    include: {
      job: { include: { customer: true, well: true } },
      lines: { orderBy: { sortOrder: "asc" } },
      testReadings: { orderBy: { recordedAt: "asc" } },
      createdBy: { select: { name: true, email: true } },
      approvedBy: { select: { name: true, email: true } },
    },
  });
  if (!ticket) notFound();

  const currency = ticket.job.customer.currency;
  const totals = documentTotals(ticket.lines, 0);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex items-center justify-between gap-2">
        <Link href={`/tickets/${ticket.id}`} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Back to ticket
        </Link>
        <PrintButton />
      </div>

      <div className="card p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Company block + document title */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-200 pb-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Droplets className="h-6 w-6" />
            </div>
            <div className="text-sm text-ink-600">
              <p className="text-base font-bold text-ink-900">{COMPANY.name}</p>
              <p>{COMPANY.tagline}</p>
              <p>{COMPANY.address}</p>
              <p>
                {COMPANY.email} · {COMPANY.website}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-500">
              Field Ticket
            </p>
            <p className="text-xl font-bold text-ink-900">{ticket.number}</p>
            <p className="text-sm text-ink-600">{fmtDate(ticket.ticketDate)}</p>
            <div className="mt-1">
              <StatusBadge status={ticket.status} />
            </div>
          </div>
        </div>

        {/* References */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-ink-200 py-6 text-sm sm:grid-cols-4">
          <Ref label="Customer">
            <p className="font-medium text-ink-900">{ticket.job.customer.name}</p>
            {ticket.job.customer.billingAddress && (
              <p className="whitespace-pre-line text-xs text-ink-500">
                {ticket.job.customer.billingAddress}
              </p>
            )}
          </Ref>
          <Ref label="Job">
            <p className="font-medium text-ink-900">{ticket.job.number}</p>
            <p className="text-xs text-ink-500">{ticket.job.title}</p>
          </Ref>
          <Ref label="Well">
            {ticket.job.well ? (
              <>
                <p className="font-medium text-ink-900">{ticket.job.well.name}</p>
                {ticket.job.well.field && (
                  <p className="text-xs text-ink-500">{ticket.job.well.field}</p>
                )}
              </>
            ) : (
              "—"
            )}
          </Ref>
          <Ref label="Service">{ticket.job.serviceType}</Ref>
          <Ref label="Location">{ticket.job.location ?? "—"}</Ref>
          <Ref label="PO number">{ticket.job.poNumber ?? "—"}</Ref>
          <Ref label="AFE number">{ticket.job.afeNumber ?? "—"}</Ref>
          <Ref label="Prepared by">{ticket.createdBy.name ?? ticket.createdBy.email}</Ref>
        </div>

        {/* Work summary */}
        <div className="border-b border-ink-200 py-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Work summary
          </h2>
          <p className="whitespace-pre-wrap text-sm text-ink-800">
            {ticket.workSummary || "—"}
          </p>
        </div>

        {/* Line items */}
        <div className="border-b border-ink-200 py-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Billable items
          </h2>
          {ticket.lines.length === 0 ? (
            <p className="text-sm text-ink-400">No billable line items.</p>
          ) : (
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
                {ticket.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.description}</td>
                    <td className="text-right">{line.quantity}</td>
                    <td>{line.unit}</td>
                    <td className="whitespace-nowrap text-right">
                      {money(line.unitPrice, currency)}
                    </td>
                    <td className="text-right">
                      {line.discountPct ? `${line.discountPct}%` : "—"}
                    </td>
                    <td className="whitespace-nowrap text-right font-medium">
                      {money(lineTotal(line), currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-2.5 text-right text-sm font-semibold text-ink-500"
                  >
                    Total (ex. tax)
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right text-sm font-bold text-ink-900">
                    {money(totals.total, currency)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>

        {/* Well test readings */}
        <div className="border-b border-ink-200 py-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Well test readings
          </h2>
          {ticket.testReadings.length === 0 ? (
            <p className="text-sm text-ink-400">No readings recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base whitespace-nowrap text-xs">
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
                  {ticket.testReadings.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtDateTime(r.recordedAt)}</td>
                      {READING_NUMERIC_FIELDS.map((f) => (
                        <td key={f.key} className="text-right">
                          {r[f.key] ?? "—"}
                        </td>
                      ))}
                      <td>{r.notes ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sign-off */}
        <div className="flex flex-wrap items-end justify-between gap-6 pt-6">
          <div>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">
              Customer sign-off
            </h2>
            {ticket.signatureDataUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ticket.signatureDataUrl}
                  alt="Customer signature"
                  className="h-20 w-auto rounded-md border border-ink-200 bg-white"
                />
                <p className="mt-2 text-sm font-medium text-ink-900">
                  {ticket.signedByName ?? "—"}
                </p>
                {ticket.customerRepName && (
                  <p className="text-xs text-ink-500">
                    Customer representative: {ticket.customerRepName}
                  </p>
                )}
                <p className="text-xs text-ink-400">{fmtDateTime(ticket.signedAt)}</p>
              </>
            ) : (
              <>
                <div className="h-16 w-64 border-b border-ink-400" />
                <p className="mt-1 text-xs text-ink-400">Signature — not yet signed</p>
              </>
            )}
          </div>
          <div className="text-right text-xs text-ink-400">
            {ticket.approvedBy && (
              <p>
                Approved by {ticket.approvedBy.name ?? ticket.approvedBy.email} ·{" "}
                {fmtDateTime(ticket.approvedAt)}
              </p>
            )}
            <p>
              {ticket.number} · printed {fmtDate(new Date())} · {COMPANY.name}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Ref({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</p>
      <div className="mt-0.5 text-sm text-ink-900">{children}</div>
    </div>
  );
}
