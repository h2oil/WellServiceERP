import clsx from "clsx";
import Link from "next/link";
import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { TAX_TREATMENT_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { lineTotal, round2 } from "@/lib/pricing";
import { requireUser } from "@/lib/rbac";

import { createBlankInvoice, generateInvoice } from "../actions";
import { taxLineLabel } from "../invoice-utils";

export const metadata = { title: "New Invoice" };

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: { customerId?: string; jobId?: string };
}) {
  await requireUser();

  // ?jobId= prefill from dispatch without a customer: derive the customer.
  if (searchParams.jobId && !searchParams.customerId) {
    const job = await prisma.job.findUnique({
      where: { id: searchParams.jobId },
      select: { customerId: true },
    });
    if (job) {
      redirect(`/invoices/new?customerId=${job.customerId}&jobId=${searchParams.jobId}`);
    }
  }

  const customers = await prisma.customer.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      currency: true,
      taxTreatment: true,
      taxRatePct: true,
      paymentTermsDays: true,
    },
  });

  const customer = searchParams.customerId
    ? customers.find((c) => c.id === searchParams.customerId) ?? null
    : null;

  const tickets = customer
    ? await prisma.ticket.findMany({
        where: { status: "APPROVED", job: { customerId: customer.id } },
        include: {
          lines: true,
          job: { select: { id: true, number: true, title: true, status: true } },
        },
        orderBy: [{ ticketDate: "asc" }, { number: "asc" }],
      })
    : [];

  // Distinct jobs across all approved tickets (for the optional job filter).
  const jobOptions = Array.from(new Map(tickets.map((t) => [t.job.id, t.job])).values());
  const jobFilter = searchParams.jobId ?? "";
  const visibleTickets = jobFilter ? tickets.filter((t) => t.job.id === jobFilter) : tickets;

  // Group visible tickets by job.
  const groups = new Map<string, { job: (typeof tickets)[number]["job"]; rows: typeof tickets }>();
  for (const ticket of visibleTickets) {
    const group = groups.get(ticket.job.id) ?? { job: ticket.job, rows: [] };
    group.rows.push(ticket);
    groups.set(ticket.job.id, group);
  }

  const ticketValue = (t: (typeof tickets)[number]) =>
    round2(t.lines.reduce((sum, l) => sum + lineTotal(l), 0));
  const visibleValue = round2(visibleTickets.reduce((sum, t) => sum + ticketValue(t), 0));

  const jobChipHref = (jobId?: string) =>
    jobId
      ? `/invoices/new?customerId=${customer?.id}&jobId=${jobId}`
      : `/invoices/new?customerId=${customer?.id}`;

  return (
    <>
      <PageHeader
        title="New invoice"
        subtitle="Generate an invoice from approved field tickets, or start a blank manual invoice"
        actions={
          <Link href="/invoices" className="btn-secondary">
            Back to invoices
          </Link>
        }
      />

      <div className="space-y-6">
        {/* Step 1 — customer */}
        <section className="card p-5">
          <h2 className="text-sm font-semibold text-ink-900">1. Choose customer</h2>
          <form method="GET" action="/invoices/new" className="mt-3 flex flex-wrap items-end gap-3">
            <div className="w-full max-w-sm">
              <label htmlFor="customerId" className="label">
                Customer
              </label>
              <select
                id="customerId"
                name="customerId"
                className="input"
                defaultValue={customer?.id ?? ""}
                required
              >
                <option value="" disabled>
                  Select a customer…
                </option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-secondary">
              Load approved tickets
            </button>
          </form>

          {customer && (
            <p className="mt-3 text-xs text-ink-500">
              Invoice will use <span className="font-medium text-ink-700">{customer.currency}</span>,{" "}
              <span className="font-medium text-ink-700">
                {TAX_TREATMENT_LABELS[customer.taxTreatment as keyof typeof TAX_TREATMENT_LABELS] ??
                  customer.taxTreatment}
              </span>{" "}
              ({taxLineLabel(customer.taxTreatment, customer.taxRatePct)}) and payment terms of{" "}
              <span className="font-medium text-ink-700">{customer.paymentTermsDays} days</span>.
              Due date is set when the invoice is issued.
            </p>
          )}
        </section>

        {/* Step 2 — tickets */}
        {customer && (
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-ink-900">
                2. Select approved field tickets
              </h2>
              {jobOptions.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <JobChip href={jobChipHref()} active={!jobFilter}>
                    All jobs
                  </JobChip>
                  {jobOptions.map((job) => (
                    <JobChip key={job.id} href={jobChipHref(job.id)} active={jobFilter === job.id}>
                      {job.number}
                    </JobChip>
                  ))}
                </div>
              )}
            </div>

            {visibleTickets.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No approved, un-invoiced tickets"
                  hint={`${customer.name} has no field tickets in APPROVED status${
                    jobFilter ? " for this job" : ""
                  }. Approve tickets first, or create a blank manual invoice below.`}
                />
              </div>
            ) : (
              <form action={generateInvoice} className="mt-4">
                <input type="hidden" name="customerId" value={customer.id} />
                <div className="space-y-5">
                  {Array.from(groups.values()).map(({ job, rows }) => (
                    <div key={job.id}>
                      <div className="mb-2 flex items-center gap-2">
                        <p className="text-sm font-semibold text-ink-700">
                          {job.number} — {job.title}
                        </p>
                        <StatusBadge status={job.status} />
                      </div>
                      <ul className="divide-y divide-ink-100 rounded-md border border-ink-200">
                        {rows.map((ticket) => (
                          <li key={ticket.id}>
                            <label className="flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-ink-50/60">
                              <input
                                type="checkbox"
                                name="ticketIds"
                                value={ticket.id}
                                defaultChecked
                                className="mt-1 h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-baseline gap-x-3">
                                  <span className="font-medium text-ink-900">
                                    {ticket.number}
                                  </span>
                                  <span className="text-xs text-ink-500">
                                    {fmtDate(ticket.ticketDate)}
                                  </span>
                                  <span className="text-xs text-ink-400">
                                    {ticket.lines.length} line
                                    {ticket.lines.length === 1 ? "" : "s"}
                                  </span>
                                </span>
                                <span className="mt-0.5 block truncate text-sm text-ink-500">
                                  {ticket.workSummary
                                    ? ticket.workSummary.length > 120
                                      ? `${ticket.workSummary.slice(0, 120)}…`
                                      : ticket.workSummary
                                    : "No work summary"}
                                </span>
                              </span>
                              <span className="whitespace-nowrap text-sm font-medium text-ink-900">
                                {money(ticketValue(ticket), customer.currency)}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
                  <p className="text-sm text-ink-500">
                    {visibleTickets.length} ticket{visibleTickets.length === 1 ? "" : "s"} listed —
                    value{" "}
                    <span className="font-semibold text-ink-900">
                      {money(visibleValue, customer.currency)}
                    </span>{" "}
                    excl. tax. Every line of each selected ticket is copied onto the invoice and
                    the tickets flip to Invoiced.
                  </p>
                  <button type="submit" className="btn-primary">
                    Generate draft invoice
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* Blank manual invoice */}
        {customer && (
          <section className="card p-5">
            <h2 className="text-sm font-semibold text-ink-900">Or start from scratch</h2>
            <form action={createBlankInvoice} className="mt-3 flex flex-wrap items-center gap-3">
              <input type="hidden" name="customerId" value={customer.id} />
              <button type="submit" className="btn-secondary">
                Create blank invoice for {customer.name}
              </button>
              <p className="text-xs text-ink-400">
                Empty draft — add free-text lines on the invoice page.
              </p>
            </form>
          </section>
        )}
      </div>
    </>
  );
}

function JobChip({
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
