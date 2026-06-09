import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { TAX_TREATMENTS, TAX_TREATMENT_LABELS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, money } from "@/lib/format";
import { documentTotals } from "@/lib/pricing";
import { canWrite, requireUser } from "@/lib/rbac";

import { FormError } from "../form-error";
import { firstParam, invoiceTotal, outstandingBalance, type SearchParams } from "../helpers";
import { ContactsCard } from "./contacts-card";
import { WellsCard } from "./wells-card";

type Props = { params: { id: string }; searchParams: SearchParams };

export async function generateMetadata({ params }: { params: { id: string } }) {
  const customer = await prisma.customer.findUnique({
    where: { id: params.id },
    select: { name: true },
  });
  return { title: customer?.name ?? "Customer" };
}

export default async function CustomerDetailPage({ params, searchParams }: Props) {
  const session = await requireUser();
  const writable = canWrite(session.user.role, "customers");

  const customer = await prisma.customer.findUnique({
    where: { id: params.id },
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { name: "asc" }] },
      wells: { orderBy: { name: "asc" } },
      priceBooks: { orderBy: { updatedAt: "desc" } },
      quotes: { include: { lines: true }, orderBy: { createdAt: "desc" } },
      jobs: { orderBy: { createdAt: "desc" } },
      invoices: { include: { lines: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!customer) notFound();

  const outstanding = outstandingBalance(customer.invoices);

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {customer.name}
            <StatusBadge status={customer.status} />
          </span>
        }
        subtitle={
          <span className="font-mono">{customer.code}</span>
        }
        actions={
          writable && (
            <Link href={`/customers/${customer.id}/edit`} className="btn-secondary">
              <Pencil className="h-4 w-4" />
              Edit
            </Link>
          )
        }
      />

      <FormError message={firstParam(searchParams.error)} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Outstanding"
          value={money(outstanding, customer.currency)}
          hint="Issued, partially paid & overdue invoices"
          tone={outstanding > 0 ? "warning" : "default"}
        />
        <StatCard label="Quotes" value={customer.quotes.length} />
        <StatCard label="Jobs" value={customer.jobs.length} />
        <StatCard label="Invoices" value={customer.invoices.length} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <BillingCard customer={customer} />
        <ContactsCard customerId={customer.id} contacts={customer.contacts} writable={writable} />
        <WellsCard customerId={customer.id} wells={customer.wells} writable={writable} />
      </div>

      <div className="mt-6 space-y-6">
        <PriceBooksCard priceBooks={customer.priceBooks} />

        <DocSection title="Quotes" emptyText="No quotes for this customer yet.">
          {customer.quotes.length > 0 && (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {customer.quotes.map((quote) => (
                  <tr key={quote.id}>
                    <td className="font-mono text-xs font-semibold">
                      <Link href={`/quotes/${quote.id}`} className="text-brand-600 hover:underline">
                        {quote.number}
                      </Link>
                    </td>
                    <td>{quote.title}</td>
                    <td>
                      <StatusBadge status={quote.status} />
                    </td>
                    <td className="text-right font-medium">
                      {money(documentTotals(quote.lines, quote.taxRatePct).total, quote.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DocSection>

        <DocSection title="Jobs" emptyText="No jobs for this customer yet.">
          {customer.jobs.length > 0 && (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Scheduled</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customer.jobs.map((job) => (
                  <tr key={job.id}>
                    <td className="font-mono text-xs font-semibold">
                      <Link href={`/dispatch/${job.id}`} className="text-brand-600 hover:underline">
                        {job.number}
                      </Link>
                    </td>
                    <td>{job.title}</td>
                    <td className="text-ink-500">{fmtDate(job.scheduledStart)}</td>
                    <td>
                      <StatusBadge status={job.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DocSection>

        <DocSection title="Invoices" emptyText="No invoices for this customer yet.">
          {customer.invoices.length > 0 && (
            <table className="table-base">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Status</th>
                  <th>Due date</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {customer.invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="font-mono text-xs font-semibold">
                      <Link
                        href={`/invoices/${invoice.id}`}
                        className="text-brand-600 hover:underline"
                      >
                        {invoice.number}
                      </Link>
                    </td>
                    <td>
                      <StatusBadge status={invoice.status} />
                    </td>
                    <td className="text-ink-500">{fmtDate(invoice.dueDate)}</td>
                    <td className="text-right font-medium">
                      {money(invoiceTotal(invoice), invoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DocSection>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Section components
// ---------------------------------------------------------------------------

function BillingCard({
  customer,
}: {
  customer: {
    currency: string;
    paymentTermsDays: number;
    vatNumber: string | null;
    taxTreatment: string;
    taxRatePct: number;
    country: string | null;
    website: string | null;
    billingAddress: string | null;
    notes: string | null;
  };
}) {
  const treatment = TAX_TREATMENTS.find((t) => t === customer.taxTreatment);
  return (
    <section className="card">
      <header className="border-b border-ink-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-900">Billing</h2>
      </header>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 text-sm">
        <BillingRow label="Currency" value={customer.currency} />
        <BillingRow label="Payment terms" value={`${customer.paymentTermsDays} days`} />
        <BillingRow label="VAT number" value={customer.vatNumber ?? "—"} />
        <BillingRow
          label="Tax treatment"
          value={treatment ? TAX_TREATMENT_LABELS[treatment] : customer.taxTreatment}
        />
        <BillingRow label="Tax rate" value={`${customer.taxRatePct}%`} />
        <BillingRow label="Country" value={customer.country ?? "—"} />
        <div className="col-span-2">
          <dt className="label mb-0.5">Website</dt>
          <dd className="text-ink-700">
            {customer.website ? (
              <a
                href={
                  customer.website.startsWith("http")
                    ? customer.website
                    : `https://${customer.website}`
                }
                target="_blank"
                rel="noreferrer"
                className="text-brand-600 hover:underline"
              >
                {customer.website}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="label mb-0.5">Billing address</dt>
          <dd className="whitespace-pre-line text-ink-700">{customer.billingAddress ?? "—"}</dd>
        </div>
        {customer.notes && (
          <div className="col-span-2">
            <dt className="label mb-0.5">Notes</dt>
            <dd className="whitespace-pre-line text-ink-700">{customer.notes}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function BillingRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="label mb-0.5">{label}</dt>
      <dd className="text-ink-700">{value}</dd>
    </div>
  );
}

function PriceBooksCard({
  priceBooks,
}: {
  priceBooks: {
    id: string;
    name: string;
    currency: string;
    status: string;
    effectiveFrom: Date | null;
  }[];
}) {
  return (
    <section className="card">
      <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-900">Price books</h2>
        <span className="text-xs text-ink-400">{priceBooks.length}</span>
      </header>
      {priceBooks.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-400">
          No customer-specific price books — quoting falls back to the default book.
        </p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {priceBooks.map((book) => (
            <li key={book.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <Link
                  href={`/pricebooks/${book.id}`}
                  className="text-sm font-medium text-brand-600 hover:underline"
                >
                  {book.name}
                </Link>
                <p className="text-xs text-ink-500">
                  {book.currency}
                  {book.effectiveFrom ? ` · effective ${fmtDate(book.effectiveFrom)}` : ""}
                </p>
              </div>
              <StatusBadge status={book.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DocSection({
  title,
  emptyText,
  children,
}: {
  title: string;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card overflow-x-auto">
      <header className="border-b border-ink-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
      </header>
      {children || <p className="px-4 py-6 text-center text-sm text-ink-400">{emptyText}</p>}
    </section>
  );
}
