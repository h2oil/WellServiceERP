// Central constants for string-backed enums (SQLite has no native enums).

export const ROLES = [
  "ADMIN",
  "MANAGER",
  "DISPATCHER",
  "FIELD_TECH",
  "FINANCE",
  "VIEWER",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrator",
  MANAGER: "Operations Manager",
  DISPATCHER: "Dispatcher",
  FIELD_TECH: "Field Technician",
  FINANCE: "Finance",
  VIEWER: "Viewer",
};

export const CURRENCIES = ["USD", "GBP", "EUR", "RON"] as const;
export type Currency = (typeof CURRENCIES)[number];

// UK VAT treatment (offshore beyond 12nm is typically outside the scope of UK
// VAT; cross-border B2B services are often reverse charge).
export const TAX_TREATMENTS = [
  "STANDARD",
  "REVERSE_CHARGE",
  "OUTSIDE_SCOPE",
  "ZERO_RATED",
] as const;

export const TAX_TREATMENT_LABELS: Record<(typeof TAX_TREATMENTS)[number], string> = {
  STANDARD: "Standard VAT",
  REVERSE_CHARGE: "Reverse charge",
  OUTSIDE_SCOPE: "Outside scope",
  ZERO_RATED: "Zero rated",
};

export const SERVICE_TYPES = [
  "Surface Well Testing",
  "Drill Stem Testing",
  "Early Production Facility",
  "Flowback & Clean-up",
  "Sand Management",
  "Nitrogen Services",
  "Coiled Tubing",
  "Slickline Services",
  "Cementing",
  "Stimulation",
  "Completions",
  "Downhole Gauges",
  "Fluid Sampling & PVT",
  "Reservoir Engineering",
  "Well Site Supervision",
  "Equipment Rental",
  "Other",
] as const;

export const CATALOG_CATEGORIES = [
  "SERVICE",
  "EQUIPMENT",
  "PERSONNEL",
  "CONSUMABLE",
  "DISBURSEMENT",
] as const;

export const UNITS = ["day", "hour", "each", "week", "month", "km", "run", "lot"] as const;

export const EQUIPMENT_CATEGORIES = [
  "Test Separator",
  "Surge Tank",
  "Gauge Tank",
  "Choke Manifold",
  "Flare Boom",
  "Burner Head",
  "Steam Exchanger",
  "Sand Filter",
  "Sand Cyclone",
  "ESD System",
  "Data Acquisition",
  "Downhole Gauge",
  "Laboratory Cabin",
  "Pipework & Hoses",
  "Nitrogen Unit",
  "Other",
] as const;

export const CUSTOMER_STATUSES = ["ACTIVE", "PROSPECT", "INACTIVE"] as const;
export const QUOTE_STATUSES = [
  "DRAFT",
  "SENT",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
  "CONVERTED",
] as const;
export const JOB_STATUSES = [
  "PLANNED",
  "DISPATCHED",
  "IN_PROGRESS",
  "COMPLETED",
  "INVOICED",
  "CLOSED",
  "CANCELLED",
] as const;
export const JOB_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;

// Activity phases within a job (Gantt segments + crew demand forecasting).
export const PHASE_TYPES = [
  "Mobilization",
  "Transit",
  "Rig Up",
  "Operate",
  "Drilling Support",
  "Well Test",
  "Frac",
  "Flowback",
  "Rig Down",
  "Move",
  "Demobilization",
  "Standby",
  "Yard",
  "Other",
] as const;

// Stable hex colors per phase for Gantt bars and forecast charts.
export const PHASE_COLORS: Record<string, string> = {
  Mobilization: "#0ea5e9",
  Transit: "#38bdf8",
  "Rig Up": "#f59e0b",
  Operate: "#16a34a",
  "Drilling Support": "#15803d",
  "Well Test": "#dc2626",
  Frac: "#9333ea",
  Flowback: "#db2777",
  "Rig Down": "#d97706",
  Move: "#64748b",
  Demobilization: "#0891b2",
  Standby: "#a8a29e",
  Yard: "#94a3b8",
  Other: "#6b7280",
};
export const PHASE_FALLBACK_COLOR = "#6b7280";
export const TICKET_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "INVOICED",
] as const;
export const INVOICE_STATUSES = [
  "DRAFT",
  "ISSUED",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "VOID",
] as const;
export const EQUIPMENT_STATUSES = [
  "AVAILABLE",
  "ON_JOB",
  "MAINTENANCE",
  "OUT_OF_SERVICE",
] as const;
export const EQUIPMENT_SERVICE_TYPES = [
  "INSPECTION",
  "REPAIR",
  "MAINTENANCE",
  "CERTIFICATION",
] as const;
export const EQUIPMENT_SERVICE_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;
export const PAYMENT_METHODS = ["BANK_TRANSFER", "CHEQUE", "CARD", "OTHER"] as const;

export const COMPANY = {
  name: "H2Oil Well Services",
  tagline: "Well Testing & Upstream Services",
  address: "Aberdeen, United Kingdom",
  email: "info@h2oil.co.uk",
  website: "h2oil.co.uk",
} as const;
