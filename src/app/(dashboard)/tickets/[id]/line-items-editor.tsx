"use client";

import { BookOpen, Plus, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";

import { UNITS } from "@/lib/constants";
import { money } from "@/lib/format";

import { getCatalogPricesForTicket, saveTicketLines } from "../actions";
import type { CatalogPrice, TicketLineInput } from "../shared";

type LineRow = {
  localId: number;
  catalogItemId: string | null;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountPct: string;
};

// Local equivalent of lib/pricing's lineTotal — that module imports Prisma and
// therefore cannot be bundled into a client component.
function rowTotal(row: LineRow): number {
  const qty = Number(row.quantity) || 0;
  const price = Number(row.unitPrice) || 0;
  const disc = Number(row.discountPct) || 0;
  return Math.round((qty * price * (1 - disc / 100) + Number.EPSILON) * 100) / 100;
}

export function LineItemsEditor({
  ticketId,
  currency,
  initialLines,
}: {
  ticketId: string;
  currency: string;
  initialLines: TicketLineInput[];
}) {
  const nextLocalId = useRef(0);
  const newRow = (partial?: Partial<Omit<LineRow, "localId">>): LineRow => ({
    localId: nextLocalId.current++,
    catalogItemId: null,
    description: "",
    quantity: "1",
    unit: UNITS[0],
    unitPrice: "0",
    discountPct: "0",
    ...partial,
  });

  const [rows, setRows] = useState<LineRow[]>(() =>
    initialLines.map((line) =>
      newRow({
        catalogItemId: line.catalogItemId,
        description: line.description,
        quantity: String(line.quantity),
        unit: line.unit,
        unitPrice: String(line.unitPrice),
        discountPct: String(line.discountPct),
      })
    )
  );
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // Catalog picker state
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalog, setCatalog] = useState<CatalogPrice[] | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState("");

  const filteredCatalog = useMemo(() => {
    if (!catalog) return [];
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [catalog, catalogQuery]);

  function markDirty() {
    setDirty(true);
    setSaved(false);
  }

  function updateRow(localId: number, patch: Partial<LineRow>) {
    setRows((prev) => prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r)));
    markDirty();
  }

  function removeRow(localId: number) {
    setRows((prev) => prev.filter((r) => r.localId !== localId));
    markDirty();
  }

  function addBlankRow() {
    setRows((prev) => [...prev, newRow()]);
    markDirty();
  }

  async function toggleCatalog() {
    const opening = !showCatalog;
    setShowCatalog(opening);
    if (opening && !catalog && !catalogLoading) {
      setCatalogLoading(true);
      try {
        setCatalog(await getCatalogPricesForTicket(ticketId));
      } finally {
        setCatalogLoading(false);
      }
    }
  }

  function addFromCatalog(item: CatalogPrice) {
    setRows((prev) => [
      ...prev,
      newRow({
        catalogItemId: item.catalogItemId,
        description: item.name,
        quantity: "1",
        unit: item.unit,
        unitPrice: String(item.unitPrice),
        discountPct: String(item.discountPct),
      }),
    ]);
    markDirty();
  }

  function handleSave() {
    setError(null);
    setSaved(false);

    const payload: TicketLineInput[] = [];
    for (const row of rows) {
      if (!row.description.trim()) {
        setError("Every line needs a description.");
        return;
      }
      const quantity = Number(row.quantity);
      const unitPrice = Number(row.unitPrice);
      const discountPct = row.discountPct.trim() === "" ? 0 : Number(row.discountPct);
      if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice) || !Number.isFinite(discountPct)) {
        setError(`Check the numbers on “${row.description.trim()}”.`);
        return;
      }
      if (discountPct < 0 || discountPct > 100) {
        setError("Discount must be between 0 and 100.");
        return;
      }
      payload.push({
        catalogItemId: row.catalogItemId,
        description: row.description.trim(),
        quantity,
        unit: row.unit,
        unitPrice,
        discountPct,
      });
    }

    startTransition(async () => {
      const result = await saveTicketLines(ticketId, payload);
      if (!result.ok) {
        setError(result.error);
      } else {
        setDirty(false);
        setSaved(true);
        router.refresh();
      }
    });
  }

  const subtotal = rows.reduce((sum, row) => sum + rowTotal(row), 0);

  // Keep a row's existing unit selectable even if it isn't in the standard list
  // (catalog items may use units outside UNITS).
  const unitOptions = (unit: string): string[] =>
    (UNITS as readonly string[]).includes(unit) ? [...UNITS] : [unit, ...UNITS];

  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink-200 p-3">
        <button type="button" className="btn-secondary" onClick={toggleCatalog}>
          <BookOpen className="h-4 w-4" />
          Add from catalog
        </button>
        <button type="button" className="btn-secondary" onClick={addBlankRow}>
          <Plus className="h-4 w-4" />
          Add blank line
        </button>
        <div className="ml-auto flex items-center gap-3">
          {dirty && <span className="text-xs font-medium text-amber-600">Unsaved changes</span>}
          {saved && !dirty && <span className="text-xs font-medium text-emerald-600">Saved</span>}
          <button
            type="button"
            className="btn-primary"
            onClick={handleSave}
            disabled={isPending}
          >
            {isPending ? "Saving…" : "Save lines"}
          </button>
        </div>
      </div>

      {showCatalog && (
        <div className="border-b border-ink-200 bg-ink-50/60 p-3">
          <div className="relative mb-2 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              className="input pl-9"
              placeholder="Filter catalog…"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
            />
          </div>
          {catalogLoading ? (
            <p className="py-4 text-center text-sm text-ink-400">Loading customer pricing…</p>
          ) : filteredCatalog.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-400">No catalog items match.</p>
          ) : (
            <ul className="max-h-64 divide-y divide-ink-100 overflow-y-auto rounded-md border border-ink-200 bg-white">
              {filteredCatalog.map((item) => (
                <li key={item.catalogItemId}>
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left text-sm hover:bg-brand-50"
                    onClick={() => addFromCatalog(item)}
                  >
                    <span className="font-mono text-xs text-ink-500">{item.code}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink-900">
                      {item.name}
                    </span>
                    <span className="whitespace-nowrap text-ink-600">
                      {money(item.unitPrice, currency)} / {item.unit}
                      {item.discountPct > 0 && (
                        <span className="text-emerald-600"> −{item.discountPct}%</span>
                      )}
                    </span>
                    <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-500">
                      {item.sourceLabel}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-ink-400">
          No line items yet — add billable work from the catalog or as free text.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base min-w-[44rem]">
            <thead>
              <tr>
                <th>Description</th>
                <th className="w-24">Qty</th>
                <th className="w-28">Unit</th>
                <th className="w-32">Unit price</th>
                <th className="w-24">Disc %</th>
                <th className="w-28 text-right">Total</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.localId}>
                  <td>
                    <input
                      type="text"
                      className="input min-w-[14rem]"
                      placeholder="Description"
                      value={row.description}
                      onChange={(e) => updateRow(row.localId, { description: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      className="input w-24"
                      value={row.quantity}
                      onChange={(e) => updateRow(row.localId, { quantity: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      className="input w-28"
                      value={row.unit}
                      onChange={(e) => updateRow(row.localId, { unit: e.target.value })}
                    >
                      {unitOptions(row.unit).map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      className="input w-32"
                      value={row.unitPrice}
                      onChange={(e) => updateRow(row.localId, { unitPrice: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      max={100}
                      className="input w-24"
                      value={row.discountPct}
                      onChange={(e) => updateRow(row.localId, { discountPct: e.target.value })}
                    />
                  </td>
                  <td className="whitespace-nowrap text-right font-medium">
                    {money(rowTotal(row), currency)}
                  </td>
                  <td>
                    <button
                      type="button"
                      title="Remove line"
                      className="rounded-md p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      onClick={() => removeRow(row.localId)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} className="px-4 py-2.5 text-right text-sm font-semibold text-ink-500">
                  Subtotal (ex. tax)
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right text-sm font-bold text-ink-900">
                  {money(subtotal, currency)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {error && <p className="border-t border-ink-100 p-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
