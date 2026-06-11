// Shared aggregate helpers for the Reports & Dashboards module.
// Totals are never stored — always derived from lines via src/lib/pricing.ts.

import { money } from "@/lib/format";
import { documentTotals, round2, type LineLike } from "@/lib/pricing";

/** Derived grand total (subtotal + tax) for any document with lines. */
export function docTotal(doc: { lines: LineLike[]; taxRatePct: number }): number {
  return documentTotals(doc.lines, doc.taxRatePct).total;
}

export function sumPayments(payments: { amount: number }[]): number {
  return round2(payments.reduce((sum, p) => sum + p.amount, 0));
}

/** Outstanding balance on an invoice = derived total − payments received. */
export function invoiceBalance(inv: {
  lines: LineLike[];
  taxRatePct: number;
  payments: { amount: number }[];
}): number {
  return round2(docTotal(inv) - sumPayments(inv.payments));
}

/** Add an amount into a per-currency accumulator map. */
export function addToCurrencyMap(map: Map<string, number>, currency: string, amount: number) {
  map.set(currency, round2((map.get(currency) ?? 0) + amount));
}

/** Render a per-currency map as "£12,000.00 + $8,400.00". */
export function formatPerCurrency(map: Map<string, number>): string {
  if (map.size === 0) return money(0);
  return Array.from(map.entries())
    .map(([ccy, amt]) => money(amt, ccy))
    .join(" + ");
}

/** Whole days between two dates (UTC-millisecond based, floored). */
export function diffDays(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}
