import { BarChart3, Filter, HandCoins, Wrench } from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Reports" };

const REPORTS = [
  {
    href: "/reports/revenue",
    title: "Revenue",
    description: "Invoiced revenue by month, customer and service type.",
    icon: BarChart3,
  },
  {
    href: "/reports/pipeline",
    title: "Quote pipeline",
    description: "Quote funnel by status, win rate and open quote ageing.",
    icon: Filter,
  },
  {
    href: "/reports/utilization",
    title: "Equipment utilization",
    description: "Days on job per unit and category over the last 90 days, top earners.",
    icon: Wrench,
  },
  {
    href: "/reports/receivables",
    title: "Receivables aging",
    description: "Outstanding balances per customer in current / 30 / 60 / 90+ buckets.",
    icon: HandCoins,
  },
] as const;

export default function ReportsIndexPage() {
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Operational and financial analysis — all tables exportable to CSV"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          return (
            <Link
              key={report.href}
              href={report.href}
              className="card group flex items-start gap-4 p-5 transition-colors hover:border-brand-300"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-ink-900 group-hover:text-brand-600">
                  {report.title}
                </p>
                <p className="mt-0.5 text-sm text-ink-500">{report.description}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
