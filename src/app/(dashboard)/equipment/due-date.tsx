import { fmtDate } from "@/lib/format";

import { dateUrgency, URGENCY_CLASSES } from "./lib";

/**
 * Compliance date rendered with color coding: red when in the past, amber
 * when within `soonDays`, muted em-dash when missing.
 */
export function DueDate({
  date,
  soonDays = 30,
}: {
  date: Date | null | undefined;
  soonDays?: number;
}) {
  const urgency = dateUrgency(date, soonDays);
  return <span className={URGENCY_CLASSES[urgency]}>{fmtDate(date)}</span>;
}
