import type { Well } from "@prisma/client";

import { StatusBadge } from "@/components/status-badge";
import { fmtStatus } from "@/lib/format";

import { addWell, updateWell } from "../actions";
import { WELL_STATUSES, WELL_TYPES } from "../helpers";

export function WellsCard({
  customerId,
  wells,
  writable,
}: {
  customerId: string;
  wells: Well[];
  writable: boolean;
}) {
  return (
    <section className="card">
      <header className="flex items-center justify-between border-b border-ink-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-900">Wells</h2>
        <span className="text-xs text-ink-400">{wells.length}</span>
      </header>

      {wells.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-400">No wells yet.</p>
      ) : (
        <ul className="divide-y divide-ink-100">
          {wells.map((well) => (
            <li key={well.id} className="px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink-900">{well.name}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {[well.field, fmtStatus(well.type), well.country]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <StatusBadge status={well.status} />
              </div>
              {writable && (
                <details className="mt-1.5">
                  <summary className="cursor-pointer text-xs font-medium text-brand-600 hover:underline">
                    Edit
                  </summary>
                  <form
                    action={updateWell.bind(null, well.id)}
                    className="mt-3 rounded-md border border-ink-200 bg-ink-50/50 p-3"
                  >
                    <WellFields well={well} />
                    <button type="submit" className="btn-primary mt-3">
                      Save well
                    </button>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      {writable && (
        <details className="border-t border-ink-200">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-brand-600 hover:bg-ink-50">
            + Add well
          </summary>
          <form action={addWell.bind(null, customerId)} className="border-t border-ink-100 p-4">
            <WellFields />
            <button type="submit" className="btn-primary mt-3">
              Add well
            </button>
          </form>
        </details>
      )}
    </section>
  );
}

function WellFields({ well }: { well?: Well }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Name</label>
        <input
          name="name"
          className="input"
          required
          maxLength={160}
          placeholder="e.g. Catcher North CN-01"
          defaultValue={well?.name ?? ""}
        />
      </div>
      <div>
        <label className="label">Field / block</label>
        <input name="field" className="input" defaultValue={well?.field ?? ""} />
      </div>
      <div>
        <label className="label">Country</label>
        <input name="country" className="input" defaultValue={well?.country ?? ""} />
      </div>
      <div>
        <label className="label">Type</label>
        <select name="type" className="input" defaultValue={well?.type ?? WELL_TYPES[0]}>
          {WELL_TYPES.map((t) => (
            <option key={t} value={t}>
              {fmtStatus(t)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Status</label>
        <select name="status" className="input" defaultValue={well?.status ?? WELL_STATUSES[0]}>
          {WELL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {fmtStatus(s)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
