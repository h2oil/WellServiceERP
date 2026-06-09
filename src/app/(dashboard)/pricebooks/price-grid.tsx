"use client";

import clsx from "clsx";
import { Trash2 } from "lucide-react";
import { useState } from "react";

import { money } from "@/lib/format";
import { removePriceBookItem, updatePriceBookItem } from "./actions";

export type PriceGridRow = {
  id: string;
  code: string;
  name: string;
  unit: string;
  unitPrice: number;
  discountPct: number;
  /** Reference price (global default book, falling back to catalog default). */
  comparePrice: number | null;
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Inline-editable grid of price book lines. Saves on blur or via the save button. */
export function PriceGrid({
  rows,
  currency,
  showCompare,
  canEdit,
}: {
  rows: PriceGridRow[];
  currency: string;
  showCompare: boolean;
  canEdit: boolean;
}) {
  return (
    <div className="card overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th>Code</th>
            <th>Item</th>
            <th>Unit</th>
            <th className="w-36">Unit price</th>
            <th className="w-28">Discount %</th>
            <th>Net price</th>
            {showCompare && <th>Global default</th>}
            {showCompare && <th>Diff</th>}
            {canEdit && <th className="w-24"></th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row
              key={row.id}
              row={row}
              currency={currency}
              showCompare={showCompare}
              canEdit={canEdit}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({
  row,
  currency,
  showCompare,
  canEdit,
}: {
  row: PriceGridRow;
  currency: string;
  showCompare: boolean;
  canEdit: boolean;
}) {
  const [price, setPrice] = useState(String(row.unitPrice));
  const [discount, setDiscount] = useState(String(row.discountPct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceNum = Number(price);
  const discountNum = Number(discount);
  const valid = !Number.isNaN(priceNum) && !Number.isNaN(discountNum);
  const dirty = valid && (priceNum !== row.unitPrice || discountNum !== row.discountPct);
  const netPrice = valid ? round2(priceNum * (1 - discountNum / 100)) : null;

  const diffPct =
    showCompare && valid && row.comparePrice != null && row.comparePrice > 0
      ? ((priceNum - row.comparePrice) / row.comparePrice) * 100
      : null;

  async function save() {
    if (!dirty || busy) return;
    if (!valid) {
      setError("Enter valid numbers.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await updatePriceBookItem(row.id, priceNum, discountNum);
      if (!res.ok) setError(res.error ?? "Could not save.");
    } catch {
      setError("Could not save.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    if (!confirm(`Remove ${row.code} from this price book?`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await removePriceBookItem(row.id);
      if (!res.ok) {
        setError(res.error ?? "Could not remove.");
        setBusy(false);
      }
      // On success the row disappears after revalidation.
    } catch {
      setError("Could not remove.");
      setBusy(false);
    }
  }

  return (
    <tr>
      <td className="font-mono text-xs text-ink-600">{row.code}</td>
      <td className="font-medium text-ink-900">
        {row.name}
        {error && <p className="mt-0.5 text-xs font-normal text-red-600">{error}</p>}
      </td>
      <td className="text-ink-500">{row.unit}</td>
      <td>
        {canEdit ? (
          <input
            type="number"
            min={0}
            step="0.01"
            className="input py-1.5 text-right"
            value={price}
            disabled={busy}
            onChange={(e) => setPrice(e.target.value)}
            onBlur={save}
            aria-label={`Unit price for ${row.code}`}
          />
        ) : (
          <span className="tabular-nums">{money(row.unitPrice, currency)}</span>
        )}
      </td>
      <td>
        {canEdit ? (
          <input
            type="number"
            min={0}
            max={100}
            step="0.1"
            className="input py-1.5 text-right"
            value={discount}
            disabled={busy}
            onChange={(e) => setDiscount(e.target.value)}
            onBlur={save}
            aria-label={`Discount % for ${row.code}`}
          />
        ) : (
          <span className="tabular-nums">{row.discountPct}%</span>
        )}
      </td>
      <td className="tabular-nums font-medium text-ink-900">
        {netPrice != null ? money(netPrice, currency) : "—"}
      </td>
      {showCompare && (
        <td className="tabular-nums text-ink-500">
          {row.comparePrice != null ? money(row.comparePrice, currency) : "—"}
        </td>
      )}
      {showCompare && (
        <td>
          {diffPct != null ? (
            <span
              className={clsx("tabular-nums text-xs font-semibold", {
                "text-emerald-600": diffPct < 0,
                "text-amber-600": diffPct > 0,
                "text-ink-400": diffPct === 0,
              })}
            >
              {diffPct > 0 ? "+" : ""}
              {diffPct.toFixed(1)}%
            </span>
          ) : (
            <span className="text-ink-400">—</span>
          )}
        </td>
      )}
      {canEdit && (
        <td>
          <div className="flex items-center justify-end gap-1.5">
            {dirty && (
              <button
                type="button"
                className="btn-secondary px-2.5 py-1 text-xs"
                onClick={save}
                disabled={busy}
              >
                {busy ? "Saving…" : "Save"}
              </button>
            )}
            <button
              type="button"
              title={`Remove ${row.code}`}
              className="rounded-md p-1.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-50"
              onClick={remove}
              disabled={busy}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </td>
      )}
    </tr>
  );
}
