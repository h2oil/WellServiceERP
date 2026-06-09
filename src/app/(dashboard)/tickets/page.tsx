import type { Prisma } from "@prisma/client";
import clsx from "clsx";
import { Plus } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatusBadge } from "@/components/status-badge";
import { TICKET_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtStatus, money } from "@/lib/format";
import { documentTotals } from "@/lib/pricing";

export const metadata = { title: "Field Tickets" };

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string };
}) {
  const q = searchParams.q?.trim() ?? "";
  const status = TICKET_STATUSES.find((s) => s === searchParams.status);

  const searchWhere: Prisma.TicketWhereInput = q
    ? {
        OR: [
          { number: { contains: q } },
          { job: { number: { contains: q } } },
          { job: { customer: { name: { contains: q } } } },
        ],
      }
    : {};

  const [tickets, counts] = await Promise.all([
    prisma.ticket.findMany({
      where: { ...searchWhere, ...(status ? { status } : {}) },
      include: {
        lines: true,
        createdBy: { select: { name: true, email: true } },
        job: {
          select: {
            id: true,
            number: true,
            title: true,
            customer: { select: { name: true, currency: true } },
          },
        },
      },
      orderBy: [{ ticketDate: "desc" }, { number: "desc" }],
    }),
    prisma.ticket.groupBy({
      by: ["status"],
      where: searchWhere,
      _count: { _all: true },
    }),
  ]);

  const countFor = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
  const totalCount = counts.reduce((sum, c) => sum + c._count._all, 0);

  function chipHref(s?: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (s) params.set("status", s);
    const qs = params.toString();
    return qs ? `/tickets?${qs}` : "/tickets";
  }

  const chips: { label: string; value?: (typeof TICKET_STATUSES)[number]; count: number }[] = [
    { label: "All", value: undefined, count: totalCount },
    ...TICKET_STATUSES.map((s) => ({ label: fmtStatus(s), value: s, count: countFor(s) })),
  ];

  return (
    <>
      <PageHeader
        title="Field Tickets"
        subtitle="Daily work tickets with well test data capture"
        actions={
          <Link href="/tickets/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            New ticket
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search number, job, customer…" />
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => {
            const active = chip.value === status;
            return (
              <Link
                key={chip.label}
                href={chipHref(chip.value)}
                className={clsx(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-ink-900 bg-ink-900 text-white"
                    : "border-ink-300 bg-white text-ink-600 hover:bg-ink-50"
                )}
              >
                {chip.label}
                <span className={active ? "text-ink-300" : "text-ink-400"}>{chip.count}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {tickets.length === 0 ? (
        <EmptyState
          title="No field tickets found"
          hint={
            q || status
              ? "Try clearing the search or status filter."
              : "Raise a daily work ticket against a job to capture billable work and well test data."
          }
          action={
            <Link href="/tickets/new" className="btn-primary">
              <Plus className="h-4 w-4" />
              New ticket
            </Link>
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Date</th>
                <th>Job</th>
                <th>Customer</th>
                <th>Status</th>
                <th className="text-right">Value</th>
                <th>Created by</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => {
                const { total } = documentTotals(ticket.lines, 0);
                return (
                  <tr key={ticket.id}>
                    <td>
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {ticket.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{fmtDate(ticket.ticketDate)}</td>
                    <td>
                      <Link
                        href={`/dispatch/${ticket.job.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {ticket.job.number}
                      </Link>
                      <p className="max-w-[16rem] truncate text-xs text-ink-400">
                        {ticket.job.title}
                      </p>
                    </td>
                    <td>{ticket.job.customer.name}</td>
                    <td>
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="whitespace-nowrap text-right font-medium">
                      {money(total, ticket.job.customer.currency)}
                    </td>
                    <td className="text-ink-500">
                      {ticket.createdBy.name ?? ticket.createdBy.email}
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
