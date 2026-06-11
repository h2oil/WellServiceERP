"use client";

import {
  BookOpen,
  Check,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { EmptyState } from "@/components/empty-state";
import { UNITS } from "@/lib/constants";
import { fmtStatus, money } from "@/lib/format";
import {
  addCatalogLine,
  addFreeLine,
  deleteLine,
  getCatalogForQuote,
  updateLine,
} from "../actions";
import {
  groupLinesBySection,
  lineAmount,
  PRICE_SOURCE_LABELS,
  QUOTE_SECTIONS,
  type CatalogPick,
} from "../sections";

export type LineDto = {
  id: string;
  section: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
  catalogCode: string | null;
};

type LineDraft = {
  section: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discountPct: string;
};

const EMPTY_DRAFT: LineDraft = {
  section: QUOTE_SECTIONS[3], // "Services"
  description: "",
  quantity: "1",
  unit: UNITS[0],
  unitPrice: "0",
  discountPct: "0",
};

function draftAmount(draft: LineDraft): number {
  return lineAmount({
    quantity: parseFloat(draft.quantity) || 0,
    unitPrice: parseFloat(draft.unitPrice) || 0,
    discountPct: parseFloat(draft.discountPct) || 0,
  });
}

export function LineEditor({
  quoteId,
  currency,
  editable,
  status,
  lines,
}: {
  quoteId: string;
  currency: string;
  editable: boolean;
  status: string;
  lines: LineDto[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Row editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<LineDraft>(EMPTY_DRAFT);

  // Free-text add form
  const [adding, setAdding] = useState(false);
  const [newLine, setNewLine] = useState<LineDraft>(EMPTY_DRAFT);

  // Catalog picker
  const [pickerOpen, setPickerOpen] = useState(false);
  const [catalog, setCatalog] = useState<CatalogPick[] | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [filter, setFilter] = useState("");

  const groups = groupLinesBySection(lines);

  function run(action: () => Promise<void>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
        after?.();
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  function startEdit(line: LineDto) {
    setEditingId(line.id);
    setDraft({
      section: line.section ?? QUOTE_SECTIONS[QUOTE_SECTIONS.length - 1],
      description: line.description,
      quantity: String(line.quantity),
      unit: line.unit,
      unitPrice: String(line.unitPrice),
      discountPct: String(line.discountPct),
    });
  }

  function saveEdit(lineId: string) {
    run(
      () =>
        updateLine({
          lineId,
          section: draft.section,
          description: draft.description,
          quantity: draft.quantity,
          unit: draft.unit,
          unitPrice: draft.unitPrice,
          discountPct: draft.discountPct,
        }),
      () => setEditingId(null)
    );
  }

  function removeLine(lineId: string) {
    if (!confirm("Delete this line?")) return;
    run(() => deleteLine({ lineId }));
  }

  function submitNewLine() {
    run(
      () =>
        addFreeLine({
          quoteId,
          section: newLine.section,
          description: newLine.description,
          quantity: newLine.quantity,
          unit: newLine.unit,
          unitPrice: newLine.unitPrice,
          discountPct: newLine.discountPct,
        }),
      () => setNewLine({ ...EMPTY_DRAFT, section: newLine.section })
    );
  }

  function openPicker() {
    const next = !pickerOpen;
    setPickerOpen(next);
    if (next && catalog === null && !catalogLoading) {
      setCatalogLoading(true);
      setError(null);
      getCatalogForQuote(quoteId)
        .then(setCatalog)
        .catch((err) =>
          setError(err instanceof Error ? err.message : "Could not load the catalog.")
        )
        .finally(() => setCatalogLoading(false));
    }
  }

  function addFromCatalog(catalogItemId: string) {
    run(() => addCatalogLine({ quoteId, catalogItemId }));
  }

  const filteredCatalog = (catalog ?? []).filter((item) => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return true;
    return `${item.code} ${item.name} ${item.category}`.toLowerCase().includes(needle);
  });

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-ink-700">
          Lines
          {pending && <Loader2 className="ml-2 inline h-4 w-4 animate-spin text-ink-400" />}
        </h2>
        {editable ? (
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary" onClick={openPicker}>
              <BookOpen className="h-4 w-4" />
              Add from catalog
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setAdding((v) => !v)}
            >
              <Plus className="h-4 w-4" />
              Free-text line
            </button>
          </div>
        ) : (
          <p className="text-xs text-ink-400">
            Lines are locked while the quote is {fmtStatus(status)}.
          </p>
        )}
      </div>

      {error && (
        <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {editable && pickerOpen && (
        <div className="border-b border-ink-100 bg-ink-50/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                className="input pl-9"
                placeholder="Filter catalog…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPickerOpen(false)}
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          {catalogLoading ? (
            <p className="flex items-center gap-2 py-4 text-sm text-ink-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Resolving customer pricing…
            </p>
          ) : filteredCatalog.length === 0 ? (
            <p className="py-4 text-sm text-ink-500">No catalog items match.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-md border border-ink-200 bg-white">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Item</th>
                    <th>Category</th>
                    <th className="text-right">Price</th>
                    <th>Source</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredCatalog.map((item) => (
                    <tr key={item.catalogItemId}>
                      <td className="whitespace-nowrap font-mono text-xs text-ink-500">
                        {item.code}
                      </td>
                      <td>
                        <span className="block text-ink-700">{item.name}</span>
                        {item.discountPct > 0 && (
                          <span className="text-xs text-ink-400">
                            includes {item.discountPct}% discount
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-ink-500">
                        {fmtStatus(item.category)}
                      </td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {money(item.unitPrice, currency)}
                        <span className="text-xs text-ink-400">/{item.unit}</span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-ink-500">
                        {PRICE_SOURCE_LABELS[item.source]}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1"
                          disabled={pending}
                          onClick={() => addFromCatalog(item.catalogItemId)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {editable && adding && (
        <div className="border-b border-ink-100 bg-ink-50/60 p-4">
          <p className="label">New free-text line</p>
          <div className="grid gap-2 sm:grid-cols-12">
            <select
              aria-label="Section"
              className="input sm:col-span-3"
              value={newLine.section}
              onChange={(e) => setNewLine({ ...newLine, section: e.target.value })}
            >
              {QUOTE_SECTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              aria-label="Description"
              className="input sm:col-span-9"
              placeholder="Description"
              value={newLine.description}
              onChange={(e) => setNewLine({ ...newLine, description: e.target.value })}
            />
            <input
              aria-label="Quantity"
              type="number"
              min={0}
              step="any"
              className="input sm:col-span-2"
              placeholder="Qty"
              value={newLine.quantity}
              onChange={(e) => setNewLine({ ...newLine, quantity: e.target.value })}
            />
            <select
              aria-label="Unit"
              className="input sm:col-span-2"
              value={newLine.unit}
              onChange={(e) => setNewLine({ ...newLine, unit: e.target.value })}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <input
              aria-label="Unit price"
              type="number"
              step="any"
              className="input sm:col-span-3"
              placeholder="Unit price"
              value={newLine.unitPrice}
              onChange={(e) => setNewLine({ ...newLine, unitPrice: e.target.value })}
            />
            <input
              aria-label="Discount %"
              type="number"
              min={0}
              max={100}
              step="any"
              className="input sm:col-span-2"
              placeholder="Disc %"
              value={newLine.discountPct}
              onChange={(e) => setNewLine({ ...newLine, discountPct: e.target.value })}
            />
            <div className="flex items-center justify-end gap-2 sm:col-span-3">
              <span className="text-sm tabular-nums text-ink-500">
                {money(draftAmount(newLine), currency)}
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={pending || !newLine.description.trim()}
                onClick={submitNewLine}
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {lines.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="No lines yet"
            hint={
              editable
                ? "Add priced items from the catalog or a free-text line."
                : "This quote has no lines."
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th className="w-2/5">Description</th>
                <th className="text-right">Qty</th>
                <th>Unit</th>
                <th className="text-right">Unit price</th>
                <th className="text-right">Disc %</th>
                <th className="text-right">Total</th>
                {editable && <th className="w-24" />}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <SectionRows
                  key={group.section}
                  section={group.section}
                  lines={group.lines}
                  currency={currency}
                  editable={editable}
                  pending={pending}
                  editingId={editingId}
                  draft={draft}
                  setDraft={setDraft}
                  onStartEdit={startEdit}
                  onCancelEdit={() => setEditingId(null)}
                  onSaveEdit={saveEdit}
                  onDelete={removeLine}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SectionRows({
  section,
  lines,
  currency,
  editable,
  pending,
  editingId,
  draft,
  setDraft,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}: {
  section: string;
  lines: LineDto[];
  currency: string;
  editable: boolean;
  pending: boolean;
  editingId: string | null;
  draft: LineDraft;
  setDraft: (d: LineDraft) => void;
  onStartEdit: (line: LineDto) => void;
  onCancelEdit: () => void;
  onSaveEdit: (lineId: string) => void;
  onDelete: (lineId: string) => void;
}) {
  const cols = editable ? 7 : 6;
  const sectionTotal = lines.reduce((sum, l) => sum + lineAmount(l), 0);

  return (
    <>
      <tr className="bg-ink-50">
        <td
          colSpan={cols - 1}
          className="text-xs font-semibold uppercase tracking-wide text-ink-500"
        >
          {section}
        </td>
        <td className="text-right text-xs font-semibold tabular-nums text-ink-500">
          {money(sectionTotal, currency)}
        </td>
      </tr>
      {lines.map((line) =>
        editable && editingId === line.id ? (
          <tr key={line.id} className="bg-amber-50/40">
            <td>
              <div className="space-y-1.5">
                <select
                  aria-label="Section"
                  className="input"
                  value={draft.section}
                  onChange={(e) => setDraft({ ...draft, section: e.target.value })}
                >
                  {QUOTE_SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Description"
                  className="input"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>
            </td>
            <td>
              <input
                aria-label="Quantity"
                type="number"
                min={0}
                step="any"
                className="input w-20 text-right"
                value={draft.quantity}
                onChange={(e) => setDraft({ ...draft, quantity: e.target.value })}
              />
            </td>
            <td>
              <select
                aria-label="Unit"
                className="input w-24"
                value={draft.unit}
                onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
              >
                {!UNITS.includes(draft.unit as (typeof UNITS)[number]) && (
                  <option value={draft.unit}>{draft.unit}</option>
                )}
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </td>
            <td>
              <input
                aria-label="Unit price"
                type="number"
                step="any"
                className="input w-28 text-right"
                value={draft.unitPrice}
                onChange={(e) => setDraft({ ...draft, unitPrice: e.target.value })}
              />
            </td>
            <td>
              <input
                aria-label="Discount %"
                type="number"
                min={0}
                max={100}
                step="any"
                className="input w-20 text-right"
                value={draft.discountPct}
                onChange={(e) => setDraft({ ...draft, discountPct: e.target.value })}
              />
            </td>
            <td className="text-right tabular-nums">
              {money(draftAmount(draft), currency)}
            </td>
            <td>
              <div className="flex items-center justify-end gap-1">
                <button
                  type="button"
                  title="Save line"
                  className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                  disabled={pending}
                  onClick={() => onSaveEdit(line.id)}
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Cancel"
                  className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100"
                  onClick={onCancelEdit}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </td>
          </tr>
        ) : (
          <tr key={line.id}>
            <td>
              <span className="block text-ink-700">{line.description}</span>
              {line.catalogCode && (
                <span className="font-mono text-xs text-ink-400">{line.catalogCode}</span>
              )}
            </td>
            <td className="text-right tabular-nums">{line.quantity}</td>
            <td className="text-ink-500">{line.unit}</td>
            <td className="text-right tabular-nums">
              {money(line.unitPrice, currency)}
            </td>
            <td className="text-right tabular-nums text-ink-500">
              {line.discountPct > 0 ? `${line.discountPct}%` : "—"}
            </td>
            <td className="text-right font-medium tabular-nums">
              {money(lineAmount(line), currency)}
            </td>
            {editable && (
              <td>
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    title="Edit line"
                    className="rounded-md p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-700"
                    disabled={pending}
                    onClick={() => onStartEdit(line)}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    title="Delete line"
                    className="rounded-md p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                    disabled={pending}
                    onClick={() => onDelete(line.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            )}
          </tr>
        )
      )}
    </>
  );
}
