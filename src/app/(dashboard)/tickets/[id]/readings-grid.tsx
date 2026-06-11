"use client";

import { format } from "date-fns";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { saveTicketReadings } from "../actions";
import {
  READING_NUMERIC_FIELDS,
  type ReadingNumericField,
  type WellTestReadingInput,
} from "../shared";

type SerializedReading = {
  /** ISO timestamp */
  recordedAt: string;
  notes: string | null;
} & Record<ReadingNumericField, number | null>;

type ReadingRow = {
  localId: number;
  /** datetime-local input value */
  recordedAt: string;
  notes: string;
} & Record<ReadingNumericField, string>;

const LOCAL_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";

function isoToLocalInput(iso: string): string {
  return format(new Date(iso), LOCAL_INPUT_FORMAT);
}

export function ReadingsGrid({
  ticketId,
  initialReadings,
}: {
  ticketId: string;
  initialReadings: SerializedReading[];
}) {
  const nextLocalId = useRef(0);

  const toRow = (reading: SerializedReading): ReadingRow => {
    const numeric = Object.fromEntries(
      READING_NUMERIC_FIELDS.map((f) => [
        f.key,
        reading[f.key] === null ? "" : String(reading[f.key]),
      ])
    ) as Record<ReadingNumericField, string>;
    return {
      localId: nextLocalId.current++,
      recordedAt: isoToLocalInput(reading.recordedAt),
      notes: reading.notes ?? "",
      ...numeric,
    };
  };

  const emptyRow = (): ReadingRow => {
    const numeric = Object.fromEntries(
      READING_NUMERIC_FIELDS.map((f) => [f.key, ""])
    ) as Record<ReadingNumericField, string>;
    return {
      localId: nextLocalId.current++,
      recordedAt: format(new Date(), LOCAL_INPUT_FORMAT),
      notes: "",
      ...numeric,
    };
  };

  const [rows, setRows] = useState<ReadingRow[]>(() => initialReadings.map(toRow));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function markDirty() {
    setDirty(true);
    setSaved(false);
  }

  function updateRow(localId: number, patch: Partial<ReadingRow>) {
    setRows((prev) => prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r)));
    markDirty();
  }

  function removeRow(localId: number) {
    setRows((prev) => prev.filter((r) => r.localId !== localId));
    markDirty();
  }

  function addRow() {
    setRows((prev) => [...prev, emptyRow()]);
    markDirty();
  }

  function handleSave() {
    setError(null);
    setSaved(false);

    const payload: WellTestReadingInput[] = [];
    for (const row of rows) {
      if (!row.recordedAt) {
        setError("Every reading needs a time.");
        return;
      }
      const recordedAt = new Date(row.recordedAt);
      if (Number.isNaN(recordedAt.getTime())) {
        setError("One of the reading times is invalid.");
        return;
      }
      const entry = {
        recordedAt: recordedAt.toISOString(),
        notes: row.notes.trim() ? row.notes.trim() : null,
      } as WellTestReadingInput;
      for (const field of READING_NUMERIC_FIELDS) {
        const raw = row[field.key].trim();
        if (raw === "") {
          entry[field.key] = null;
        } else {
          const n = Number(raw);
          if (!Number.isFinite(n)) {
            setError(`Invalid number in ${field.label}.`);
            return;
          }
          entry[field.key] = n;
        }
      }
      payload.push(entry);
    }

    startTransition(async () => {
      const result = await saveTicketReadings(ticketId, payload);
      if (!result.ok) {
        setError(result.error);
      } else {
        setDirty(false);
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 p-3">
        <button type="button" className="btn-secondary" onClick={addRow}>
          <Plus className="h-4 w-4" />
          Add reading
        </button>
        <p className="text-xs text-ink-400 sm:hidden">Swipe sideways to see all columns.</p>
        <div className="ml-auto flex items-center gap-3">
          {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
          {saved && !dirty && <span className="text-xs font-medium text-emerald-600">Saved</span>}
          <button
            type="button"
            className="btn-primary"
            onClick={handleSave}
            disabled={isPending}
          >
            {isPending ? "Saving…" : "Save readings"}
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-ink-400">
          No readings yet — record periodic separator and wellhead data here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base min-w-[88rem]">
            <thead>
              <tr>
                <th className="min-w-[12rem]">Time</th>
                {READING_NUMERIC_FIELDS.map((f) => (
                  <th key={f.key} className="min-w-[6rem] whitespace-nowrap">
                    {f.label}
                  </th>
                ))}
                <th className="min-w-[12rem]">Notes</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.localId}>
                  <td>
                    <input
                      type="datetime-local"
                      className="input w-48"
                      value={row.recordedAt}
                      onChange={(e) => updateRow(row.localId, { recordedAt: e.target.value })}
                    />
                  </td>
                  {READING_NUMERIC_FIELDS.map((field) => (
                    <td key={field.key}>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        className="input w-24"
                        value={row[field.key]}
                        onChange={(e) => updateRow(row.localId, { [field.key]: e.target.value })}
                      />
                    </td>
                  ))}
                  <td>
                    <input
                      type="text"
                      className="input min-w-[12rem]"
                      placeholder="Notes"
                      value={row.notes}
                      onChange={(e) => updateRow(row.localId, { notes: e.target.value })}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      title="Remove reading"
                      className="rounded-md p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      onClick={() => removeRow(row.localId)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && <p className="border-t border-ink-100 p-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
