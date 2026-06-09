"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";

import { CURRENCIES } from "@/lib/constants";
import { dateInputValue } from "@/lib/format";
import type { ActionState } from "./actions";

type CustomerOption = { id: string; code: string; name: string };

type PriceBookValues = {
  name: string;
  customerId: string | null;
  currency: string;
  isDefault: boolean;
  effectiveFrom: Date | string | null;
  notes: string | null;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

/** Create/edit form for a price book header. */
export function PriceBookForm({
  action,
  customers,
  initial,
  submitLabel,
  cancelHref,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  customers: CustomerOption[];
  initial?: PriceBookValues;
  submitLabel: string;
  cancelHref?: string;
}) {
  const [state, formAction] = useFormState(action, null);

  return (
    <form action={formAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor="pb-name">
          Name
        </label>
        <input
          id="pb-name"
          name="name"
          className="input"
          required
          placeholder="e.g. OMV Petrom call-off rates 2026"
          defaultValue={initial?.name ?? ""}
        />
      </div>
      <div>
        <label className="label" htmlFor="pb-customer">
          Customer
        </label>
        <select
          id="pb-customer"
          name="customerId"
          className="input"
          defaultValue={initial?.customerId ?? ""}
        >
          <option value="">— Global (no customer) —</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pb-currency">
          Currency
        </label>
        <select
          id="pb-currency"
          name="currency"
          className="input"
          defaultValue={initial?.currency ?? "USD"}
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="pb-effective">
          Effective from
        </label>
        <input
          id="pb-effective"
          name="effectiveFrom"
          type="date"
          className="input"
          defaultValue={dateInputValue(initial?.effectiveFrom ?? null)}
        />
      </div>
      <div className="flex items-end pb-2">
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={initial?.isDefault ?? false}
            className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
          />
          Global default book (any other default is unset)
        </label>
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="pb-notes">
          Notes
        </label>
        <textarea
          id="pb-notes"
          name="notes"
          rows={3}
          className="input"
          defaultValue={initial?.notes ?? ""}
        />
      </div>

      {state?.error && (
        <p className="text-sm font-medium text-red-600 sm:col-span-2">{state.error}</p>
      )}

      <div className="flex items-center gap-2 sm:col-span-2">
        <SubmitButton label={submitLabel} />
        {cancelHref && (
          <Link href={cancelHref} className="btn-secondary">
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
