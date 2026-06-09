import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { CUSTOMER_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { canWrite, requireUser } from "@/lib/rbac";
import { NewQuoteForm } from "./new-quote-form";

export const metadata = { title: "New quote" };

const [, , INACTIVE] = CUSTOMER_STATUSES;

export default async function NewQuotePage() {
  const session = await requireUser();

  if (!canWrite(session.user.role, "quotes")) {
    return (
      <>
        <PageHeader title="New quote" />
        <EmptyState
          title="You do not have permission to create quotes"
          hint="Ask an administrator, manager or finance user to create the quote."
          action={
            <Link href="/quotes" className="btn-secondary">
              Back to quotes
            </Link>
          }
        />
      </>
    );
  }

  const customers = await prisma.customer.findMany({
    where: { status: { not: INACTIVE } },
    orderBy: { name: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      currency: true,
      contacts: {
        orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
        select: { id: true, name: true, jobTitle: true },
      },
      wells: {
        orderBy: { name: "asc" },
        select: { id: true, name: true, field: true },
      },
    },
  });

  return (
    <>
      <PageHeader
        title="New quote"
        subtitle="Currency, tax rate and price book are taken from the selected customer"
      />
      {customers.length === 0 ? (
        <EmptyState
          title="No active customers"
          hint="Create a customer first, then raise a quote against it."
          action={
            <Link href="/customers" className="btn-secondary">
              Go to customers
            </Link>
          }
        />
      ) : (
        <NewQuoteForm customers={customers} />
      )}
    </>
  );
}
