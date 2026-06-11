"use client";

import clsx from "clsx";

export type MatrixWeek = {
  startIso: string; // YYYY-MM-DD of the first day of the week column
  label: string; // e.g. "28 Jul"
};

export type MatrixCell = {
  availableDays: number; // days within the week covered by an availability window
  jobNumbers: string[]; // jobs with an assignment touching the week (overrides available)
  tip: string;
};

export type MatrixPerson = {
  id: string;
  name: string;
  jobTitle: string | null;
  cells: MatrixCell[]; // one per week
};

export type MatrixWeekTotals = {
  available: number; // max daily available within the week
  needed: number; // max daily demand within the week
};

function shortJob(jobNumbers: string[]): string {
  // "JOB-2026-0004" → "0004"; "+" marks multiple jobs in the same week.
  const first = jobNumbers[0]?.replace(/^JOB-\d{4}-/, "") ?? "";
  return jobNumbers.length > 1 ? `${first}+` : first;
}

/**
 * Bottom half of the Excel planner: personnel down the side, weeks across the
 * top. Light green = available at least one day that week, dark green with the
 * job number = assigned (assignment overrides availability), gray = off.
 * Footer compares weekly availability against weekly crew demand.
 */
export function AvailabilityMatrix({
  weeks,
  people,
  totals,
}: {
  weeks: MatrixWeek[];
  people: MatrixPerson[];
  totals: MatrixWeekTotals[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[180px] border-b border-ink-200 bg-ink-50 px-3 py-2 text-left font-semibold uppercase tracking-wide text-ink-500">
              Personnel
            </th>
            {weeks.map((w) => (
              <th
                key={w.startIso}
                className="min-w-[52px] border-b border-ink-200 bg-ink-50 px-1 py-2 text-center font-medium text-ink-500"
              >
                {w.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id}>
              <td className="sticky left-0 z-10 border-b border-ink-100 bg-white px-3 py-1.5">
                <span className="block font-medium text-ink-900">{p.name}</span>
                {p.jobTitle && <span className="block text-[10px] text-ink-400">{p.jobTitle}</span>}
              </td>
              {p.cells.map((c, i) => {
                const assigned = c.jobNumbers.length > 0;
                const available = c.availableDays > 0;
                return (
                  <td key={weeks[i].startIso} className="border-b border-ink-100 p-0.5">
                    <div
                      title={c.tip}
                      className={clsx(
                        "flex h-7 cursor-default items-center justify-center rounded text-[10px] font-semibold",
                        assigned
                          ? "bg-emerald-600 text-white"
                          : available
                            ? "bg-emerald-100 text-emerald-100"
                            : "bg-ink-100 text-ink-100"
                      )}
                    >
                      {assigned ? shortJob(c.jobNumbers) : ""}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="sticky left-0 z-10 border-t border-ink-200 bg-ink-50 px-3 py-2 font-semibold text-ink-700">
              Total available
            </td>
            {totals.map((t, i) => (
              <td
                key={weeks[i].startIso}
                className="border-t border-ink-200 bg-ink-50 px-1 py-2 text-center font-semibold text-ink-700"
              >
                {t.available}
              </td>
            ))}
          </tr>
          <tr>
            <td className="sticky left-0 z-10 bg-ink-50 px-3 py-2 font-semibold text-ink-700">
              Needed
            </td>
            {totals.map((t, i) => (
              <td
                key={weeks[i].startIso}
                className={clsx(
                  "px-1 py-2 text-center font-semibold",
                  t.needed > t.available ? "bg-red-50 text-red-700" : "bg-ink-50 text-ink-600"
                )}
              >
                {t.needed}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <div className="mt-2 flex flex-wrap items-center gap-4 px-1 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-100" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-600" /> Assigned (job no.)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-ink-100" /> Off rotation
        </span>
      </div>
    </div>
  );
}
