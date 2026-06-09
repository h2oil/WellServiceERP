import clsx from "clsx";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { resolvePricesForCustomer, type ResolvedPrice } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

import { deletePriceBook, setPriceBookStatus, updatePriceBook } from "../actions";
import { AddItemPicker, type PickerOption } from "../add-item-picker";
import { PriceBookForm } from "../price-book-form";
import { PriceGrid, type PriceGridRow } from "../price-grid";

export const metadata = { title: "Price Book" };

export default async function PriceBookDetailPage({ params }: { params: { id: string } }) {
  const session = await requireUser();
  const canEdit = canWrite(session.user.role, "pricing");

  const book = await prisma.priceBook.findUnique({
    where: { id: params.id },
    include: {
      customer: { select: { id: true, code: true, name: true } },
      items: {
        include: { catalogItem: true },
        orderBy: { catalogItem: { code: "asc" } },
      },
      _count: { select: { quotes: true } },
    },
  });
  if (!book) notFound();

  const isCustomerBook = !!book.customerId;

  const [customers, defaultBook, availableItems] = await Promise.all([
    prisma.customer.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { name: "asc" },
    }),
    // Global default book used for the comparison column on customer books.
    isCustomerBook
      ? prisma.priceBook.findFirst({
          where: { isDefault: true, status: "ACTIVE", id: { not: book.id } },
          include: { items: true },
        })
      : null,
    prisma.catalogItem.findMany({
      where: { isActive: true, id: { notIn: book.items.map((i) => i.catalogItemId) } },
      orderBy: { code: "asc" },
    }),
  ]);

  const defaultPriceFor = (catalogItemId: string, catalogDefault: number): number => {
    const inDefault = defaultBook?.items.find((i) => i.catalogItemId === catalogItemId);
    return inDefault ? inDefault.unitPrice : catalogDefault;
  };

  const rows: PriceGridRow[] = book.items.map((line) => ({
    id: line.id,
    code: line.catalogItem.code,
    name: line.catalogItem.name,
    unit: line.catalogItem.unit,
    unitPrice: line.unitPrice,
    discountPct: line.discountPct,
    comparePrice: isCustomerBook
      ? defaultPriceFor(line.catalogItemId, line.catalogItem.defaultPrice)
      : null,
  }));

  const pickerOptions: PickerOption[] = availableItems.map((item) => ({
    id: item.id,
    code: item.code,
    name: item.name,
    unit: item.unit,
    defaultPrice: item.defaultPrice,
  }));

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {book.name}
            <StatusBadge status={book.status} />
            {book.isDefault && (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-600/20">
                Global default
              </span>
            )}
          </span>
        }
        subtitle={
          <span>
            {book.customer ? (
              <>
                Customer book for{" "}
                <Link
                  href={`/customers/${book.customer.id}`}
                  className="font-medium text-brand-600 hover:underline"
                >
                  {book.customer.code} — {book.customer.name}
                </Link>
              </>
            ) : book.isDefault ? (
              "Company-wide default rates"
            ) : (
              "Global book (not the default — never used by price resolution)"
            )}
            {" · "}
            {book.currency}
            {" · Effective from "}
            {fmtDate(book.effectiveFrom)}
            {book._count.quotes > 0 && ` · Referenced by ${book._count.quotes} quote(s)`}
          </span>
        }
        actions={
          canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {book.status === "ACTIVE" ? (
                <form action={setPriceBookStatus.bind(null, book.id, "ARCHIVED")}>
                  <button type="submit" className="btn-secondary">
                    Archive
                  </button>
                </form>
              ) : (
                <form action={setPriceBookStatus.bind(null, book.id, "ACTIVE")}>
                  <button type="submit" className="btn-primary">
                    Activate
                  </button>
                </form>
              )}
              {book._count.quotes === 0 && (
                <form action={deletePriceBook.bind(null, book.id)}>
                  <ConfirmButton message={`Delete price book “${book.name}”? This cannot be undone.`}>
                    Delete
                  </ConfirmButton>
                </form>
              )}
            </div>
          ) : undefined
        }
      />

      {book.notes && <p className="mb-6 max-w-3xl text-sm text-ink-500">{book.notes}</p>}

      <div className="space-y-6">
        {canEdit && (
          <details className="card">
            <summary className="cursor-pointer select-none px-5 py-3 text-sm font-semibold text-ink-700">
              Edit details
            </summary>
            <div className="border-t border-ink-100 p-5">
              <PriceBookForm
                action={updatePriceBook.bind(null, book.id)}
                customers={customers}
                initial={book}
                submitLabel="Save changes"
              />
            </div>
          </details>
        )}

        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">
            Book lines ({book.items.length})
          </h2>
          {rows.length === 0 ? (
            <EmptyState
              title="No items in this book yet"
              hint="Add catalog items below — the unit price pre-fills from the catalog default."
            />
          ) : (
            <PriceGrid
              rows={rows}
              currency={book.currency}
              showCompare={isCustomerBook}
              canEdit={canEdit}
            />
          )}
          {isCustomerBook && rows.length > 0 && (
            <p className="mt-2 text-xs text-ink-400">
              “Global default” shows the active default book’s rate (catalog default if the item
              is not in it). Diff compares this book’s unit price against it.
            </p>
          )}
        </section>

        {canEdit && (
          <section className="card p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-500">
              Add item
            </h2>
            <AddItemPicker bookId={book.id} options={pickerOptions} currency={book.currency} />
          </section>
        )}

        <PricePreview
          book={{
            id: book.id,
            status: book.status,
            isDefault: book.isDefault,
            customerId: book.customerId,
            currency: book.currency,
            customerName: book.customer?.name ?? null,
          }}
          items={book.items.map((line) => ({
            catalogItemId: line.catalogItemId,
            code: line.catalogItem.code,
            name: line.catalogItem.name,
            isActive: line.catalogItem.isActive,
            unitPrice: line.unitPrice,
            discountPct: line.discountPct,
          }))}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Price preview widget — which items resolve from this book vs fall through
