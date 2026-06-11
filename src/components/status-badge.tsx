import clsx from "clsx";
import { fmtStatus } from "@/lib/format";

const TONES: Record<string, string> = {
  // generic
  ACTIVE: "green",
  INACTIVE: "gray",
  PROSPECT: "blue",
  DRAFT: "gray",
  ARCHIVED: "gray",
  // quotes
  SENT: "blue",
  APPROVED: "green",
  REJECTED: "red",
  EXPIRED: "amber",
  CONVERTED: "purple",
  // jobs
  PLANNED: "blue",
  DISPATCHED: "purple",
  IN_PROGRESS: "amber",
  COMPLETED: "green",
  CLOSED: "gray",
  CANCELLED: "red",
  // tickets
  SUBMITTED: "blue",
  INVOICED: "purple",
  // invoices
  ISSUED: "blue",
  PARTIALLY_PAID: "amber",
  PAID: "green",
  OVERDUE: "red",
  VOID: "gray",
  // equipment
  AVAILABLE: "green",
  ON_JOB: "blue",
  MAINTENANCE: "amber",
  OUT_OF_SERVICE: "red",
  // equipment services
  OPEN: "blue",
  // priorities
  LOW: "gray",
  NORMAL: "blue",
  HIGH: "amber",
  URGENT: "red",
};

const TONE_CLASSES: Record<string, string> = {
  gray: "bg-ink-100 text-ink-600 ring-ink-500/20",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  purple: "bg-violet-50 text-violet-700 ring-violet-600/20",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = TONES[status] ?? "gray";
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE_CLASSES[tone],
        className
      )}
    >
      {fmtStatus(status)}
    </span>
  );
}
