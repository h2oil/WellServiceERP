// Pure helpers shared by the invoices module (server-safe, no side effects).

import { money } from "@/lib/format";
import { documentTotals, round2, type LineLike } from "@/lib/pricing";

export type InvoiceStatusFields = {
  status: string;
  dueDate: Date | null;
};

/**
 * Visual status: an ISSUED / PARTIALLY_PAID invoice whose due date has passed
 * is treated as OVERDUE (computed on read — no cron flips the stored status).
 */
export function invoiceDisplayStatus(invoice: InvoiceStatusFields, now = new Date()): string {
  if (
    (invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") &&
    invoice.dueDate &&
    new Date(invoice.dueDate).getTime() < now.getTime()
  ) {
    return "OVERDUE";
  }
  return invoice.status;
}

/** Label for the tax row, worded per UK VAT treatment. */
export function taxLineLabel(taxTreatment: string, taxRatePct: number): string {
  switch (taxTreatment) {
    case "REVERSE_CHARGE":
      return "Reverse charge — VAT accounted by recipient";
    case "OUTSIDE_SCOPE":
      return "Outside scope of UK VAT";
    case "ZERO_RATED":
      return "Zero rated — VAT 0%";
    default:
      return `VAT ${taxRatePct}%`;
  }
}

/** Longer legal-style note shown on the printable invoice. */
export function taxTreatmentNote(taxTreatment: string): string | null {
  switch (taxTreatment) {
    case "REVERSE_CHARGE":
      return "Reverse charge: customer to account for VAT to the relevant tax authority (Article 196, EU VAT Directive / UK reverse charge rules).";
    case "OUTSIDE_SCOPE":
      return "Services supplied outside the scope of UK VAT.";
    case "ZERO_RATED":
      return "Supply zero rated for UK VAT purposes.";
    default:
      return null;
  }
}

export function paymentsTotal(payments: { amount: number }[]): number {
  return round2(payments.reduce((sum, p) => sum + p.amount, 0));
}

export type InvoiceComputed = {
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
};

export function computeInvoice(
  lines: LineLike[],
  taxRatePct: number,
  payments: { amount: number }[]
): InvoiceComputed {
  const { subtotal, tax, total } = documentTotals(lines, taxRatePct);
  const paid = paymentsTotal(payments);
  return { subtotal, tax, total, paid, balance: round2(total - paid) };
}

/** Formats a per-currency sum map, e.g. "$12,400.00 · £3,100.00". */
export function moneyByCurrency(sums: Map<string, number>, emptyCurrency = "USD"): string {
  const entries = Array.from(sums.entries()).filter(([, v]) => v !== 0);
  if (entries.length === 0) return money(0, emptyCurrency);
  return entries.map(([currency, value]) => money(value, currency)).join(" · ");
}

export function addToCurrencyMap(map: Map<string, number>, currency: string, amount: number) {
  map.set(currency, round2((map.get(currency) ?? 0) + amount));
}
