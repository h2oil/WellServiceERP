import clsx from "clsx";
import { Printer, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { PAYMENT_METHODS, TAX_TREATMENT_LABELS, UNITS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { dateInputValue, fmtDate, fmtStatus, money } from "@/lib/format";
import { lineTotal } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

import {
  addInvoiceLine,
  addPayment,
  deleteDraftInvoice,
  deletePayment,
  issueInvoice,
  updateInvoiceRefs,
  voidInvoice,
} from "../actions";
import { computeInvoice, invoiceDisplayStatus, taxLineLabel } from "../invoice-utils";
import { LineRowEditor } from "./line-row-editor";

export const metadata = { title: "Invoice" };

export default async function InvoiceDetailPage({ params }: { params: { id: string } }) {
  const session = await requireUser();
  const writable = canWrite(session.user.role, "invoices");

  const invoice = await prisma.invoice.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      job: { select: { id: true, number: true, title: true } },
      createdBy: { select: { name: true, email: true } },
      lines: {
        include: { ticket: { select: { id: true, number: true } } },
        orderBy: { sortOrder: "asc" },
      },
      payments: { orderBy: { paidAt: "asc" } },
    },
  });
  if (!invoice) notFound();

  const now = new Date();
  const displayStatus = invoiceDisplayStatus(invoice, now);
  const { subtotal, tax, total, paid, balance } = computeInvoice(
    invoice.lines,
    invoice.taxRatePct,
    invoice.payments
  );

  const isDraft = invoice.status === "DRAFT";
  const canEditLines = isDraft && writable;
  const canVoid = writable && invoice.status !== "PAID" && invoice.status !== "VOID";
  const canPay = writable && !isDraft && invoice.status !== "VOID";
  const pastDue =
    !!invoice.dueDate &&
    new Date(invoice.dueDate) < now &&
    invoice.status !== "PAID" &&
    invoice.status !== "VOID";

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {invoice.number}
            <StatusBadge status={displayStatus} />
          </span>
        }
        subtitle={
          <span>
            <Link
              href={`/customers/${invoice.customer.id}`}
              className="font-medium text-ink-700 hover:text-brand-600 hover:underline"
            >
              {invoice.customer.name}
            </Link>
            {invoice.job && (
              <>
                {" · "}
                <Link
                  href={`/dispatch/${invoice.job.id}`}
                  className="hover:text-brand-600 hover:underline"
                >
                  {invoice.job.number} — {invoice.job.title}
                </Link>
              </>
            )}
          </span>
        }
        actions={
          <>
            <Link href={`/invoices/${invoice.id}/print`} className="btn-secondary">
              <Printer className="h-4 w-4" />
              Print
            </Link>
            {writable && isDraft && invoice.lines.length > 0 && (
              <form action={issueInvoice}>
                <input type="hidden" name="id" value={invoice.id} />
                <button type="submit" className="btn-primary">
                  <Send className="h-4 w-4" />
                  Issue invoice
                </button>
              </form>
            )}
            {canVoid && (
              <form action={voidInvoice}>
                <input type="hidden" name="id" value={invoice.id} />
                <ConfirmButton message="Void this invoice? Note: source field tickets stay INVOICED — nothing is un-invoiced automatically.">
                  Void
                </ConfirmButton>
              </form>
            )}
            {writable && isDraft && (
              <form action={deleteDraftInvoice}>
                <input type="hidden" name="id" value={invoice.id} />
                <ConfirmButton message="Delete this draft invoice? Its ticket-sourced lines will revert those field tickets back to APPROVED.">
                  <Trash2 className="h-4 w-4" />
                  Delete draft
                </ConfirmButton>
              </form>
            )}
          </>
        }
      />

      {invoice.status === "VOID" && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          This invoice is void. Its source field tickets remain Invoiced — re-invoice them by
          reverting ticket statuses manually if needed.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Lines */}
          <section className="card">
            <div className="border-b border-ink-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink-900">Lines</h2>
            </div>
            {invoice.lines.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-400">
                No lines yet{canEditLines ? " — add one below" : ""}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Description</th>
                      <th>Qty</th>
                      <th>Unit</th>
                      <th>Unit price</th>
                      <th>Disc</th>
                      <th className="text-right">Amount</th>
                      {canEditLines && <th className="text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.lines.map((line) =>
                      canEditLines ? (
                        <LineRowEditor
                          key={line.id}
                          line={{
                            id: line.id,
                            description: line.description,
                            quantity: line.quantity,
                            unit: line.unit,
                            unitPrice: line.unitPrice,
                            discountPct: line.discountPct,
                          }}
                          ticket={line.ticket}
                          currency={invoice.currency}
                        />
                      ) : (
                        <tr key={line.id}>
                          <td>
                            <span className="text-ink-900">{line.description}</span>
                            {line.ticket && (
                              <Link
                                href={`/tickets/${line.ticket.id}`}
                                className="ml-2 inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20 hover:bg-violet-100"
                              >
                                {line.ticket.number}
                              </Link>
                            )}
                          </td>
                          <td className="text-ink-700">{line.quantity}</td>
                          <td className="text-ink-500">{line.unit}</td>
                          <td className="whitespace-nowrap text-ink-700">
                            {money(line.unitPrice, invoice.currency)}
                          </td>
                          <td className="text-ink-500">
                            {line.discountPct ? `${line.discountPct}%` : "—"}
                          </td>
                          <td className="whitespace-nowrap text-right font-medium">
                            {money(lineTotal(line), invoice.currency)}
                          </td>
                        </tr>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {canEditLines && (
              <form
                action={addInvoiceLine}
                className="flex flex-wrap items-end gap-3 border-t border-ink-100 px-5 py-4"
              >
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <div className="min-w-[200px] flex-1">
                  <label className="label">Description</label>
                  <input
                    name="description"
                    className="input"
                    placeholder="Free-text line…"
                    required
                  />
                </div>
                <div>
                  <label className="label">Qty</label>
                  <input
                    name="quantity"
                    type="number"
                    step="any"
                    min="0.01"
                    defaultValue="1"
                    className="input w-20"
                    required
                  />
                </div>
                <div>
                  <label className="label">Unit</label>
                  <select name="unit" className="input w-24" defaultValue="day">
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Unit price</label>
                  <input
                    name="unitPrice"
                    type="number"
                    step="0.01"
                    defaultValue="0"
                    className="input w-28"
                    required
                  />
                </div>
                <div>
                  <label className="label">Disc %</label>
                  <input
                    name="discountPct"
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    defaultValue="0"
                    className="input w-20"
                  />
                </div>
                <button type="submit" className="btn-secondary">
                  Add line
                </button>
              </form>
            )}
          </section>

          {/* Payments */}
          <section className="card">
            <div className="border-b border-ink-100 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-ink-900">Payments</h2>
            </div>
            {invoice.payments.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-ink-400">
                {isDraft
                  ? "Issue the invoice before recording payments."
                  : "No payments recorded yet."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="text-right">Amount</th>
                      <th>Method</th>
                      <th>Reference</th>
                      {writable && <th className="text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="whitespace-nowrap text-ink-700">
                          {fmtDate(payment.paidAt)}
                        </td>
                        <td className="whitespace-nowrap text-right font-medium">
                          {money(payment.amount, invoice.currency)}
                        </td>
                        <td className="text-ink-500">{fmtStatus(payment.method)}</td>
                        <td className="text-ink-500">{payment.reference ?? "—"}</td>
                        {writable && (
                          <td className="text-right">
                            <form action={deletePayment} className="inline-block">
                              <input type="hidden" name="paymentId" value={payment.id} />
                              <ConfirmButton
                                message="Delete this payment? The invoice status will be recomputed."
                                className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </ConfirmButton>
                            </form>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {canPay && (
              <form
                action={addPayment}
                className="flex flex-wrap items-end gap-3 border-t border-ink-100 px-5 py-4"
              >
                <input type="hidden" name="invoiceId" value={invoice.id} />
                <div>
                  <label className="label">Date</label>
                  <input
                    name="paidAt"
                    type="date"
                    defaultValue={dateInputValue(now)}
                    className="input w-40"
                    required
                  />
                </div>
                <div>
                  <label className="label">Amount ({invoice.currency})</label>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    defaultValue={balance > 0 ? balance.toFixed(2) : undefined}
                    className="input w-32"
                    required
                  />
                </div>
                <div>
                  <label className="label">Method</label>
                  <select name="method" className="input w-40" defaultValue="BANK_TRANSFER">
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {fmtStatus(m)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-[160px] flex-1">
                  <label className="label">Reference</label>
                  <input name="reference" className="input" placeholder="Remittance ref…" />
                </div>
                <button type="submit" className="btn-primary">
                  Record payment
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Right rail */}
        <div className="space-y-6">
          {/* Totals */}
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink-900">Totals</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-500">Subtotal</dt>
                <dd className="font-medium text-ink-900">{money(subtotal, invoice.currency)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-ink-500">
                  {taxLineLabel(invoice.taxTreatment, invoice.taxRatePct)}
                </dt>
                <dd className="font-medium text-ink-900">{money(tax, invoice.currency)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-ink-100 pt-2">
                <dt className="font-semibold text-ink-900">Total</dt>
                <dd className="text-base font-bold text-ink-900">
                  {money(total, invoice.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-500">Amount paid</dt>
                <dd className="font-medium text-emerald-600">{money(paid, invoice.currency)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-ink-100 pt-2">
                <dt className="font-semibold text-ink-900">Balance due</dt>
                <dd
                  className={clsx(
                    "text-base font-bold",
                    pastDue && balance > 0 ? "text-red-600" : "text-ink-900"
                  )}
                >
                  {money(balance, invoice.currency)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Details */}
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink-900">Details</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <DetailRow label="Issue date" value={fmtDate(invoice.issueDate)} />
              <DetailRow
                label="Due date"
                value={
                  <span className={pastDue ? "font-medium text-red-600" : undefined}>
                    {fmtDate(invoice.dueDate)}
                  </span>
                }
              />
              <DetailRow label="Currency" value={invoice.currency} />
              <DetailRow
                label="Tax treatment"
                value={
                  TAX_TREATMENT_LABELS[
                    invoice.taxTreatment as keyof typeof TAX_TREATMENT_LABELS
                  ] ?? invoice.taxTreatment
                }
              />
              <DetailRow
                label="Payment terms"
                value={`${invoice.customer.paymentTermsDays} days`}
              />
              {!(isDraft && writable) && (
                <>
                  <DetailRow label="PO number" value={invoice.poNumber ?? "—"} />
                  <DetailRow label="AFE number" value={invoice.afeNumber ?? "—"} />
                </>
              )}
              <DetailRow
                label="Created by"
                value={invoice.createdBy.name ?? invoice.createdBy.email ?? "—"}
              />
              <DetailRow label="Created" value={fmtDate(invoice.createdAt)} />
            </dl>

            {isDraft && writable && (
              <form action={updateInvoiceRefs} className="mt-4 space-y-3 border-t border-ink-100 pt-4">
                <input type="hidden" name="id" value={invoice.id} />
                <div>
                  <label className="label">PO number</label>
                  <input
                    name="poNumber"
                    className="input"
                    defaultValue={invoice.poNumber ?? ""}
                    placeholder="Customer PO…"
                  />
                </div>
                <div>
                  <label className="label">AFE number</label>
                  <input
                    name="afeNumber"
                    className="input"
                    defaultValue={invoice.afeNumber ?? ""}
                    placeholder="AFE / cost code…"
                  />
                </div>
                <button type="submit" className="btn-secondary">
                  Save references
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-medium text-ink-900">{value}</dd>
    </div>
  );
}
