"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { money } from "@/lib/format";
import { lineTotal } from "@/lib/pricing";

import { deleteInvoiceLine, updateInvoiceLine } from "../actions";

type Line = {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
};

/** Inline row editor for invoice lines — only rendered while the invoice is DRAFT. */
export function LineRowEditor({
  line,
  ticket,
  currency,
}: {
  line: Line;
  ticket: { id: string; number: string } | null;
  currency: string;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [description, setDescription] = useState(line.description);
  const [quantity, setQuantity] = useState(String(line.quantity));
  const [unitPrice, setUnitPrice] = useState(String(line.unitPrice));
  const [discountPct, setDiscountPct] = useState(String(line.discountPct));

  function save() {
    startTransition(async () => {
      await updateInvoiceLine({
        id: line.id,
        description,
        quantity: Number(quantity),
        unitPrice: Number(unitPrice),
        discountPct: Number(discountPct) || 0,
      });
      setEditing(false);
    });
  }

  function remove() {
    if (!confirm("Delete this line?")) return;
    startTransition(async () => {
      await deleteInvoiceLine({ id: line.id });
    });
  }

  if (editing) {
    const preview = lineTotal({
      quantity: Number(quantity) || 0,
      unitPrice: Number(unitPrice) || 0,
      discountPct: Number(discountPct) || 0,
    });
    return (
      <tr className="bg-ink-50/60">
        <td>
          <input
            className="input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={pending}
          />
        </td>
        <td>
          <input
            className="input w-20"
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={pending}
          />
        </td>
        <td className="text-ink-500">{line.unit}</td>
        <td>
          <input
            className="input w-28"
            type="number"
            step="0.01"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            disabled={pending}
          />
        </td>
        <td>
          <input
            className="input w-20"
            type="number"
            step="any"
            min="0"
            max="100"
            value={discountPct}
            onChange={(e) => setDiscountPct(e.target.value)}
            disabled={pending}
          />
        </td>
        <td className="whitespace-nowrap text-right font-medium">{money(preview, currency)}</td>
        <td className="whitespace-nowrap text-right">
          <div className="flex justify-end gap-1.5">
            <button type="button" className="btn-primary !px-2.5 !py-1 text-xs" onClick={save} disabled={pending}>
              Save
            </button>
            <button
              type="button"
              className="btn-secondary !px-2.5 !py-1 text-xs"
              onClick={() => {
                setEditing(false);
                setDescription(line.description);
                setQuantity(String(line.quantity));
                setUnitPrice(String(line.unitPrice));
                setDiscountPct(String(line.discountPct));
              }}
              disabled={pending}
            >
              Cancel
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className={pending ? "opacity-50" : undefined}>
      <td>
        <span className="text-ink-900">{line.description}</span>
        {ticket && (
          <Link
            href={`/tickets/${ticket.id}`}
            className="ml-2 inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20 hover:bg-violet-100"
          >
            {ticket.number}
          </Link>
        )}
      </td>
      <td className="text-ink-700">{line.quantity}</td>
      <td className="text-ink-500">{line.unit}</td>
      <td className="whitespace-nowrap text-ink-700">{money(line.unitPrice, currency)}</td>
      <td className="text-ink-500">{line.discountPct ? `${line.discountPct}%` : "—"}</td>
      <td className="whitespace-nowrap text-right font-medium">
        {money(lineTotal(line), currency)}
      </td>
      <td className="whitespace-nowrap text-right">
        <div className="flex justify-end gap-1">
          <button
            type="button"
            title="Edit line"
            className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
            onClick={() => setEditing(true)}
            disabled={pending}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Delete line"
            className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
            onClick={remove}
            disabled={pending}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  );
}
