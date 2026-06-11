import { Droplets } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { COMPANY, TAX_TREATMENT_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { lineTotal } from "@/lib/pricing";
import { requireUser } from "@/lib/rbac";

import { computeInvoice, taxLineLabel, taxTreatmentNote } from "../../invoice-utils";
import { PrintButton } from "./print-button";

export const metadata = { title: "Print Invoice" };

export default async function InvoicePrintPage({ params }: { params: { id: string } }) {
  await requireUser();

  const invoice = await prisma.invoice.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      job: { select: { number: true, title: true, location: true } },
      lines: { orderBy: { sortOrder: "asc" } },
      payments: true,
    },
  });
  if (!invoice) notFound();

  const { subtotal, tax, total, paid, balance } = computeInvoice(
    invoice.lines,
    invoice.taxRatePct,
    invoice.payments
  );
  const note = taxTreatmentNote(invoice.taxTreatment);

  return (
    <>
      {/* The dashboard shell adds a sidebar margin — flatten it for paper. */}
      <style>{`@media print { main { margin: 0 !important; padding: 0 !important; } }`}</style>

      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/invoices/${invoice.id}`} className="btn-secondary">
          Back to invoice
        </Link>
        <PrintButton />
      </div>

      <div className="card mx-auto max-w-4xl bg-white p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Letterhead */}
        <div className="flex items-start justify-between gap-6 border-b-2 border-ink-900 pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Droplets className="h-6 w-6" />
              </div>
              <div>
                <p className="text-lg font-bold leading-tight text-ink-900">{COMPANY.name}</p>
                <p className="text-xs text-ink-500">{COMPANY.tagline}</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-ink-500">
              {COMPANY.address}
              <br />
              {COMPANY.email} · {COMPANY.website}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold uppercase tracking-wide text-ink-900">Invoice</p>
            <p className="mt-1 text-sm font-semibold text-ink-700">{invoice.number}</p>
            {invoice.status === "VOID" && (
              <p className="mt-2 inline-block rounded border-2 border-red-600 px-3 py-1 text-sm font-bold uppercase text-red-600">
                Void
              </p>
            )}
            {invoice.status === "DRAFT" && (
              <p className="mt-2 inline-block rounded border-2 border-ink-400 px-3 py-1 text-sm font-bold uppercase text-ink-400">
                Draft
              </p>
            )}
          </div>
        </div>

        {/* Bill-to + meta */}
        <div className="mt-6 grid grid-cols-2 gap-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">Bill to</p>
            <p className="mt-1.5 text-sm font-semibold text-ink-900">{invoice.customer.name}</p>
            {invoice.customer.billingAddress && (
              <p className="mt-0.5 whitespace-pre-line text-sm leading-5 text-ink-600">
                {invoice.customer.billingAddress}
              </p>
            )}
            {invoice.customer.country && (
              <p className="text-sm text-ink-600">{invoice.customer.country}</p>
            )}
            {invoice.customer.vatNumber && (
              <p className="mt-1 text-sm text-ink-600">VAT No: {invoice.customer.vatNumber}</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 self-start text-sm">
            <Meta label="Invoice no." value={invoice.number} />
            <Meta label="Issue date" value={fmtDate(invoice.issueDate)} />
            <Meta label="Due date" value={fmtDate(invoice.dueDate)} />
            <Meta label="Currency" value={invoice.currency} />
            {invoice.poNumber && <Meta label="PO number" value={invoice.poNumber} />}
            {invoice.afeNumber && <Meta label="AFE number" value={invoice.afeNumber} />}
            {invoice.job && <Meta label="Job" value={invoice.job.number} />}
            <Meta
              label="Terms"
              value={`${invoice.customer.paymentTermsDays} days`}
            />
          </dl>
        </div>

        {/* Lines */}
        <table className="mt-8 w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-ink-300 text-xs uppercase tracking-wide text-ink-500">
              <th className="py-2 pr-3 font-semibold">Description</th>
              <th className="py-2 pr-3 text-right font-semibold">Qty</th>
              <th className="py-2 pr-3 font-semibold">Unit</th>
              <th className="py-2 pr-3 text-right font-semibold">Unit price</th>
              <th className="py-2 pr-3 text-right font-semibold">Disc</th>
              <th className="py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((line) => (
              <tr key={line.id} className="border-b border-ink-100 align-top">
                <td className="py-2 pr-3 text-ink-800">{line.description}</td>
                <td className="py-2 pr-3 text-right text-ink-600">{line.quantity}</td>
                <td className="py-2 pr-3 text-ink-600">{line.unit}</td>
                <td className="whitespace-nowrap py-2 pr-3 text-right text-ink-600">
                  {money(line.unitPrice, invoice.currency)}
                </td>
                <td className="py-2 pr-3 text-right text-ink-600">
                  {line.discountPct ? `${line.discountPct}%` : "—"}
                </td>
                <td className="whitespace-nowrap py-2 text-right font-medium text-ink-900">
                  {money(lineTotal(line), invoice.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-6 flex justify-end">
          <dl className="w-72 space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Subtotal</dt>
              <dd className="font-medium text-ink-900">{money(subtotal, invoice.currency)}</dd>
            </div>
            <div className="flex items-center justify-between gap-6">
              <dt className="text-ink-500">
                {taxLineLabel(invoice.taxTreatment, invoice.taxRatePct)}
              </dt>
              <dd className="font-medium text-ink-900">{money(tax, invoice.currency)}</dd>
            </div>
            <div className="flex items-center justify-between border-t-2 border-ink-900 pt-1.5">
              <dt className="font-bold text-ink-900">Total due</dt>
              <dd className="text-base font-bold text-ink-900">
                {money(total, invoice.currency)}
              </dd>
            </div>
            {paid > 0 && (
              <>
                <div className="flex items-center justify-between">
                  <dt className="text-ink-500">Amount paid</dt>
                  <dd className="font-medium text-ink-900">
                    {money(paid, invoice.currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-t border-ink-300 pt-1.5">
                  <dt className="font-bold text-ink-900">Balance due</dt>
                  <dd className="font-bold text-ink-900">{money(balance, invoice.currency)}</dd>
                </div>
              </>
            )}
          </dl>
        </div>

        {/* Tax + terms notes */}
        <div className="mt-8 space-y-1.5 text-xs text-ink-500">
          <p>
            Tax treatment:{" "}
            {TAX_TREATMENT_LABELS[invoice.taxTreatment as keyof typeof TAX_TREATMENT_LABELS] ??
              invoice.taxTreatment}
            {note ? ` — ${note}` : "."}
          </p>
          <p>
            Payment terms: {invoice.customer.paymentTermsDays} days from invoice date
            {invoice.dueDate ? ` — payment due by ${fmtDate(invoice.dueDate)}` : ""}. Please quote
            invoice number {invoice.number} with your remittance.
          </p>
        </div>

        {/* Bank details placeholder */}
        <div className="mt-6 rounded-md border border-dashed border-ink-300 bg-ink-50 p-4 text-xs leading-5 text-ink-600">
          <p className="font-semibold uppercase tracking-wide text-ink-500">
            Payment / bank details
          </p>
          <p className="mt-1">
            Account name: {COMPANY.name} Ltd · Bank: [Bank name] · Sort code: 00-00-00 · Account
            no: 00000000
            <br />
            IBAN: GB00 XXXX 0000 0000 0000 00 · BIC/SWIFT: XXXXGB00
          </p>
        </div>

        {/* Footer */}
        <p className="mt-8 border-t border-ink-200 pt-4 text-center text-[11px] text-ink-400">
          {COMPANY.name} Ltd — Registered in England &amp; Wales · {COMPANY.address} ·{" "}
          {COMPANY.email} · {COMPANY.website}
        </p>
      </div>
    </>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right font-medium text-ink-900">{value}</dd>
    </>
  );
}
