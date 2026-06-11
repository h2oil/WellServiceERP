"use client";

import { useFormState, useFormStatus } from "react-dom";

import { EQUIPMENT_CATEGORIES, EQUIPMENT_STATUSES } from "@/lib/constants";
import { fmtStatus } from "@/lib/format";

import type { EquipmentFormState } from "./lib";

export type EquipmentFormValues = {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  manufacturer: string;
  serialNumber: string;
  status: string;
  baseLocation: string;
  dayRate: number | null;
  pressureRating: string;
  certificationExpiry: string; // yyyy-MM-dd (dateInputValue)
  lastInspection: string;
  nextInspectionDue: string;
  notes: string;
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

/** Create/edit form for an equipment unit (used by /equipment/new and /equipment/[id]). */
export function EquipmentForm({
  action,
  initial,
  submitLabel,
}: {
  action: (state: EquipmentFormState, formData: FormData) => Promise<EquipmentFormState>;
  initial?: EquipmentFormValues;
  submitLabel: string;
}) {
  const [state, formAction] = useFormState(action, {});

  return (
    <form action={formAction} className="space-y-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}

      {state.error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}
      {state.ok && !state.error && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Changes saved.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="eq-assetCode">
            Asset code *
          </label>
          <input
            id="eq-assetCode"
            name="assetCode"
            className="input"
            required
            placeholder="SEP-1440-03"
            defaultValue={initial?.assetCode ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-name">
            Name *
          </label>
          <input
            id="eq-name"
            name="name"
            className="input"
            required
            placeholder="Test Separator #3 (1440 psi)"
            defaultValue={initial?.name ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-category">
            Category *
          </label>
          <select
            id="eq-category"
            name="category"
            className="input"
            required
            defaultValue={initial?.category ?? ""}
          >
            <option value="" disabled>
              Select category…
            </option>
            {EQUIPMENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="eq-status">
            Status *
          </label>
          <select
            id="eq-status"
            name="status"
            className="input"
            required
            defaultValue={initial?.status ?? EQUIPMENT_STATUSES[0]}
          >
            {EQUIPMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {fmtStatus(status)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="eq-manufacturer">
            Manufacturer
          </label>
          <input
            id="eq-manufacturer"
            name="manufacturer"
            className="input"
            defaultValue={initial?.manufacturer ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-serialNumber">
            Serial number
          </label>
          <input
            id="eq-serialNumber"
            name="serialNumber"
            className="input"
            defaultValue={initial?.serialNumber ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-baseLocation">
            Base location
          </label>
          <input
            id="eq-baseLocation"
            name="baseLocation"
            className="input"
            placeholder="Aberdeen Yard"
            defaultValue={initial?.baseLocation ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-pressureRating">
            Pressure rating
          </label>
          <input
            id="eq-pressureRating"
            name="pressureRating"
            className="input"
            placeholder="10,000 psi"
            defaultValue={initial?.pressureRating ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-dayRate">
            Day rate (USD)
          </label>
          <input
            id="eq-dayRate"
            name="dayRate"
            type="number"
            min="0"
            step="0.01"
            className="input"
            defaultValue={initial?.dayRate ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-certificationExpiry">
            Certification expiry
          </label>
          <input
            id="eq-certificationExpiry"
            name="certificationExpiry"
            type="date"
            className="input"
            defaultValue={initial?.certificationExpiry ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-lastInspection">
            Last inspection
          </label>
          <input
            id="eq-lastInspection"
            name="lastInspection"
            type="date"
            className="input"
            defaultValue={initial?.lastInspection ?? ""}
          />
        </div>
        <div>
          <label className="label" htmlFor="eq-nextInspectionDue">
            Next inspection due
          </label>
          <input
            id="eq-nextInspectionDue"
            name="nextInspectionDue"
            type="date"
            className="input"
            defaultValue={initial?.nextInspectionDue ?? ""}
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="eq-notes">
          Notes
        </label>
        <textarea
          id="eq-notes"
          name="notes"
          rows={3}
          className="input"
          defaultValue={initial?.notes ?? ""}
        />
      </div>

      <div className="flex items-center gap-2">
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}
