import { ArrowLeft, Droplets } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { COMPANY, TAX_TREATMENT_LABELS, TAX_TREATMENTS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { documentTotals, lineTotal } from "@/lib/pricing";
import { groupLinesBySection } from "../../sections";
import { PrintButton } from "./print-button";

export const metadata = { title: "Print quote" };

const [STANDARD] = TAX_TREATMENTS;

export default async function QuotePrintPage({ params }: { params: { id: string } }) {
  const quote = await prisma.quote.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      contact: { select: { name: true, jobTitle: true, email: true } },
      well: { select: { name: true, field: true } },
      lines: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!quote) notFound();

  const totals = documentTotals(quote.lines, quote.taxRatePct);
  const groups = groupLinesBySection(quote.lines);
  const taxTreatmentLabel =
    TAX_TREATMENT_LABELS[
      quote.customer.taxTreatment as (typeof TAX_TREATMENTS)[number]
    ] ?? quote.customer.taxTreatment;

  return (
    <div className="mx-auto max-w-4xl">
      {/* Remove the dashboard shell's sidebar offset/padding when printing. */}
      <style>{`@media print { main { margin: 0 !important; padding: 0 !important; } }`}</style>

      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={`/quotes/${quote.id}`} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Back to quote
        </Link>
        <PrintButton />
      </div>

      <div className="card p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Company / document header */}
        <div className="flex items-start justify-between gap-6 border-b-4 border-brand-600 pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Droplets className="h-5 w-5" />
              </div>
              <div>
                <p className="text-lg font-bold leading-tight text-ink-900">
                  {COMPANY.name}
                </p>
                <p className="text-xs text-ink-500">{COMPANY.tagline}</p>
              </div>
            </div>
            <div className="mt-3 text-xs leading-relaxed text-ink-500">
              <p>{COMPANY.address}</p>
              <p>
                {COMPANY.email} · {COMPANY.website}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold uppercase tracking-wide text-ink-900">
              Quotation
            </p>
            <p className="mt-1 text-sm font-semibold text-ink-700">{quote.number}</p>
            <p className="text-xs text-ink-500">Revision {quote.revision}</p>
            <p className="mt-2 text-xs text-ink-500">
              Date: {fmtDate(quote.createdAt)}
            </p>
            <p className="text-xs text-ink-500">
              Valid until: {fmtDate(quote.validUntil)}
            </p>
          </div>
        </div>

        {/* Customer & quote meta */}
        <div className="grid gap-8 py-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Prepared for
            </p>
            <p className="mt-1.5 text-sm font-semibold text-ink-900">
              {quote.customer.name}
            </p>
            {quote.contact && (
              <p className="text-sm text-ink-600">
                Attn: {quote.contact.name}
                {quote.contact.jobTitle ? ` — ${quote.contact.jobTitle}` : ""}
              </p>
            )}
            {quote.customer.billingAddress && (
              <p className="mt-1 whitespace-pre-line text-sm text-ink-600">
                {quote.customer.billingAddress}
              </p>
            )}
            {quote.customer.country && (
              <p className="text-sm text-ink-600">{quote.customer.country}</p>
            )}
            {quote.customer.vatNumber && (
              <p className="mt-1 text-xs text-ink-500">
                VAT: {quote.customer.vatNumber}
              </p>
            )}
          </div>
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Subject
            </p>
            <p className="mt-1.5 font-semibold text-ink-900">{quote.title}</p>
            <dl className="mt-2 space-y-1 text-ink-600">
              {quote.serviceType && (
                <div className="flex gap-2">
                  <dt className="text-ink-400">Service:</dt>
                  <dd>{quote.serviceType}</dd>
                </div>
              )}
              {quote.well && (
                <div className="flex gap-2">
                  <dt className="text-ink-400">Well:</dt>
                  <dd>
                    {quote.well.name}
                    {quote.well.field ? ` (${quote.well.field})` : ""}
                  </dd>
                </div>
              )}
              <div className="flex gap-2">
                <dt className="text-ink-400">Currency:</dt>
                <dd>{quote.currency}</dd>
              </div>
            </dl>
            {quote.description && (
              <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-ink-500">
                {quote.description}
              </p>
            )}
          </div>
        </div>

        {/* Lines grouped by section */}
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-ink-300 text-xs font-semibold uppercase tracking-wide text-ink-500">
              <th className="py-2 pr-3">Description</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2">Unit</th>
              <th className="px-3 py-2 text-right">Unit price</th>
              <th className="px-3 py-2 text-right">Disc</th>
              <th className="py-2 pl-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <SectionPrintRows
                key={group.section}
                section={group.section}
                lines={group.lines}
                currency={quote.currency}
              />
            ))}
            {quote.lines.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-ink-400">
                  No lines on this quotation.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <dl className="w-64 space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Subtotal</dt>
              <dd className="tabular-nums">{money(totals.subtotal, quote.currency)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-ink-500">Tax ({quote.taxRatePct}%)</dt>
              <dd className="tabular-nums">{money(totals.tax, quote.currency)}</dd>
            </div>
            <div className="flex items-center justify-between border-t-2 border-ink-300 pt-1.5 text-base font-bold text-ink-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(totals.total, quote.currency)}</dd>
            </div>
          </dl>
        </div>

        {/* Terms / notes footer */}
        <div className="mt-8 border-t border-ink-200 pt-4 text-xs leading-relaxed text-ink-500">
          <p className="font-semibold uppercase tracking-wide text-ink-400">
            Terms &amp; notes
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
            <li>
              Payment terms: {quote.customer.paymentTermsDays} days from invoice date.
            </li>
            {quote.validUntil && (
              <li>This quotation is valid until {fmtDate(quote.validUntil)}.</li>
            )}
            <li>
              Tax treatment: {taxTreatmentLabel}
              {quote.customer.taxTreatment === STANDARD
                ? ` — tax applied at ${quote.taxRatePct}%.`
                : " — no tax applied to this quotation."}
            </li>
            <li>
              Prices are quoted in {quote.currency}. Equipment and personnel rates apply
              per the units stated above.
            </li>
            {quote.notes && <li className="whitespace-pre-line">{quote.notes}</li>}
          </ul>
          <p className="mt-4">
            {COMPANY.name} · {COMPANY.address} · {COMPANY.email} · {COMPANY.website}
          </p>
        </div>
      </div>
    </div>
  );
}

function SectionPrintRows({
  section,
  lines,
  currency,
}: {
  section: string;
  lines: {
    id: string;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    discountPct: number;
  }[];
  currency: string;
}) {
  return (
    <>
      <tr>
        <td
          colSpan={6}
          className="pb-1 pt-4 text-xs font-bold uppercase tracking-wide text-brand-700"
        >
          {section}
        </td>
      </tr>
      {lines.map((line) => (
        <tr key={line.id} className="border-b border-ink-100">
          <td className="py-1.5 pr-3 text-ink-700">{line.description}</td>
          <td className="px-3 py-1.5 text-right tabular-nums">{line.quantity}</td>
          <td className="px-3 py-1.5 text-ink-500">{line.unit}</td>
          <td className="px-3 py-1.5 text-right tabular-nums">
            {money(line.unitPrice, currency)}
          </td>
          <td className="px-3 py-1.5 text-right tabular-nums text-ink-500">
            {line.discountPct > 0 ? `${line.discountPct}%` : "—"}
          </td>
          <td className="py-1.5 pl-3 text-right tabular-nums">
            {money(lineTotal(line), currency)}
          </td>
        </tr>
      ))}
    </>
  );
}