// ---------------------------------------------------------------------------

const SOURCE_LABELS: Record<ResolvedPrice["source"], string> = {
  CUSTOMER_PRICE_BOOK: "Customer book",
  DEFAULT_PRICE_BOOK: "Default book",
  CATALOG_DEFAULT: "Catalog default",
};

async function PricePreview({
  book,
  items,
}: {
  book: {
    id: string;
    status: string;
    isDefault: boolean;
    customerId: string | null;
    currency: string;
    customerName: string | null;
  };
  items: {
    catalogItemId: string;
    code: string;
    name: string;
    isActive: boolean;
    unitPrice: number;
    discountPct: number;
  }[];
}) {
  const resolved = await resolvePricesForCustomer(book.customerId);

  // The source this book would supply if it wins resolution.
  const expectedSource: ResolvedPrice["source"] | null = book.customerId
    ? "CUSTOMER_PRICE_BOOK"
    : book.isDefault
      ? "DEFAULT_PRICE_BOOK"
      : null;

  const previews = items.map((item) => {
    const r = resolved.get(item.catalogItemId);
    const fromThisBook =
      !!r &&
      expectedSource !== null &&
      r.source === expectedSource &&
      r.unitPrice === item.unitPrice &&
      r.discountPct === item.discountPct;
    return { ...item, resolved: r ?? null, fromThisBook };
  });
  const winCount = previews.filter((p) => p.fromThisBook).length;

  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-500">
        Price preview
      </h2>
      <p className="mt-1 text-sm text-ink-500">
        How {book.customerName ? `pricing for ${book.customerName}` : "default pricing"} would
        resolve today (customer book → default book → catalog):{" "}
        <span className="font-semibold text-ink-900">
          {winCount} of {previews.length}
        </span>{" "}
        item(s) in this book supply the rate.
      </p>

      {book.status !== "ACTIVE" && (
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700 ring-1 ring-inset ring-amber-600/20">
          This book is {book.status.toLowerCase()} — price resolution ignores it, so every item
          falls through to the next source.
        </p>
      )}
      {book.status === "ACTIVE" && expectedSource === null && (
        <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700 ring-1 ring-inset ring-amber-600/20">
          This is a global book that is not the default — price resolution never reads it. Tick
          “Global default book” in the details to make it the company-wide fallback.
        </p>
      )}

      {previews.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Code</th>
                <th>Item</th>
                <th className="text-right">This book</th>
                <th className="text-right">Resolved rate</th>
                <th>Resolves from</th>
              </tr>
            </thead>
            <tbody>
              {previews.map((p) => (
                <tr key={p.catalogItemId}>
                  <td className="font-mono text-xs text-ink-600">{p.code}</td>
                  <td className="font-medium text-ink-900">{p.name}</td>
                  <td className="text-right tabular-nums">
                    {money(p.unitPrice, book.currency)}
                    {p.discountPct > 0 && (
                      <span className="ml-1 text-xs text-ink-400">−{p.discountPct}%</span>
                    )}
                  </td>
                  <td className="text-right tabular-nums">
                    {p.resolved ? (
                      <>
                        {money(p.resolved.unitPrice, book.currency)}
                        {p.resolved.discountPct > 0 && (
                          <span className="ml-1 text-xs text-ink-400">
                            −{p.resolved.discountPct}%
                          </span>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {!p.resolved ? (
                      <span className="text-xs text-ink-400">
                        Not resolved (item inactive in catalog)
                      </span>
                    ) : (
                      <span
                        className={clsx(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                          p.fromThisBook
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                            : "bg-ink-100 text-ink-600 ring-ink-500/20"
                        )}
                      >
                        {p.fromThisBook
                          ? "This book"
                          : `Falls through — ${SOURCE_LABELS[p.resolved.source]}`}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
