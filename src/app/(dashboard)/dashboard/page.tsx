import { addDays, formatDistanceToNow, startOfDay } from "date-fns";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import {
  diffDays,
  docTotal,
  invoiceBalance,
} from "@/app/(dashboard)/reports/report-utils";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const now = new Date();
  const today = startOfDay(now);
  const weekEnd = addDays(today, 7);
  const certWarn60 = addDays(today, 60);
  const certWarn30 = addDays(today, 30);
  const sevenDaysAgo = addDays(now, -7);

  const [
    activeJobsCount,
    sentQuotesCount,
    submittedTickets,
    approvedTickets,
    openInvoices,
    fleetSize,
    availableCount,
    certEquipment,
    weekJobs,
    staleQuotes,
    activity,
  ] = await Promise.all([
    prisma.job.count({ where: { status: { in: ["DISPATCHED", "IN_PROGRESS"] } } }),
    prisma.quote.count({ where: { status: "SENT" } }),
    prisma.ticket.findMany({
      where: { status: "SUBMITTED" },
      include: { job: { select: { number: true, customer: { select: { name: true } } } } },
      orderBy: { ticketDate: "asc" },
    }),
    prisma.ticket.findMany({
      where: { status: "APPROVED" },
      include: {
        lines: true,
        job: { select: { customer: { select: { taxRatePct: true } } } },
      },
    }),
    prisma.invoice.findMany({
      where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
      include: { lines: true, payments: true, customer: { select: { name: true } } },
    }),
    prisma.equipment.count(),
    prisma.equipment.count({ where: { status: "AVAILABLE" } }),
    prisma.equipment.findMany({
      where: { certificationExpiry: { not: null, lte: certWarn60 } },
      select: { id: true, assetCode: true, name: true, certificationExpiry: true },
      orderBy: { certificationExpiry: "asc" },
    }),
    prisma.job.findMany({
      where: {
        status: { notIn: ["CANCELLED", "CLOSED"] },
        scheduledStart: { lte: weekEnd },
        OR: [
          { scheduledEnd: { gte: today } },
          { scheduledEnd: null, scheduledStart: { gte: today } },
        ],
      },
      include: { customer: { select: { name: true } }, well: { select: { name: true } } },
      orderBy: { scheduledStart: "asc" },
    }),
    prisma.quote.findMany({
      where: { status: "SENT", sentAt: { lte: sevenDaysAgo } },
      include: { customer: { select: { name: true } } },
      orderBy: { sentAt: "asc" },
    }),
    prisma.activityLog.findMany({
      take: 12,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    }),
  ]);

  // Unbilled approved ticket value — derived from lines; currencies mixed, so this
  // is an indicative combined figure only.
  const unbilledValue = approvedTickets.reduce(
    (sum, t) => sum + docTotal({ lines: t.lines, taxRatePct: t.job.customer.taxRatePct }),
    0
  );

  const withBalance = openInvoices.map((inv) => ({ inv, balance: invoiceBalance(inv) }));
  const outstandingAr = withBalance.reduce((sum, x) => sum + x.balance, 0);
  const overdueInvoices = withBalance.filter(
    (x) => x.inv.dueDate && x.inv.dueDate < today && x.balance > 0
  );
  const overdueAr = overdueInvoices.reduce((sum, x) => sum + x.balance, 0);

  const certAttention = certEquipment.filter(
    (e) => e.certificationExpiry && e.certificationExpiry <= certWarn30
  );

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Operations overview — ${fmtDate(now)}`}
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Active jobs" value={activeJobsCount} hint="Dispatched or in progress" />
        <StatCard
          label="Quotes awaiting decision"
          value={sentQuotesCount}
          hint="Status: Sent"
          tone={sentQuotesCount > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Tickets pending approval"
          value={submittedTickets.length}
          hint="Submitted, not yet approved"
          tone={submittedTickets.length > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Unbilled approved tickets"
          value={money(unbilledValue)}
          hint="Mixed currencies — ≈ combined"
        />
        <StatCard
          label="Outstanding AR"
          value={money(outstandingAr)}
          hint="Mixed currencies — ≈ combined"
        />
        <StatCard
          label="Overdue AR"
          value={money(overdueAr)}
          hint={`${overdueInvoices.length} invoice${overdueInvoices.length === 1 ? "" : "s"} past due — ≈ combined`}
          tone={overdueAr > 0 ? "negative" : "positive"}
        />
        <StatCard
          label="Equipment available"
          value={`${availableCount} / ${fleetSize}`}
          hint="Available / fleet size"
        />
        <StatCard
          label="Certs expiring ≤ 60 days"
          value={certEquipment.length}
          hint="Including already expired"
          tone={certEquipment.length > 0 ? "warning" : "positive"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* This week */}
          <section className="card">
            <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
              This week — jobs scheduled in the next 7 days
            </h2>
            {weekJobs.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-400">
                Nothing scheduled in the next 7 days.
              </p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Customer</th>
                    <th>Well</th>
                    <th>Dates</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {weekJobs.map((job) => (
                    <tr key={job.id}>
                      <td>
                        <Link
                          href={`/dispatch/${job.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {job.number}
                        </Link>
                        <p className="text-xs text-ink-400">{job.title}</p>
                      </td>
                      <td>{job.customer.name}</td>
                      <td>{job.well?.name ?? "—"}</td>
                      <td className="whitespace-nowrap text-xs text-ink-500">
                        {fmtDate(job.scheduledStart)} → {fmtDate(job.scheduledEnd)}
                      </td>
                      <td>
                        <StatusBadge status={job.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Recent activity */}
          <section className="card">
            <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
              Recent activity
            </h2>
            {activity.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-400">No activity yet.</p>
            ) : (
              <ul className="divide-y divide-ink-100">
                {activity.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink-700">
                        <span className="font-medium text-ink-900">
                          {entry.entityType} {entry.action.toLowerCase().replace(/_/g, " ")}
                        </span>
                        {entry.detail && <span className="text-ink-500"> — {entry.detail}</span>}
                      </p>
                      <p className="text-xs text-ink-400">
                        {entry.user?.name ?? "System"} ·{" "}
                        {formatDistanceToNow(entry.createdAt, { addSuffix: true })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Needs attention */}
        <section className="card h-fit">
          <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
            Needs attention
          </h2>
          {submittedTickets.length === 0 &&
          staleQuotes.length === 0 &&
          overdueInvoices.length === 0 &&
          certAttention.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-400">
              All clear — nothing needs attention.
            </p>
          ) : (
            <div className="divide-y divide-ink-100">
              <AttentionGroup title="Tickets awaiting approval" show={submittedTickets.length > 0}>
                {submittedTickets.map((t) => (
                  <AttentionRow
                    key={t.id}
                    href={`/tickets/${t.id}`}
                    title={t.number}
                    sub={`${t.job.number} · ${t.job.customer.name}`}
                    badge={<StatusBadge status={t.status} />}
                  />
                ))}
              </AttentionGroup>
              <AttentionGroup title="Quotes sent over 7 days ago" show={staleQuotes.length > 0}>
                {staleQuotes.map((q) => (
                  <AttentionRow
                    key={q.id}
                    href={`/quotes/${q.id}`}
                    title={q.number}
                    sub={`${q.customer.name} · sent ${q.sentAt ? diffDays(q.sentAt, now) : "?"}d ago`}
                    badge={<StatusBadge status={q.status} />}
                  />
                ))}
              </AttentionGroup>
              <AttentionGroup title="Overdue invoices" show={overdueInvoices.length > 0}>
                {overdueInvoices.map(({ inv, balance }) => (
                  <AttentionRow
                    key={inv.id}
                    href={`/invoices/${inv.id}`}
                    title={inv.number}
                    sub={`${inv.customer.name} · ${money(balance, inv.currency)} due ${fmtDate(inv.dueDate)}`}
                    badge={<StatusBadge status="OVERDUE" />}
                  />
                ))}
              </AttentionGroup>
              <AttentionGroup title="Certification expired / ≤ 30 days" show={certAttention.length > 0}>
                {certAttention.map((e) => {
                  const expired = e.certificationExpiry! < today;
                  return (
                    <AttentionRow
                      key={e.id}
                      href={`/equipment/${e.id}`}
                      title={e.assetCode}
                      sub={`${e.name} · cert ${expired ? "expired" : "expires"} ${fmtDate(e.certificationExpiry)}`}
                      badge={<StatusBadge status={expired ? "EXPIRED" : "EXPIRING_SOON"} />}
                    />
                  );
                })}
              </AttentionGroup>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function AttentionGroup({
  title,
  show,
  children,
}: {
  title: string;
  show: boolean;
  children: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <div className="px-4 py-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</p>
      <ul className="space-y-2">{children}</ul>
    </div>
  );
}

function AttentionRow({
  href,
  title,
  sub,
  badge,
}: {
  href: string;
  title: string;
  sub: string;
  badge: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <Link href={href} className="text-sm font-medium text-brand-600 hover:underline">
          {title}
        </Link>
        <p className="truncate text-xs text-ink-400">{sub}</p>
      </div>
      <div className="shrink-0">{badge}</div>
    </li>
  );
}
