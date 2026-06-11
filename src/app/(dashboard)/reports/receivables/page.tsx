import { startOfDay } from "date-fns";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { ExportCsvButton } from "../export-csv-button";
import { diffDays, formatPerCurrency, invoiceBalance } from "../report-utils";

export const metadata = { title: "Receivables aging" };
export const dynamic = "force-dynamic";

const BUCKETS = ["current", "b1_30", "b31_60", "b61_90", "b90_plus"] as const;
type Bucket = (typeof BUCKETS)[number];

const BUCKET_LABELS: Record<Bucket, string> = {
  current: "Current",
  b1_30: "1–30",
  b31_60: "31–60",
  b61_90: "61–90",
  b90_plus: "90+",
};

function bucketFor(daysPastDue: number): Bucket {
  if (daysPastDue <= 0) return "current";
  if (daysPastDue <= 30) return "b1_30";
  if (daysPastDue <= 60) return "b31_60";
  if (daysPastDue <= 90) return "b61_90";
  return "b90_plus";
}

type AgingRow = { customer: string; currency: string; total: number } & Record<Bucket, number>;

export default async function ReceivablesReportPage() {
  const today = startOfDay(new Date());

  const invoices = await prisma.invoice.findMany({
    where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
    include: { lines: true, payments: true, customer: { select: { name: true } } },
    orderBy: { dueDate: "asc" },
  });

  const open = invoices
    .map((inv) => {
      const balance = invoiceBalance(inv);
      const daysPastDue = inv.dueDate ? diffDays(startOfDay(inv.dueDate), today) : 0;
      return { inv, balance, daysPastDue, bucket: bucketFor(daysPastDue) };
    })
    .filter((x) => x.balance > 0);

  // ---- Aging matrix: per (customer, currency) row ----
  const rows = new Map<string, AgingRow>();
  for (const x of open) {
    const key = `${x.inv.customer.name}|${x.inv.currency}`;
    const row =
      rows.get(key) ??
      ({
        customer: x.inv.customer.name,
        currency: x.inv.currency,
        current: 0,
        b1_30: 0,
        b31_60: 0,
        b61_90: 0,
        b90_plus: 0,
        total: 0,
      } satisfies AgingRow);
    row[x.bucket] = round2(row[x.bucket] + x.balance);
    row.total = round2(row.total + x.balance);
    rows.set(key, row);
  }
  const agingRows = Array.from(rows.values()).sort(
    (a, b) => a.customer.localeCompare(b.customer) || a.currency.localeCompare(b.currency)
  );

  // ---- Grand totals per currency ----
  const currencies = Array.from(new Set(agingRows.map((r) => r.currency))).sort();
  const grandRows = currencies.map((currency) => {
    const inCcy = agingRows.filter((r) => r.currency === currency);
    const sum = (bucket: Bucket) => round2(inCcy.reduce((s, r) => s + r[bucket], 0));
    return {
      currency,
      current: sum("current"),
      b1_30: sum("b1_30"),
      b31_60: sum("b31_60"),
      b61_90: sum("b61_90"),
      b90_plus: sum("b90_plus"),
      total: round2(inCcy.reduce((s, r) => s + r.total, 0)),
    };
  });

  const totalOutstanding = new Map<string, number>();
  const totalOverdue = new Map<string, number>();
  for (const r of grandRows) {
    totalOutstanding.set(r.currency, r.total);
    totalOverdue.set(r.currency, round2(r.b1_30 + r.b31_60 + r.b61_90 + r.b90_plus));
  }

  const overdueList = open
    .filter((x) => x.daysPastDue > 0)
    .sort((a, b) => b.daysPastDue - a.daysPastDue);

  return (
    <>
      <PageHeader
        title="Receivables aging"
        subtitle="Outstanding invoice balances (derived totals minus payments), bucketed by days past due"
        actions={
          <Link href="/reports" className="btn-secondary">
            All reports
          </Link>
        }
      />

      {open.length === 0 ? (
        <EmptyState
          title="No outstanding receivables"
          hint="All issued invoices have been settled in full."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Open invoices"
              value={open.length}
              hint="Issued, partially paid or overdue"
            />
            <StatCard
              label="Total outstanding"
              value={<span className="text-lg">{formatPerCurrency(totalOutstanding)}</span>}
              hint="Per currency"
            />
            <StatCard
              label="Overdue"
              value={<span className="text-lg">{formatPerCurrency(totalOverdue)}</span>}
              hint={`${overdueList.length} invoice${overdueList.length === 1 ? "" : "s"} past due`}
              tone={overdueList.length > 0 ? "negative" : "positive"}
            />
          </div>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Aging by customer</h2>
              <ExportCsvButton
                filename="receivables-aging"
                headers={[
                  "Customer",
                  "Currency",
                  ...BUCKETS.map((b) => BUCKET_LABELS[b]),
                  "Total",
                ]}
                rows={agingRows.map((r) => [
                  r.customer,
                  r.currency,
                  ...BUCKETS.map((b) => r[b]),
                  r.total,
                ])}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Currency</th>
                    {BUCKETS.map((b) => (
                      <th key={b} className="text-right">
                        {BUCKET_LABELS[b]}
                      </th>
                    ))}
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {agingRows.map((r) => (
                    <tr key={`${r.customer}|${r.currency}`}>
                      <td className="font-medium text-ink-900">{r.customer}</td>
                      <td>{r.currency}</td>
                      {BUCKETS.map((b) => (
                        <td key={b} className="whitespace-nowrap text-right">
                          <BucketAmount bucket={b} amount={r[b]} currency={r.currency} />
                        </td>
                      ))}
                      <td className="whitespace-nowrap text-right font-semibold text-ink-900">
                        {money(r.total, r.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  {grandRows.map((r) => (
                    <tr key={r.currency} className="bg-ink-50 font-semibold">
                      <td className="px-4 py-2.5 text-xs uppercase tracking-wide text-ink-500">
                        Total {r.currency}
                      </td>
                      <td className="px-4 py-2.5">{r.currency}</td>
                      {BUCKETS.map((b) => (
                        <td key={b} className="whitespace-nowrap px-4 py-2.5 text-right">
                          <BucketAmount bucket={b} amount={r[b]} currency={r.currency} />
                        </td>
                      ))}
                      <td className="whitespace-nowrap px-4 py-2.5 text-right text-ink-900">
                        {money(r.total, r.currency)}
                      </td>
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
          </section>

          <section className="card">
            <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
              Overdue invoices ({overdueList.length})
            </h2>
            {overdueList.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-400">
                Nothing past due. Nice.
              </p>
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Status</th>
                    <th>Due date</th>
                    <th className="text-right">Days overdue</th>
                    <th className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {overdueList.map(({ inv, balance, daysPastDue }) => (
                    <tr key={inv.id}>
                      <td>
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="font-medium text-brand-600 hover:underline"
                        >
                          {inv.number}
                        </Link>
                      </td>
                      <td>{inv.customer.name}</td>
                      <td>
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="text-xs text-ink-500">{fmtDate(inv.dueDate)}</td>
                      <td className="text-right">
                        <span className={daysPastDue > 60 ? "font-semibold text-brand-600" : ""}>
                          {daysPastDue}d
                        </span>
                      </td>
                      <td className="text-right font-medium text-ink-900">
                        {money(balance, inv.currency)}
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

/** Bucket cell — 60+ day buckets render red when non-zero. */
function BucketAmount({
  bucket,
  amount,
  currency,
}: {
  bucket: Bucket;
  amount: number;
  currency: string;
}) {
  if (amount === 0) return <span className="text-ink-300">—</span>;
  const late = bucket === "b61_90" || bucket === "b90_plus";
  return (
    <span className={late ? "font-semibold text-brand-600" : undefined}>
      {money(amount, currency)}
    </span>
  );
}
