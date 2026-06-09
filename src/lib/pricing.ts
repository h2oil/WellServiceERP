import { prisma } from "@/lib/db";

export type ResolvedPrice = {
  catalogItemId: string;
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  discountPct: number;
  source: "CUSTOMER_PRICE_BOOK" | "DEFAULT_PRICE_BOOK" | "CATALOG_DEFAULT";
};

/**
 * Customer-specific pricing engine.
 * Resolution order for each catalog item:
 *   1. the customer's ACTIVE price book(s)
 *   2. the global default price book
 *   3. the catalog item's default price
 */
export async function resolvePricesForCustomer(
  customerId: string | null
): Promise<Map<string, ResolvedPrice>> {
  const [items, books] = await Promise.all([
    prisma.catalogItem.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.priceBook.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ isDefault: true }, ...(customerId ? [{ customerId }] : [])],
      },
      include: { items: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const customerBooks = books.filter((b) => b.customerId && b.customerId === customerId);
  const defaultBooks = books.filter((b) => b.isDefault);

  const out = new Map<string, ResolvedPrice>();
  for (const item of items) {
    let unitPrice = item.defaultPrice;
    let discountPct = 0;
    let source: ResolvedPrice["source"] = "CATALOG_DEFAULT";

    const fromDefault = defaultBooks
      .flatMap((b) => b.items)
      .find((pi) => pi.catalogItemId === item.id);
    if (fromDefault) {
      unitPrice = fromDefault.unitPrice;
      discountPct = fromDefault.discountPct;
      source = "DEFAULT_PRICE_BOOK";
    }

    const fromCustomer = customerBooks
      .flatMap((b) => b.items)
      .find((pi) => pi.catalogItemId === item.id);
    if (fromCustomer) {
      unitPrice = fromCustomer.unitPrice;
      discountPct = fromCustomer.discountPct;
      source = "CUSTOMER_PRICE_BOOK";
    }

    out.set(item.id, {
      catalogItemId: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      unitPrice,
      discountPct,
      source,
    });
  }
  return out;
}

export type LineLike = {
  quantity: number;
  unitPrice: number;
  discountPct: number;
};

export function lineTotal(line: LineLike): number {
  return round2(line.quantity * line.unitPrice * (1 - line.discountPct / 100));
}

export function documentTotals(lines: LineLike[], taxRatePct: number) {
  const subtotal = round2(lines.reduce((sum, l) => sum + lineTotal(l), 0));
  const tax = round2(subtotal * (taxRatePct / 100));
  return { subtotal, tax, total: round2(subtotal + tax) };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
