import type { Prisma } from "@prisma/client";
import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatusBadge } from "@/components/status-badge";
import { QUOTE_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtStatus, money } from "@/lib/format";
import { documentTotals } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

export const metadata = { title: "Quotes" };

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string };
}) {
  const session = await requireUser();
  const writer = canWrite(session.user.role, "quotes");

  const q = (searchParams.q ?? "").trim();
  const status = QUOTE_STATUSES.find((s) => s === searchParams.status);

  const searchWhere: Prisma.QuoteWhereInput = q
    ? {
        OR: [
          { number: { contains: q } },
          { title: { contains: q } },
          { customer: { is: { name: { contains: q } } } },
        ],
      }
    : {};
  const where: Prisma.QuoteWhereInput = status
    ? { ...searchWhere, status }
    : searchWhere;

  const [quotes, grouped] = await Promise.all([
    prisma.quote.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { id: true, name: true } },
        well: { select: { name: true } },
        createdBy: { select: { name: true, email: true } },
        lines: { select: { quantity: true, unitPrice: true, discountPct: true } },
      },
    }),
    // Chip counts respect the search but not the active status filter.
    prisma.quote.groupBy({
      by: ["status"],
      _count: { _all: true },
      where: searchWhere,
    }),
  ]);

  const counts = new Map(grouped.map((g) => [g.status, g._count._all]));
  const totalCount = grouped.reduce((sum, g) => sum + g._count._all, 0);

  function chipHref(chipStatus?: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (chipStatus) params.set("status", chipStatus);
    const qs = params.toString();
    return qs ? `/quotes?${qs}` : "/quotes";
  }

  return (
    <>
      <PageHeader
        title="Quotes"
        subtitle="Pipeline from draft to converted job"
        actions={
          writer && (
            <Link href="/quotes/new" className="btn-primary">
              <Plus className="h-4 w-4" />
              New quote
            </Link>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <FilterChip href={chipHref()} label="All" count={totalCount} active={!status} />
        {QUOTE_STATUSES.map((s) => (
          <FilterChip
            key={s}
            href={chipHref(s)}
            label={fmtStatus(s)}
            count={counts.get(s) ?? 0}
            active={status === s}
          />
        ))}
        <div className="ml-auto">
          <SearchInput placeholder="Search number, title, customer…" />
        </div>
      </div>

      {quotes.length === 0 ? (
        <EmptyState
          title="No quotes found"
          hint={
            q || status
              ? "Try clearing the search or status filter."
              : "Create your first quote to start the pipeline."
          }
          action={
            writer && !q && !status ? (
              <Link href="/quotes/new" className="btn-primary">
                <Plus className="h-4 w-4" />
                New quote
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Number</th>
                <th>Title</th>
                <th>Customer</th>
                <th>Well</th>
                <th>Status</th>
                <th>Valid until</th>
                <th className="text-right">Total</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => {
                const totals = documentTotals(quote.lines, quote.taxRatePct);
                return (
                  <tr key={quote.id}>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/quotes/${quote.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {quote.number}
                      </Link>
                      {quote.revision > 1 && (
                        <span className="ml-1.5 text-xs text-ink-400">
                          Rev {quote.revision}
                        </span>
                      )}
                    </td>
                    <td className="max-w-[16rem]">
                      <Link
                        href={`/quotes/${quote.id}`}
                        className="block truncate text-ink-700 hover:underline"
                        title={quote.title}
                      >
                        {quote.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/customers/${quote.customer.id}`}
                        className="text-ink-700 hover:underline"
                      >
                        {quote.customer.name}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-ink-500">
                      {quote.well?.name ?? "—"}
                    </td>
                    <td>
                      <StatusBadge status={quote.status} />
                    </td>
                    <td className="whitespace-nowrap text-ink-500">
                      {fmtDate(quote.validUntil)}
                    </td>
                    <td className="whitespace-nowrap text-right font-medium tabular-nums">
                      {money(totals.total, quote.currency)}
                    </td>
                    <td className="whitespace-nowrap text-ink-500">
                      <span className="block text-ink-700">
                        {quote.createdBy.name ?? quote.createdBy.email}
                      </span>
                      <span className="text-xs">{fmtDate(quote.createdAt)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function FilterChip({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-ink-900 bg-ink-900 text-white"
          : "border-ink-300 bg-white text-ink-600 hover:bg-ink-50"
      )}
    >
      {label}
      <span
        className={clsx(
          "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
          active ? "bg-white/20 text-white" : "bg-ink-100 text-ink-500"
        )}
      >
        {count}
      </span>
    </Link>
  );
}
