"use client";

import { addDays } from "date-fns";
import Link from "next/link";
import { useState } from "react";

import { SERVICE_TYPES } from "@/lib/constants";
import { dateInputValue } from "@/lib/format";
import { createQuote } from "../actions";

type CustomerOption = {
  id: string;
  code: string;
  name: string;
  currency: string;
  contacts: { id: string; name: string; jobTitle: string | null }[];
  wells: { id: string; name: string; field: string | null }[];
};

export function NewQuoteForm({ customers }: { customers: CustomerOption[] }) {
  const [customerId, setCustomerId] = useState("");
  const selected = customers.find((c) => c.id === customerId);

  return (
    <form action={createQuote} className="card max-w-2xl space-y-4 p-6">
      <div>
        <label htmlFor="customerId" className="label">
          Customer *
        </label>
        <select
          id="customerId"
          name="customerId"
          required
          className="input"
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
        >
          <option value="">Select a customer…</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.code}) — {c.currency}
            </option>
          ))}
        </select>
      </div>

      {/* key={customerId} remounts the dependent selects when the customer changes */}
      <div className="grid gap-4 sm:grid-cols-2" key={customerId}>
        <div>
          <label htmlFor="contactId" className="label">
            Contact
          </label>
          <select
            id="contactId"
            name="contactId"
            className="input"
            disabled={!selected}
            defaultValue=""
          >
            <option value="">No contact</option>
            {selected?.contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name}
                {contact.jobTitle ? ` — ${contact.jobTitle}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="wellId" className="label">
            Well
          </label>
          <select
            id="wellId"
            name="wellId"
            className="input"
            disabled={!selected}
            defaultValue=""
          >
            <option value="">No well</option>
            {selected?.wells.map((well) => (
              <option key={well.id} value={well.id}>
                {well.name}
                {well.field ? ` (${well.field})` : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="title" className="label">
          Title *
        </label>
        <input
          id="title"
          name="title"
          required
          maxLength={200}
          className="input"
          placeholder="e.g. Surface well test — Catcher North CN-01"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="serviceType" className="label">
            Service type
          </label>
          <select id="serviceType" name="serviceType" className="input" defaultValue="">
            <option value="">Select service type…</option>
            {SERVICE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="validUntil" className="label">
            Valid until
          </label>
          <input
            id="validUntil"
            name="validUntil"
            type="date"
            className="input"
            defaultValue={dateInputValue(addDays(new Date(), 30))}
          />
        </div>
      </div>

      <div>
        <label htmlFor="description" className="label">
          Description
        </label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={4000}
          className="input"
          placeholder="Scope of work, assumptions, exclusions…"
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-ink-100 pt-4">
        <Link href="/quotes" className="btn-secondary">
          Cancel
        </Link>
        <button type="submit" className="btn-primary">
          Create draft quote
        </button>
      </div>
    </form>
  );
}
