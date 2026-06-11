import Link from "next/link";

import {
  CURRENCIES,
  CUSTOMER_STATUSES,
  TAX_TREATMENTS,
  TAX_TREATMENT_LABELS,
} from "@/lib/constants";
import { fmtStatus } from "@/lib/format";

/** String defaults for every field (DB values or echoed-back form values). */
export type CustomerFormValues = Partial<Record<string, string>>;

export function CustomerForm({
  action,
  values,
  submitLabel,
  cancelHref,
}: {
  action: (formData: FormData) => Promise<void>;
  values: CustomerFormValues;
  submitLabel: string;
  cancelHref: string;
}) {
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="code">
            Code
          </label>
          <input
            id="code"
            name="code"
            className="input uppercase"
            required
            maxLength={16}
            placeholder="e.g. AKER"
            defaultValue={values.code ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="name">
            Name
          </label>
          <input
            id="name"
            name="name"
            className="input"
            required
            maxLength={160}
            placeholder="Company name"
            defaultValue={values.name ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="status">
            Status
          </label>
          <select id="status" name="status" className="input" defaultValue={values.status}>
            {CUSTOMER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {fmtStatus(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="currency">
            Currency
          </label>
          <select id="currency" name="currency" className="input" defaultValue={values.currency}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="country">
            Country
          </label>
          <input
            id="country"
            name="country"
            className="input"
            placeholder="e.g. United Kingdom"
            defaultValue={values.country ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="vatNumber">
            VAT number
          </label>
          <input
            id="vatNumber"
            name="vatNumber"
            className="input"
            placeholder="e.g. GB123456789"
            defaultValue={values.vatNumber ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="taxTreatment">
            Tax treatment
          </label>
          <select
            id="taxTreatment"
            name="taxTreatment"
            className="input"
            defaultValue={values.taxTreatment}
          >
            {TAX_TREATMENTS.map((t) => (
              <option key={t} value={t}>
                {TAX_TREATMENT_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="taxRatePct">
            Tax rate %
          </label>
          <input
            id="taxRatePct"
            name="taxRatePct"
            type="number"
            className="input"
            required
            min={0}
            max={100}
            step={0.1}
            defaultValue={values.taxRatePct ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="paymentTermsDays">
            Payment terms (days)
          </label>
          <input
            id="paymentTermsDays"
            name="paymentTermsDays"
            type="number"
            className="input"
            required
            min={0}
            max={365}
            step={1}
            defaultValue={values.paymentTermsDays ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="website">
            Website
          </label>
          <input
            id="website"
            name="website"
            className="input"
            placeholder="https://…"
            defaultValue={values.website ?? ""}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="billingAddress">
            Billing address
          </label>
          <textarea
            id="billingAddress"
            name="billingAddress"
            className="input"
            rows={3}
            defaultValue={values.billingAddress ?? ""}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="label" htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            className="input"
            rows={3}
            defaultValue={values.notes ?? ""}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button type="submit" className="btn-primary">
          {submitLabel}
        </button>
        <Link href={cancelHref} className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
