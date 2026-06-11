"use client";

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";

import { EQUIPMENT_SERVICE_TYPES } from "@/lib/constants";
import { fmtStatus } from "@/lib/format";

import type { EquipmentFormState } from "./lib";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Creating…" : "Create work order"}
    </button>
  );
}

/** "New work order" form on the asset file. */
export function WorkOrderForm({
  equipmentId,
  users,
  action,
}: {
  equipmentId: string;
  users: { id: string; name: string }[];
  action: (state: EquipmentFormState, formData: FormData) => Promise<EquipmentFormState>;
}) {
  const [state, formAction] = useFormState(action, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="equipmentId" value={equipmentId} />

      {state.error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </div>
      )}
      {state.ok && !state.error && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          Work order created.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="label" htmlFor="wo-type">
            Type *
          </label>
          <select id="wo-type" name="type" className="input" required defaultValue="">
            <option value="" disabled>
              Select type…
            </option>
            {EQUIPMENT_SERVICE_TYPES.map((type) => (
              <option key={type} value={type}>
                {fmtStatus(type)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-1 lg:col-span-2">
          <label className="label" htmlFor="wo-title">
            Title *
          </label>
          <input
            id="wo-title"
            name="title"
            className="input"
            required
            placeholder="Annual vessel inspection & PSV calibration"
          />
        </div>
        <div>
          <label className="label" htmlFor="wo-dueDate">
            Due date
          </label>
          <input id="wo-dueDate" name="dueDate" type="date" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="wo-performedById">
            Technician
          </label>
          <select id="wo-performedById" name="performedById" className="input" defaultValue="">
            <option value="">— Unassigned —</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="wo-cost">
            Cost (USD)
          </label>
          <input id="wo-cost" name="cost" type="number" min="0" step="0.01" className="input" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="wo-description">
          Description
        </label>
        <textarea id="wo-description" name="description" rows={2} className="input" />
      </div>

      <SubmitButton />
    </form>
  );
}
