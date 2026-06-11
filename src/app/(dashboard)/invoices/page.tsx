import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { INVOICE_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtStatus, money } from "@/lib/format";
import { requireUser } from "@/lib/rbac";

import {
  addToCurrencyMap,
  computeInvoice,
  invoiceDisplayStatus,
  moneyByCurrency,
} from "./invoice-utils";

export const metadata = { title: "Invoices" };

const OUTSTANDING_STATUSES = new Set(["ISSUED", "PARTIALLY_PAID", "OVERDUE"]);

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string };
}) {
  await requireUser();

  const invoices = await prisma.invoice.findMany({
    include: {
      customer: { select: { id: true, name: true, code: true } },
      job: { select: { id: true, number: true, title: true } },
      lines: true,
      payments: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  const enriched = invoices.map((invoice) => ({
    invoice,
    displayStatus: invoiceDisplayStatus(invoice, now),
    ...computeInvoice(invoice.lines, invoice.taxRatePct, invoice.payments),
  }));

  // --- Stats (always computed over the full set, not the filtered view) ----
  const outstanding = new Map<string, number>();
  const overdue = new Map<string, number>();
  const paidThisMonth = new Map<string, number>();
  let draftCount = 0;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  for (const row of enriched) {
    if (row.invoice.status === "DRAFT") draftCount += 1;
    if (OUTSTANDING_STATUSES.has(row.displayStatus)) {
      addToCurrencyMap(outstanding, row.invoice.currency, row.balance);
      if (row.displayStatus === "OVERDUE") {
        addToCurrencyMap(overdue, row.invoice.currency, row.balance);
      }
    }
    if (row.invoice.status !== "VOID") {
      for (const payment of row.invoice.payments) {
        if (new Date(payment.paidAt) >= monthStart) {
          addToCurrencyMap(paidThisMonth, row.invoice.currency, payment.amount);
        }
      }
    }
  }

  // --- Filtering ----------------------------------------------------------
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const statusFilter = (searchParams.status ?? "").toUpperCase();

  const filtered = enriched.filter((row) => {
    if (statusFilter && row.displayStatus !== statusFilter) return false;
    if (!q) return true;
    const haystack = [
      row.invoice.number,
      row.invoice.customer.name,
      row.invoice.customer.code,
      row.invoice.poNumber ?? "",
      row.invoice.afeNumber ?? "",
      row.invoice.job?.number ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  const chipHref = (status?: string) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (searchParams.q) params.set("q", searchParams.q);
    const qs = params.toString();
    return qs ? `/invoices?${qs}` : "/invoices";
  };

  return (
    <>
      <PageHeader
        title="Invoices"
        subtitle="Receivables — generated from approved field tickets"
        actions={
          <Link href="/invoices/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            New invoice
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total outstanding"
          value={moneyByCurrency(outstanding)}
          hint="Issued, partially paid & overdue, net of payments"
        />
        <StatCard
          label="Overdue amount"
          value={moneyByCurrency(overdue)}
          tone="negative"
          hint="Past due date and not paid"
        />
        <StatCard label="Draft invoices" value={draftCount} hint="Not yet issued" />
        <StatCard
          label="Paid this month"
          value={moneyByCurrency(paidThisMonth)}
          tone="positive"
          hint={`Payments received since ${fmtDate(monthStart)}`}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <FilterChip href={chipHref()} active={!statusFilter}>
            All
          </FilterChip>
          {INVOICE_STATUSES.map((status) => (
            <FilterChip
              key={status}
              href={chipHref(status)}
              active={statusFilter === status}
            >
              {fmtStatus(status)}
            </FilterChip>
          ))}
        </div>
        <SearchInput placeholder="Search number, customer, PO…" />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No invoices found"
          hint={
            q || statusFilter
              ? "Try clearing the search or status filter."
              : "Generate your first invoice from approved field tickets."
          }
          action={
            <Link href="/invoices/new" className="btn-primary">
              <Plus className="h-4 w-4" />
              New invoice
            </Link>
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Number</th>
                <th>Customer</th>
                <th>Job</th>
                <th>Issued</th>
                <th>Due</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Balance due</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ invoice, displayStatus, total, balance }) => {
                const pastDue =
                  displayStatus === "OVERDUE" ||
                  (invoice.dueDate &&
                    new Date(invoice.dueDate) < now &&
                    invoice.status !== "PAID" &&
                    invoice.status !== "VOID");
                return (
                  <tr key={invoice.id}>
                    <td>
                      <Link
                        href={`/invoices/${invoice.id}`}
                        className="font-medium text-ink-900 hover:text-brand-600 hover:underline"
                      >
                        {invoice.number}
                      </Link>
                    </td>
                    <td>
                      <span className="text-ink-700">{invoice.customer.name}</span>
                      <span className="ml-1.5 text-xs text-ink-400">
                        {invoice.customer.code}
                      </span>
                    </td>
                    <td className="text-ink-500">{invoice.job?.number ?? "—"}</td>
                    <td className="whitespace-nowrap text-ink-500">
                      {fmtDate(invoice.issueDate)}
                    </td>
                    <td
                      className={clsx(
                        "whitespace-nowrap",
                        pastDue ? "font-medium text-red-600" : "text-ink-500"
                      )}
                    >
                      {fmtDate(invoice.dueDate)}
                    </td>
                    <td>
                      <StatusBadge status={displayStatus} />
                    </td>
                    <td className="whitespace-nowrap text-right font-medium">
                      {money(total, invoice.currency)}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {money(balance, invoice.currency)}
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
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-ink-900 bg-ink-900 text-white"
          : "border-ink-300 bg-white text-ink-600 hover:bg-ink-50"
      )}
    >
      {children}
    </Link>
  );
}
