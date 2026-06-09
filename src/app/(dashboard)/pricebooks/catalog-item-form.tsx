"use client";

import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";

import { CATALOG_CATEGORIES, UNITS } from "@/lib/constants";
import { fmtStatus } from "@/lib/format";
import type { ActionState } from "./actions";

type CatalogItemValues = {
  code: string;
  name: string;
  description: string | null;
  category: string;
  unit: string;
  defaultPrice: number;
  isActive: boolean;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

/** Modal-style create/edit form for catalog items (rendered above the catalog table). */
export function CatalogItemForm({
  action,
  initial,
  title,
  cancelHref,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  initial?: CatalogItemValues;
  title: string;
  cancelHref: string;
}) {
  const [state, formAction] = useFormState(action, null);

  return (
    <div className="card mb-6 border-brand-200 p-5 ring-1 ring-brand-100">
      <h2 className="mb-4 text-sm font-semibold text-ink-900">{title}</h2>
      <form action={formAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="ci-code">
            Code
          </label>
          <input
            id="ci-code"
            name="code"
            className="input uppercase"
            required
            maxLength={40}
            placeholder="WT-SEP-10K"
            defaultValue={initial?.code ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="ci-name">
            Name
          </label>
          <input
            id="ci-name"
            name="name"
            className="input"
            required
            placeholder="Test separator 10,000 psi"
            defaultValue={initial?.name ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="ci-category">
            Category
          </label>
          <select
            id="ci-category"
            name="category"
            className="input"
            defaultValue={initial?.category ?? "SERVICE"}
          >
            {CATALOG_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {fmtStatus(c)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ci-unit">
            Unit
          </label>
          <select id="ci-unit" name="unit" className="input" defaultValue={initial?.unit ?? "day"}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ci-price">
            Default price
          </label>
          <input
            id="ci-price"
            name="defaultPrice"
            type="number"
            min={0}
            step="0.01"
            className="input"
            required
            defaultValue={initial ? String(initial.defaultPrice) : "0"}
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={initial?.isActive ?? true}
              className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
            />
            Active (available for pricing)
          </label>
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="label" htmlFor="ci-description">
            Description
          </label>
          <textarea
            id="ci-description"
            name="description"
            rows={2}
            className="input"
            defaultValue={initial?.description ?? ""}
          />
        </div>

        {state?.error && (
          <p className="text-sm font-medium text-red-600 sm:col-span-2 lg:col-span-3">
            {state.error}
          </p>
        )}

        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-3">
          <SubmitButton label={initial ? "Save item" : "Create item"} />
          <Link href={cancelHref} className="btn-secondary">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
