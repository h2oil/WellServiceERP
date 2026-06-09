import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatusBadge } from "@/components/status-badge";
import { CATALOG_CATEGORIES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtStatus, money } from "@/lib/format";
import { canWrite, requireUser } from "@/lib/rbac";

import { createCatalogItem, toggleCatalogItemActive, updateCatalogItem } from "./actions";
import { CatalogItemForm } from "./catalog-item-form";

export const metadata = { title: "Price Management" };

type SearchParams = {
  tab?: string;
  q?: string;
  category?: string;
  new?: string;
  edit?: string;
};

export default async function PriceBooksPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireUser();
  const canEdit = canWrite(session.user.role, "pricing");
  const tab = searchParams.tab === "catalog" ? "catalog" : "books";

  return (
    <>
      <PageHeader
        title="Price Management"
        subtitle="Service & equipment catalog, global default rates and customer price books"
        actions={
          canEdit ? (
            tab === "books" ? (
              <Link href="/pricebooks/new" className="btn-primary">
                <Plus className="h-4 w-4" /> New price book
              </Link>
            ) : (
              <Link href="/pricebooks?tab=catalog&new=1" className="btn-primary">
                <Plus className="h-4 w-4" /> New item
              </Link>
            )
          ) : undefined
        }
      />

      <div className="mb-6 flex gap-6 border-b border-ink-200">
        <TabLink href="/pricebooks" active={tab === "books"}>
          Price books
        </TabLink>
        <TabLink href="/pricebooks?tab=catalog" active={tab === "catalog"}>
          Catalog
        </TabLink>
      </div>

      {tab === "books" ? (
        <PriceBooksSection />
      ) : (
        <CatalogSection searchParams={searchParams} canEdit={canEdit} />
      )}
    </>
  );
}

function TabLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "-mb-px border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors",
        active
          ? "border-brand-600 text-brand-600"
          : "border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-700"
      )}
    >
      {children}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Price books tab
// ---------------------------------------------------------------------------

async function PriceBooksSection() {
  const books = await prisma.priceBook.findMany({
    include: {
      customer: { select: { id: true, code: true, name: true } },
      _count: { select: { items: true } },
    },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });

  if (books.length === 0) {
    return (
      <EmptyState
        title="No price books yet"
        hint="Create a global default book first, then add customer-specific books for negotiated rates."
        action={
          <Link href="/pricebooks/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New price book
          </Link>
        }
      />
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th>Name</th>
            <th>Customer</th>
            <th>Currency</th>
            <th>Status</th>
            <th>Effective from</th>
            <th className="text-right">Items</th>
          </tr>
        </thead>
        <tbody>
          {books.map((book) => (
            <tr key={book.id}>
              <td>
                <Link
                  href={`/pricebooks/${book.id}`}
                  className="font-medium text-brand-600 hover:underline"
                >
                  {book.name}
                </Link>
              </td>
              <td>
                {book.customer ? (
                  <Link href={`/customers/${book.customer.id}`} className="hover:underline">
                    {book.customer.name}
                  </Link>
                ) : book.isDefault ? (
                  <span className="font-medium text-ink-700">Global default</span>
                ) : (
                  <span className="text-ink-400">Global</span>
                )}
              </td>
              <td>{book.currency}</td>
              <td>
                <StatusBadge status={book.status} />
              </td>
              <td>{fmtDate(book.effectiveFrom)}</td>
              <td className="text-right tabular-nums">{book._count.items}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Catalog tab
// ---------------------------------------------------------------------------

async function CatalogSection({
  searchParams,
  canEdit,
}: {
  searchParams: SearchParams;
  canEdit: boolean;
}) {
  const q = searchParams.q?.trim() ?? "";
  const category = CATALOG_CATEGORIES.find((c) => c === searchParams.category);

  const items = await prisma.catalogItem.findMany({
    where: {
      ...(q
        ? { OR: [{ code: { contains: q } }, { name: { contains: q } }] }
        : {}),
      ...(category ? { category } : {}),
    },
    orderBy: { code: "asc" },
  });

  const editItem =
    canEdit && searchParams.edit
      ? await prisma.catalogItem.findUnique({ where: { id: searchParams.edit } })
      : null;
  const showNewForm = canEdit && searchParams.new === "1";

  const filterHref = (cat?: string) => {
    const params = new URLSearchParams({ tab: "catalog" });
    if (q) params.set("q", q);
    if (cat) params.set("category", cat);
    return `/pricebooks?${params.toString()}`;
  };

  return (
    <>
      {showNewForm && (
        <CatalogItemForm
          action={createCatalogItem}
          title="New catalog item"
          cancelHref="/pricebooks?tab=catalog"
        />
      )}
      {editItem && (
        <CatalogItemForm
          action={updateCatalogItem.bind(null, editItem.id)}
          initial={editItem}
          title={`Edit ${editItem.code}`}
          cancelHref="/pricebooks?tab=catalog"
        />
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search code or name…" />
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip href={filterHref()} active={!category} label="All" />
          {CATALOG_CATEGORIES.map((c) => (
            <CategoryChip
              key={c}
              href={filterHref(c)}
              active={category === c}
              label={fmtStatus(c)}
            />
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No catalog items found"
          hint={
            q || category
              ? "Try clearing the search or category filter."
              : "Add coded services, equipment, personnel, consumables and disbursements."
          }
          action={
            canEdit ? (
              <Link href="/pricebooks?tab=catalog&new=1" className="btn-primary">
                <Plus className="h-4 w-4" /> New item
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Category</th>
                <th>Unit</th>
                <th className="text-right">Default price</th>
                <th>Active</th>
                {canEdit && <th></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className={clsx(!item.isActive && "opacity-60")}>
                  <td className="font-mono text-xs text-ink-600">{item.code}</td>
                  <td>
                    <p className="font-medium text-ink-900">{item.name}</p>
                    {item.description && (
                      <p className="max-w-md truncate text-xs text-ink-400">{item.description}</p>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={item.category} />
                  </td>
                  <td className="text-ink-500">{item.unit}</td>
                  <td className="text-right tabular-nums">{money(item.defaultPrice)}</td>
                  <td>
                    {canEdit ? (
                      <form action={toggleCatalogItemActive.bind(null, item.id)}>
                        <button
                          type="submit"
                          title={item.isActive ? "Click to deactivate" : "Click to activate"}
                          className={clsx(
                            "relative inline-flex h-5 w-9 items-center rounded-full transition-colors",
                            item.isActive ? "bg-emerald-500" : "bg-ink-300"
                          )}
                        >
                          <span
                            className={clsx(
                              "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                              item.isActive ? "translate-x-4" : "translate-x-0.5"
                            )}
                          />
                          <span className="sr-only">
                            {item.isActive ? "Deactivate" : "Activate"} {item.code}
                          </span>
                        </button>
                      </form>
                    ) : (
                      <StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"} />
                    )}
                  </td>
                  {canEdit && (
                    <td className="text-right">
                      <Link
                        href={`/pricebooks?tab=catalog&edit=${item.id}`}
                        className="text-sm font-medium text-brand-600 hover:underline"
                      >
                        Edit
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function CategoryChip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      className={clsx(
        "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
        active
          ? "bg-brand-600 text-white ring-brand-600"
          : "bg-white text-ink-600 ring-ink-300 hover:bg-ink-50"
      )}
    >
      {label}
    </Link>
  );
}
