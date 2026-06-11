import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/rbac";

import { createPriceBook } from "../actions";
import { PriceBookForm } from "../price-book-form";

export const metadata = { title: "New Price Book" };

export default async function NewPriceBookPage() {
  await requireUser();

  const customers = await prisma.customer.findMany({
    select: { id: true, code: true, name: true },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageHeader
        title="New price book"
        subtitle="Leave the customer empty for a global book; tick “default” to make it the company-wide fallback"
      />
      <div className="card max-w-2xl p-6">
        <PriceBookForm
          action={createPriceBook}
          customers={customers}
          submitLabel="Create price book"
          cancelHref="/pricebooks"
        />
      </div>
    </>
  );
}
