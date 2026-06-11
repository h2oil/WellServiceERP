import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Printer,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { QUOTE_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, money } from "@/lib/format";
import { documentTotals } from "@/lib/pricing";
import { canApprove, canWrite, requireUser } from "@/lib/rbac";
import {
  approveQuote,
  convertToJob,
  deleteQuote,
  expireQuote,
  rejectQuote,
  reviseQuote,
  sendQuote,
} from "../actions";
import { LineEditor } from "./line-editor";

const [DRAFT, SENT, APPROVED, REJECTED, EXPIRED, CONVERTED] = QUOTE_STATUSES;

export const metadata = { title: "Quote" };

export default async function QuoteDetailPage({ params }: { params: { id: string } }) {
  const session = await requireUser();
  const writer = canWrite(session.user.role, "quotes");
  const approver = canApprove(session.user.role);

  const quote = await prisma.quote.findUnique({
    where: { id: params.id },
    include: {
      customer: { select: { id: true, name: true, code: true } },
      contact: { select: { name: true, jobTitle: true, email: true } },
      well: { select: { name: true, field: true } },
      priceBook: { select: { name: true } },
      createdBy: { select: { name: true, email: true } },
      approvedBy: { select: { name: true, email: true } },
      lines: {
        orderBy: { sortOrder: "asc" },
        include: { catalogItem: { select: { code: true } } },
      },
      jobs: { select: { id: true, number: true } },
    },
  });
  if (!quote) notFound();

  const totals = documentTotals(quote.lines, quote.taxRatePct);
  const editable = writer && quote.status === DRAFT;
  const convertedJob = quote.jobs[0];

  const lineDtos = quote.lines.map((line) => ({
    id: line.id,
    section: line.section,
    description: line.description,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.unitPrice,
    discountPct: line.discountPct,
    catalogCode: line.catalogItem?.code ?? null,
  }));

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {quote.number}
            <StatusBadge status={quote.status} />
            <span className="text-sm font-medium text-ink-400">
              Rev {quote.revision}
            </span>
          </span>
        }
        subtitle={quote.title}
        actions={
          <>
            <Link href={`/quotes/${quote.id}/print`} className="btn-secondary">
              <Printer className="h-4 w-4" />
              Print
            </Link>
            {writer && quote.status === DRAFT && (
              <form action={sendQuote.bind(null, quote.id)}>
                <button type="submit" className="btn-primary">
                  <Send className="h-4 w-4" />
                  Send
                </button>
              </form>
            )}
            {writer && approver && quote.status === SENT && (
              <form action={approveQuote.bind(null, quote.id)}>
                <button type="submit" className="btn-primary">
                  <CheckCircle2 className="h-4 w-4" />
                  Approve
                </button>
              </form>
            )}
            {writer && quote.status === SENT && (
              <form action={rejectQuote.bind(null, quote.id)}>
                <button type="submit" className="btn-secondary">
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
              </form>
            )}
            {writer && quote.status === SENT && (
              <form action={expireQuote.bind(null, quote.id)}>
                <button type="submit" className="btn-secondary">
                  <Clock className="h-4 w-4" />
                  Mark expired
                </button>
              </form>
            )}
            {writer &&
              ([SENT, REJECTED, EXPIRED] as string[]).includes(quote.status) && (
                <form action={reviseQuote.bind(null, quote.id)}>
                  <button type="submit" className="btn-secondary">
                    <RotateCcw className="h-4 w-4" />
                    Revise
                  </button>
                </form>
              )}
            {writer && quote.status === APPROVED && (
              <form action={convertToJob.bind(null, quote.id)}>
                <ConfirmButton
                  className="btn-primary"
                  message={`Convert ${quote.number} into a dispatch job?`}
                >
                  <ArrowRight className="h-4 w-4" />
                  Convert to job
                </ConfirmButton>
              </form>
            )}
            {writer && quote.status === DRAFT && (
              <form action={deleteQuote.bind(null, quote.id)}>
                <ConfirmButton message="Delete this draft quote? This cannot be undone.">
                  Delete
                </ConfirmButton>
              </form>
            )}
          </>
        }
      />

      {quote.status === CONVERTED && convertedJob && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 border-violet-200 bg-violet-50 p-4">
          <p className="text-sm text-violet-900">
            This quote has been converted to job{" "}
            <span className="font-semibold">{convertedJob.number}</span>.
          </p>
          <Link href={`/dispatch/${convertedJob.id}`} className="btn-secondary">
            View job
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LineEditor
            quoteId={quote.id}
            currency={quote.currency}
            editable={editable}
            status={quote.status}
            lines={lineDtos}
          />
        </div>

        <div className="space-y-6">
          <div className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-ink-700">Totals</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-500">Subtotal</dt>
                <dd className="tabular-nums">{money(totals.subtotal, quote.currency)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-500">Tax ({quote.taxRatePct}%)</dt>
                <dd className="tabular-nums">{money(totals.tax, quote.currency)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-ink-100 pt-2 text-base font-bold text-ink-900">
                <dt>Total</dt>
                <dd className="tabular-nums">{money(totals.total, quote.currency)}</dd>
              </div>
            </dl>
          </div>

          <div className="card p-4">
            <h2 className="mb-3 text-sm font-semibold text-ink-700">Details</h2>
            <dl className="space-y-2.5 text-sm">
              <DetailRow label="Customer">
                <Link
                  href={`/customers/${quote.customer.id}`}
                  className="font-medium text-brand-600 hover:underline"
                >
                  {quote.customer.name}
                </Link>
              </DetailRow>
              <DetailRow label="Contact">
                {quote.contact
                  ? `${quote.contact.name}${quote.contact.jobTitle ? ` — ${quote.contact.jobTitle}` : ""}`
                  : "—"}
              </DetailRow>
              <DetailRow label="Well">
                {quote.well
                  ? `${quote.well.name}${quote.well.field ? ` (${quote.well.field})` : ""}`
                  : "—"}
              </DetailRow>
              <DetailRow label="Service type">{quote.serviceType ?? "—"}</DetailRow>
              <DetailRow label="Currency">{quote.currency}</DetailRow>
              <DetailRow label="Price book">{quote.priceBook?.name ?? "—"}</DetailRow>
              <DetailRow label="Valid until">{fmtDate(quote.validUntil)}</DetailRow>
              <DetailRow label="Created">
                {quote.createdBy.name ?? quote.createdBy.email} ·{" "}
                {fmtDate(quote.createdAt)}
              </DetailRow>
              <DetailRow label="Sent">{fmtDateTime(quote.sentAt)}</DetailRow>
              <DetailRow label="Decided">{fmtDateTime(quote.decidedAt)}</DetailRow>
              {quote.approvedBy && (
                <DetailRow label="Approved by">
                  {quote.approvedBy.name ?? quote.approvedBy.email}
                </DetailRow>
              )}
            </dl>
          </div>

          {quote.description && (
            <div className="card p-4">
              <h2 className="mb-2 text-sm font-semibold text-ink-700">Description</h2>
              <p className="whitespace-pre-line text-sm text-ink-600">
                {quote.description}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="text-right text-ink-700">{children}</dd>
    </div>
  );
}
