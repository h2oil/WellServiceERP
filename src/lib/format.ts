import { format } from "date-fns";

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  GBP: "£",
  EUR: "€",
  RON: "RON ",
};

export function money(amount: number | null | undefined, currency = "USD"): string {
  const n = amount ?? 0;
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${n.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return format(new Date(d), "dd MMM yyyy");
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return format(new Date(d), "dd MMM yyyy HH:mm");
}

export function fmtStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** For <input type="date"> default values. */
export function dateInputValue(d: Date | string | null | undefined): string {
  if (!d) return "";
  return format(new Date(d), "yyyy-MM-dd");
}
