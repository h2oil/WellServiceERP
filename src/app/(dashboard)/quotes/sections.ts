// Shared (server + client) helpers for the Quotes module. Keep this file free of
// runtime imports that cannot run in the browser (e.g. Prisma).

import type { ResolvedPrice } from "@/lib/pricing";

/** Canonical line grouping sections for quote documents (see docs/MODULES.md §3). */
export const QUOTE_SECTIONS = [
  "Mobilization",
  "Equipment",
  "Personnel",
  "Services",
  "Consumables",
  "Disbursements",
  "Other",
] as const;
export type QuoteSection = (typeof QUOTE_SECTIONS)[number];

const OTHER_SECTION: QuoteSection = QUOTE_SECTIONS[QUOTE_SECTIONS.length - 1];

/** Default section for a line added from the catalog, by catalog category. */
const CATEGORY_SECTIONS: Record<string, QuoteSection> = {
  SERVICE: "Services",
  EQUIPMENT: "Equipment",
  PERSONNEL: "Personnel",
  CONSUMABLE: "Consumables",
  DISBURSEMENT: "Disbursements",
};

export function sectionForCategory(category: string): string {
  return CATEGORY_SECTIONS[category] ?? OTHER_SECTION;
}

/** Catalog item with its customer-resolved price, returned by getCatalogForQuote. */
export type CatalogPick = ResolvedPrice & {
  category: string;
  description: string | null;
};

export const PRICE_SOURCE_LABELS: Record<ResolvedPrice["source"], string> = {
  CUSTOMER_PRICE_BOOK: "Customer book",
  DEFAULT_PRICE_BOOK: "Default book",
  CATALOG_DEFAULT: "List price",
};

/**
 * Client-safe mirror of `lineTotal` from src/lib/pricing.ts (which cannot be
 * imported into client components because it pulls in Prisma).
 */
export function lineAmount(line: {
  quantity: number;
  unitPrice: number;
  discountPct: number;
}): number {
  const raw = line.quantity * line.unitPrice * (1 - line.discountPct / 100);
  return Math.round((raw + Number.EPSILON) * 100) / 100;
}

/** Groups lines by section in canonical section order (unknown sections last). */
export function groupLinesBySection<T extends { section: string | null }>(
  lines: T[]
): { section: string; lines: T[] }[] {
  const order = new Map<string, number>(QUOTE_SECTIONS.map((s, i) => [s, i]));
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    const key = line.section?.trim() || OTHER_SECTION;
    const bucket = groups.get(key);
    if (bucket) bucket.push(line);
    else groups.set(key, [line]);
  }
  return Array.from(groups.entries())
    .sort(
      (a, b) =>
        (order.get(a[0]) ?? QUOTE_SECTIONS.length) -
          (order.get(b[0]) ?? QUOTE_SECTIONS.length) || a[0].localeCompare(b[0])
    )
    .map(([section, sectionLines]) => ({ section, lines: sectionLines }));
}
