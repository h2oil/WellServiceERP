// Client-safe shared helpers for the Field Tickets module.
// No server-only imports here (this file is imported by client components).

import { JOB_STATUSES, TICKET_STATUSES } from "@/lib/constants";

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const [
  TICKET_DRAFT,
  TICKET_SUBMITTED,
  TICKET_APPROVED,
  TICKET_REJECTED,
  TICKET_INVOICED,
] = TICKET_STATUSES;

/** Statuses in which billable line items may be edited. */
export const LINE_EDITABLE_STATUSES: readonly TicketStatus[] = [TICKET_DRAFT, TICKET_REJECTED];

/**
 * Statuses in which well-test readings may be edited — field data can still be
 * corrected while a ticket is awaiting approval.
 */
export const READING_EDITABLE_STATUSES: readonly TicketStatus[] = [
  TICKET_DRAFT,
  TICKET_REJECTED,
  TICKET_SUBMITTED,
];

/** Statuses in which the customer signature can be (re)captured. */
export const SIGNABLE_STATUSES: readonly TicketStatus[] = READING_EDITABLE_STATUSES;

/** Statuses from which a ticket can be submitted for approval. */
export const SUBMITTABLE_STATUSES: readonly TicketStatus[] = [TICKET_DRAFT, TICKET_REJECTED];

/** Jobs that can still receive new field tickets. */
export const OPEN_JOB_STATUSES = JOB_STATUSES.filter(
  (s) => s !== "CLOSED" && s !== "CANCELLED"
);

export function statusIn(status: string, list: readonly string[]): boolean {
  return list.includes(status);
}

// ---------------------------------------------------------------------------
// Line items
// ---------------------------------------------------------------------------

export type TicketLineInput = {
  catalogItemId: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
};

/** Catalog item with customer-resolved pricing, as returned by the picker action. */
export type CatalogPrice = {
  catalogItemId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  discountPct: number;
  sourceLabel: string;
};

// ---------------------------------------------------------------------------
// Well test readings
// ---------------------------------------------------------------------------

export const READING_NUMERIC_FIELDS = [
  { key: "chokeSize", label: 'Choke (1/64")' },
  { key: "whp", label: "WHP (psi)" },
  { key: "wht", label: "WHT (°F)" },
  { key: "sepPressure", label: "Sep P (psi)" },
  { key: "sepTemp", label: "Sep T (°F)" },
  { key: "oilRate", label: "Oil (bbl/d)" },
  { key: "gasRate", label: "Gas (MMscf/d)" },
  { key: "waterRate", label: "Water (bbl/d)" },
  { key: "gor", label: "GOR (scf/bbl)" },
  { key: "bsw", label: "BS&W (%)" },
  { key: "sandRate", label: "Sand" },
  { key: "h2s", label: "H2S (ppm)" },
  { key: "co2", label: "CO2 (%)" },
] as const;

export type ReadingNumericField = (typeof READING_NUMERIC_FIELDS)[number]["key"];

export type WellTestReadingInput = {
  /** ISO timestamp */
  recordedAt: string;
  notes: string | null;
} & Record<ReadingNumericField, number | null>;
