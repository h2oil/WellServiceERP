import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatusBadge } from "@/components/status-badge";
import { CUSTOMER_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtStatus, money } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

import {
  firstParam,
  invoiceTotal,
  OUTSTANDING_INVOICE_STATUSES,
  type SearchParams,
} from "./helpers";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireUser();
  const writable = canWrite(session.user.role, "customers");

  const q = firstParam(searchParams.q)?.trim() || undefined;
  const statusParam = firstParam(searchParams.status);
  const statusFilter = CUSTOMER_STATUSES.find((s) => s === statusParam);

  const customers = await prisma.customer.findMany({
    where: {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(q ? { OR: [{ name: { contains: q } }, { code: { contains: q } }] } : {}),
    },
    include: {
      _count: { select: { wells: true, contacts: true } },
      invoices: {
        where: { status: { in: OUTSTANDING_INVOICE_STATUSES } },
        select: {
          taxTreatment: true,
          taxRatePct: true,
          lines: { select: { quantity: true, unitPrice: true, discountPct: true } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  const chipHref = (status?: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    const qs = params.toString();
    return qs ? `/customers?${qs}` : "/customers";
  };

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Operators, contacts, wells and commercial terms"
        actions={
          writable && (
            <Link href="/customers/new" className="btn-primary">
              <Plus className="h-4 w-4" />
              New customer
            </Link>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search name or code…" />
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChip href={chipHref()} label="All" active={!statusFilter} />
          {CUSTOMER_STATUSES.map((s) => (
            <FilterChip
              key={s}
              href={chipHref(s)}
              label={fmtStatus(s)}
              active={statusFilter === s}
            />
          ))}
        </div>
      </div>

      {customers.length === 0 ? (
        <EmptyState
          title={q || statusFilter ? "No customers match your filters" : "No customers yet"}
          hint={
            q || statusFilter
              ? "Try a different search term or clear the status filter."
              : "Create your first customer to start quoting and dispatching jobs."
          }
          action={
            writable &&
            !q &&
            !statusFilter && (
              <Link href="/customers/new" className="btn-primary">
                <Plus className="h-4 w-4" />
                New customer
              </Link>
            )
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Status</th>
                <th>Country</th>
                <th>Currency</th>
                <th>Terms</th>
                <th className="text-right">Wells</th>
                <th className="text-right">Contacts</th>
                <th className="text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const outstanding = round2(
                  c.invoices.reduce((sum, inv) => sum + invoiceTotal(inv), 0)
                );
                return (
                  <tr key={c.id}>
                    <td className="font-mono text-xs font-semibold text-ink-600">
                      <Link href={`/customers/${c.id}`} className="hover:text-brand-600">
                        {c.code}
                      </Link>
                    </td>
                    <td>
                      <Link
                        href={`/customers/${c.id}`}
                        className="font-medium text-ink-900 hover:text-brand-600"
                      >
                        {c.name}
                      </Link>
                    </td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="text-ink-500">{c.country ?? "—"}</td>
                    <td className="text-ink-500">{c.currency}</td>
                    <td className="text-ink-500">{c.paymentTermsDays} days</td>
                    <td className="text-right text-ink-500">{c._count.wells}</td>
                    <td className="text-right text-ink-500">{c._count.contacts}</td>
                    <td
                      className={clsx(
                        "text-right font-medium",
                        outstanding > 0 ? "text-ink-900" : "text-ink-400"
                      )}
                    >
                      {money(outstanding, c.currency)}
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

function FilterChip({ href, label, active }: { href: string; label: string; active: boolean }) {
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
