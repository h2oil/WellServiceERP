import { redirect } from "next/navigation";

import { PageHeader } from "@/components/page-header";
import { CURRENCIES, CUSTOMER_STATUSES, TAX_TREATMENTS } from "@/lib/constants";
import { canWrite, requireUser } from "@/lib/rbac";

import { createCustomer } from "../actions";
import { CustomerForm, type CustomerFormValues } from "../customer-form";
import { FormError } from "../form-error";
import { firstParam, type SearchParams } from "../helpers";

export const metadata = { title: "New customer" };

export default async function NewCustomerPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireUser();
  if (!canWrite(session.user.role, "customers")) redirect("/customers");

  // Schema defaults, overridden by values echoed back after a failed submit.
  const values: CustomerFormValues = {
    status: CUSTOMER_STATUSES[0],
    currency: CURRENCIES[0],
    taxTreatment: TAX_TREATMENTS[0],
    taxRatePct: "20",
    paymentTermsDays: "30",
  };
  for (const [key, value] of Object.entries(searchParams)) {
    const v = firstParam(value);
    if (key !== "error" && v) values[key] = v;
  }

  return (
    <>
      <PageHeader title="New customer" subtitle="Add an operator or prospect to the CRM" />
      <div className="max-w-3xl">
        <FormError message={firstParam(searchParams.error)} />
        <div className="card p-6">
          <CustomerForm
            action={createCustomer}
            values={values}
            submitLabel="Create customer"
            cancelHref="/customers"
          />
        </div>
      </div>
    </>
  );
}
