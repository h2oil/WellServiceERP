import { format, startOfMonth, subMonths } from "date-fns";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { ExportCsvButton } from "../export-csv-button";
import { docTotal, formatPerCurrency, sumPayments } from "../report-utils";
import { RevenueChart, type RevenueChartPoint } from "./revenue-chart";

export const metadata = { title: "Revenue report" };
export const dynamic = "force-dynamic";

export default async function RevenueReportPage() {
  const now = new Date();

  // All real (non-draft, non-void) invoices; totals derived from lines.
  const invoices = await prisma.invoice.findMany({
    where: { status: { notIn: ["DRAFT", "VOID"] } },
    include: {
      lines: true,
      payments: true,
      customer: { select: { name: true } },
      job: { select: { serviceType: true } },
    },
  });

  const enriched = invoices.map((inv) => {
    const total = docTotal(inv);
    const paid = sumPayments(inv.payments);
    return { inv, total, paid, outstanding: round2(total - paid) };
  });

  // ---- Monthly chart: last 12 months by issueDate, one series per currency ----
  const chartStart = startOfMonth(subMonths(now, 11));
  const inWindow = enriched.filter((x) => x.inv.issueDate && x.inv.issueDate >= chartStart);
  const currencies = Array.from(new Set(inWindow.map((x) => x.inv.currency))).sort();

  const chartData: RevenueChartPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    const monthStart = startOfMonth(subMonths(now, i));
    const key = format(monthStart, "yyyy-MM");
    const point: RevenueChartPoint = { label: format(monthStart, "MMM yy") };
    for (const ccy of currencies) point[ccy] = 0;
    for (const x of inWindow) {
      if (format(x.inv.issueDate!, "yyyy-MM") === key) {
        point[x.inv.currency] = round2(Number(point[x.inv.currency]) + x.total);
      }
    }
    chartData.push(point);
  }

  // ---- Revenue by customer (per-currency rows) ----
  const byCustomer = new Map<
    string,
    { customer: string; currency: string; count: number; total: number; paid: number; outstanding: number }
  >();
  for (const x of enriched) {
    const key = `${x.inv.customer.name}|${x.inv.currency}`;
    const row =
      byCustomer.get(key) ??
      {
        customer: x.inv.customer.name,
        currency: x.inv.currency,
        count: 0,
        total: 0,
        paid: 0,
        outstanding: 0,
      };
    row.count += 1;
    row.total = round2(row.total + x.total);
    row.paid = round2(row.paid + x.paid);
    row.outstanding = round2(row.outstanding + x.outstanding);
    byCustomer.set(key, row);
  }
  const customerRows = Array.from(byCustomer.values()).sort(
    (a, b) => a.customer.localeCompare(b.customer) || a.currency.localeCompare(b.currency)
  );

  // ---- Revenue by service type (via invoice → job.serviceType) ----
  const byService = new Map<
    string,
    { serviceType: string; currency: string; count: number; total: number }
  >();
  for (const x of enriched) {
    const serviceType = x.inv.job?.serviceType ?? "Unassigned";
    const key = `${serviceType}|${x.inv.currency}`;
    const row = byService.get(key) ?? { serviceType, currency: x.inv.currency, count: 0, total: 0 };
    row.count += 1;
    row.total = round2(row.total + x.total);
    byService.set(key, row);
  }
  const serviceRows = Array.from(byService.values()).sort(
    (a, b) => b.total - a.total || a.serviceType.localeCompare(b.serviceType)
  );

  // Headline figures (per currency, derived)
  const grandTotal = new Map<string, number>();
  const grandOutstanding = new Map<string, number>();
  for (const x of enriched) {
    grandTotal.set(x.inv.currency, round2((grandTotal.get(x.inv.currency) ?? 0) + x.total));
    grandOutstanding.set(
      x.inv.currency,
      round2((grandOutstanding.get(x.inv.currency) ?? 0) + x.outstanding)
    );
  }

  return (
    <>
      <PageHeader
        title="Revenue"
        subtitle="Invoiced revenue (issued, paid, partially paid and overdue invoices — drafts and voids excluded)"
        actions={
          <Link href="/reports" className="btn-secondary">
            All reports
          </Link>
        }
      />

      {invoices.length === 0 ? (
        <EmptyState
          title="No invoiced revenue yet"
          hint="Issue your first invoice and it will appear here."
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Invoices" value={invoices.length} hint="Excluding drafts & voids" />
            <StatCard
              label="Total invoiced"
              value={<span className="text-lg">{formatPerCurrency(grandTotal)}</span>}
              hint="Per currency — all time"
            />
            <StatCard
              label="Outstanding"
              value={<span className="text-lg">{formatPerCurrency(grandOutstanding)}</span>}
              hint="Invoiced minus payments"
            />
          </div>

          <section className="card p-4">
            <h2 className="mb-1 text-sm font-semibold text-ink-900">
              Invoiced by month — last 12 months
            </h2>
            <p className="mb-3 text-xs text-ink-400">
              Stacked by invoice currency; amounts are in native currency (not converted).
            </p>
            <RevenueChart data={chartData} currencies={currencies} />
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Revenue by customer</h2>
              <ExportCsvButton
                filename="revenue-by-customer"
                headers={["Customer", "Currency", "Invoices", "Total", "Paid", "Outstanding"]}
                rows={customerRows.map((r) => [
                  r.customer,
                  r.currency,
                  r.count,
                  r.total,
                  r.paid,
                  r.outstanding,
                ])}
              />
            </div>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Currency</th>
                  <th className="text-right">Invoices</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {customerRows.map((r) => (
                  <tr key={`${r.customer}|${r.currency}`}>
                    <td className="font-medium text-ink-900">{r.customer}</td>
                    <td>{r.currency}</td>
                    <td className="text-right">{r.count}</td>
                    <td className="text-right">{money(r.total, r.currency)}</td>
                    <td className="text-right text-emerald-700">{money(r.paid, r.currency)}</td>
                    <td className="text-right">
                      {r.outstanding > 0 ? (
                        <span className="font-medium text-brand-600">
                          {money(r.outstanding, r.currency)}
                        </span>
                      ) : (
                        money(0, r.currency)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-ink-900">Revenue by service type</h2>
              <ExportCsvButton
                filename="revenue-by-service-type"
                headers={["Service type", "Currency", "Invoices", "Total"]}
                rows={serviceRows.map((r) => [r.serviceType, r.currency, r.count, r.total])}
              />
            </div>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Service type</th>
                  <th>Currency</th>
                  <th className="text-right">Invoices</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {serviceRows.map((r) => (
                  <tr key={`${r.serviceType}|${r.currency}`}>
                    <td className="font-medium text-ink-900">{r.serviceType}</td>
                    <td>{r.currency}</td>
                    <td className="text-right">{r.count}</td>
                    <td className="text-right">{money(r.total, r.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </>
  );
}
