// Module-local helpers for the CRM (customers) module.

import type { INVOICE_STATUSES, TAX_TREATMENTS } from "@/lib/constants";
import { documentTotals, round2, type LineLike } from "@/lib/pricing";

type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
type TaxTreatment = (typeof TAX_TREATMENTS)[number];

/** Invoice statuses that count toward a customer's outstanding balance. */
export const OUTSTANDING_INVOICE_STATUSES: InvoiceStatus[] = [
  "ISSUED",
  "PARTIALLY_PAID",
  "OVERDUE",
];

export function isOutstandingInvoiceStatus(status: string): boolean {
  return (OUTSTANDING_INVOICE_STATUSES as readonly string[]).includes(status);
}

// Well enums are constrained on the schema (Well.type / Well.status) but are not
// yet promoted to src/lib/constants.ts, so they live module-locally for now.
export const WELL_TYPES = ["ONSHORE", "OFFSHORE"] as const;
export const WELL_STATUSES = ["ACTIVE", "SUSPENDED", "ABANDONED"] as const;

const STANDARD_TREATMENT: TaxTreatment = "STANDARD";

export type InvoiceForTotal = {
  taxTreatment: string;
  taxRatePct: number;
  lines: LineLike[];
};

/** Invoice grand total — tax only applies under standard VAT treatment. */
export function invoiceTotal(invoice: InvoiceForTotal): number {
  const rate = invoice.taxTreatment === STANDARD_TREATMENT ? invoice.taxRatePct : 0;
  return documentTotals(invoice.lines, rate).total;
}

/** Sum of grand totals across a customer's outstanding (issued/partially paid/overdue) invoices. */
export function outstandingBalance(invoices: (InvoiceForTotal & { status: string })[]): number {
  return round2(
    invoices
      .filter((inv) => isOutstandingInvoiceStatus(inv.status))
      .reduce((sum, inv) => sum + invoiceTotal(inv), 0)
  );
}

/** First value of a searchParams entry (Next 14 plain-object searchParams). */
export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export type SearchParams = { [key: string]: string | string[] | undefined };
