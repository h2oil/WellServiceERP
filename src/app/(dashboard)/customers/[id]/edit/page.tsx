import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ConfirmButton } from "@/components/confirm-button";
import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db";
import { canWrite, requireUser } from "@/lib/rbac";

import { deleteCustomer, updateCustomer } from "../../actions";
import { CustomerForm, type CustomerFormValues } from "../../customer-form";
import { FormError } from "../../form-error";
import { firstParam, type SearchParams } from "../../helpers";

export const metadata = { title: "Edit customer" };

type Props = { params: { id: string }; searchParams: SearchParams };

export default async function EditCustomerPage({ params, searchParams }: Props) {
  const session = await requireUser();
  if (!canWrite(session.user.role, "customers")) redirect(`/customers/${params.id}`);

  const customer = await prisma.customer.findUnique({
    where: { id: params.id },
    include: { _count: { select: { quotes: true, jobs: true, invoices: true } } },
  });
  if (!customer) notFound();

  // Current DB values, overridden by values echoed back after a failed submit.
  const values: CustomerFormValues = {
    code: customer.code,
    name: customer.name,
    status: customer.status,
    currency: customer.currency,
    country: customer.country ?? "",
    vatNumber: customer.vatNumber ?? "",
    taxTreatment: customer.taxTreatment,
    taxRatePct: String(customer.taxRatePct),
    paymentTermsDays: String(customer.paymentTermsDays),
    billingAddress: customer.billingAddress ?? "",
    website: customer.website ?? "",
    notes: customer.notes ?? "",
  };
  for (const [key, value] of Object.entries(searchParams)) {
    const v = firstParam(value);
    if (key !== "error" && v) values[key] = v;
  }

  const { quotes, jobs, invoices } = customer._count;
  const deletable = quotes + jobs + invoices === 0;

  return (
    <>
      <PageHeader
        title={`Edit ${customer.name}`}
        subtitle={<span className="font-mono">{customer.code}</span>}
        actions={
          <Link href={`/customers/${customer.id}`} className="btn-secondary">
            Back to customer
          </Link>
        }
      />

      <div className="max-w-3xl space-y-6">
        <FormError message={firstParam(searchParams.error)} />

        <div className="card p-6">
          <CustomerForm
            action={updateCustomer.bind(null, customer.id)}
            values={values}
            submitLabel="Save changes"
            cancelHref={`/customers/${customer.id}`}
          />
        </div>

        <div className="card border-red-200 p-6">
          <h2 className="text-sm font-semibold text-ink-900">Delete customer</h2>
          {deletable ? (
            <>
              <p className="mt-1 text-sm text-ink-500">
                Permanently removes this customer along with its contacts, wells and price
                books. This cannot be undone.
              </p>
              <form action={deleteCustomer.bind(null, customer.id)} className="mt-3">
                <ConfirmButton
                  message={`Delete ${customer.name} and all of its contacts, wells and price books? This cannot be undone.`}
                >
                  Delete customer
                </ConfirmButton>
              </form>
            </>
          ) : (
            <p className="mt-1 text-sm text-ink-500">
              This customer cannot be deleted — it has {quotes} quote(s), {jobs} job(s) and{" "}
              {invoices} invoice(s). Set the status to Inactive instead.
            </p>
          )}
        </div>
      </div>
    </>
  );
}
