"use client";

import { useEffect, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";

import { money } from "@/lib/format";
import { addPriceBookItem, type ActionState } from "./actions";

export type PickerOption = {
  id: string;
  code: string;
  name: string;
  unit: string;
  defaultPrice: number;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Adding…" : "Add item"}
    </button>
  );
}

/**
 * Picker for catalog items not yet in the book. Selecting an item pre-fills
 * the unit price with the catalog default.
 */
export function AddItemPicker({
  bookId,
  options,
  currency,
}: {
  bookId: string;
  options: PickerOption[];
  currency: string;
}) {
  const [state, formAction] = useFormState<ActionState, FormData>(
    addPriceBookItem.bind(null, bookId),
    null
  );
  const [selectedId, setSelectedId] = useState("");
  const [price, setPrice] = useState("");

  // After a successful add the option disappears via revalidation — reset.
  useEffect(() => {
    if (selectedId && !options.some((o) => o.id === selectedId)) {
      setSelectedId("");
      setPrice("");
    }
  }, [options, selectedId]);

  if (options.length === 0) {
    return (
      <p className="text-sm text-ink-400">
        Every active catalog item is already priced in this book.
      </p>
    );
  }

  const selected = options.find((o) => o.id === selectedId);

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <div className="min-w-64 flex-1">
        <label className="label" htmlFor="picker-item">
          Catalog item
        </label>
        <select
          id="picker-item"
          name="catalogItemId"
          className="input"
          required
          value={selectedId}
          onChange={(e) => {
            const id = e.target.value;
            setSelectedId(id);
            const opt = options.find((o) => o.id === id);
            setPrice(opt ? String(opt.defaultPrice) : "");
          }}
        >
          <option value="">— Pick an item —</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.code} — {o.name} ({money(o.defaultPrice, currency)}/{o.unit})
            </option>
          ))}
        </select>
      </div>
      <div className="w-36">
        <label className="label" htmlFor="picker-price">
          Unit price
        </label>
        <input
          id="picker-price"
          name="unitPrice"
          type="number"
          min={0}
          step="0.01"
          className="input"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={selected ? String(selected.defaultPrice) : "0.00"}
        />
      </div>
      <div className="w-28">
        <label className="label" htmlFor="picker-discount">
          Discount %
        </label>
        <input
          id="picker-discount"
          name="discountPct"
          type="number"
          min={0}
          max={100}
          step="0.1"
          className="input"
          defaultValue="0"
        />
      </div>
      <SubmitButton />
      {state?.error && (
        <p className="basis-full text-sm font-medium text-red-600">{state.error}</p>
      )}
    </form>
  );
}
