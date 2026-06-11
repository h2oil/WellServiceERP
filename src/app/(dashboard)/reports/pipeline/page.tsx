import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { QUOTE_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { ExportCsvButton } from "../export-csv-button";
import { addToCurrencyMap, diffDays, docTotal, formatPerCurrency } from "../report-utils";

export const metadata = { title: "Pipeline report" };
export const dynamic = "force-dynamic";

export default async function PipelineReportPage() {
  const now = new Date();

  const quotes = await prisma.quote.findMany({
    include: { lines: true, customer: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });

  const enriched = quotes.map((q) => ({ quote: q, total: docTotal(q) }));

  // ---- Funnel: counts + per-currency value by status ----
  const funnel = QUOTE_STATUSES.map((status) => {
    const inStatus = enriched.filter((x) => x.quote.status === status);
    const value = new Map<string, number>();
    for (const x of inStatus) addToCurrencyMap(value, x.quote.currency, x.total);
    return { status, count: inStatus.length, value };
  });
  const maxCount = Math.max(1, ...funnel.map((f) => f.count));

  // ---- Win rate: won (APPROVED + CONVERTED) vs decided (won + REJECTED) ----
  const won = funnel
    .filter((f) => f.status === "APPROVED" || f.status === "CONVERTED")
    .reduce((s, f) => s + f.count, 0);
  const rejected = funnel.find((f) => f.status === "REJECTED")?.count ?? 0;
  const decided = won + rejected;
  const winRate = decided > 0 ? Math.round((won / decided) * 100) : null;

  // ---- Average days from sentAt to decidedAt ----
  const decisionSpans = quotes
    .filter((q) => q.sentAt && q.decidedAt)
    .map((q) => diffDays(q.sentAt!, q.decidedAt!));
  const avgDecisionDays =
    decisionSpans.length > 0
      ? Math.round((decisionSpans.reduce((s, d) => s + d, 0) / decisionSpans.length) * 10) / 10
      : null;

  // ---- Open quotes (DRAFT / SENT) with age ----
  const openQuotes = enriched
    .filter((x) => x.quote.status === "DRAFT" || x.quote.status === "SENT")
    .map((x) => ({
      ...x,
      ageDays: diffDays(x.quote.sentAt ?? x.quote.createdAt, now),
    }))
    .sort((a, b) => b.ageDays - a.ageDays);

  const openValue = new Map<string, number>();
  for (const x of openQuotes) addToCurrencyMap(openValue, x.quote.currency, x.total);

  return (
    <>
      <PageHeader
        title="Quote pipeline"
        subtitle="Funnel by status, win rate and open quote ageing"
        actions={
          <Link href="/reports" className="btn-secondary">
            All reports
          </Link>
        }
      />

      {quotes.length === 0 ? (
        <EmptyState title="No quotes yet" hint="Create a quote to start building the pipeline." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total quotes" value={quotes.length} hint="All statuses" />
            <StatCard
              label="Win rate"
              value={winRate === null ? "—" : `${winRate}%`}
              hint={`${won} won of ${decided} decided`}
              tone={winRate !== null && winRate >= 50 ? "positive" : "default"}
            />
            <StatCard
              label="Avg days to decision"
              value={avgDecisionDays === null ? "—" : avgDecisionDays}
              hint="Sent → decided"
            />
            <StatCard
              label="Open pipeline value"
              value={<span className="text-lg">{formatPerCurrency(openValue)}</span>}
              hint="Draft + sent, per currency"
            />
          </div>

          <section className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-ink-900">Funnel by status</h2>
            <div className="space-y-3">
              {funnel.map((f) => (
                <div key={f.status} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[140px_1fr_220px] sm:gap-3">
                  <StatusBadge status={f.status} className="justify-self-start" />
                  <div className="h-6 w-full overflow-hidden rounded bg-ink-100">
                    <div
                      className="flex h-full items-center rounded bg-brand-600 px-2 text-xs font-semibold text-white"
                      style={{ width: `${Math.max(f.count > 0 ? 6 : 0, (f.count / maxCount) * 100)}%` }}
                    >
                      {f.count > 0 ? f.count : ""}
                    </div>
                  </div>
                  <p className="text-right text-xs text-ink-500">
                    {f.count === 0 ? "—" : formatPerCurrency(f.value)}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">
                Open quotes ({openQuotes.length})
              </h2>
              <ExportCsvButton
                filename="open-quotes"
                headers={["Number", "Title", "Customer", "Status", "Currency", "Value", "Age (days)"]}
                rows={openQuotes.map((x) => [
                  x.quote.number,
                  x.quote.title,
                  x.quote.customer.name,
                  x.quote.status,
                  x.quote.currency,
                  x.total,
                  x.ageDays,
                ])}
              />
            </div>
            {openQuotes.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-400">
                No open quotes — everything has been decided.
              </p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Quote</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th className="text-right">Value</th>
                    <th>Sent</th>
                    <th className="text-right">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {openQuotes.map(({ quote, total, ageDays }) => (
                    <tr key={quote.id}>
                      <td>
                        <Link
                          href={`/quotes/${quote.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {quote.number}
                        </Link>
                        <p className="max-w-xs truncate text-xs text-ink-400">{quote.title}</p>
                      </td>
                      <td>{quote.customer.name}</td>
                      <td>
                        <StatusBadge status={quote.status} />
                      </td>
                      <td className="text-right">{money(total, quote.currency)}</td>
                      <td className="text-xs text-ink-500">{fmtDate(quote.sentAt)}</td>
                      <td className="text-right">
                        <span className={ageDays > 14 ? "font-medium text-brand-600" : ""}>
                          {ageDays}d
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </>
  );
}
