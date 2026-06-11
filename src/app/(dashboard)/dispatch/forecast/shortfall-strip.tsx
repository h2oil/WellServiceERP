import clsx from "clsx";

export type StripDay = {
  iso: string; // YYYY-MM-DD
  monthLabel: string | null; // rendered above the first day of each month
  tip: string; // tooltip: date, needed, available, shortfall
  shortfall: number; // supply − demand (negative = understaffed)
  isToday: boolean;
};

/**
 * The Excel planner's conditional-format row: one cell per day, colored by
 * staffing balance — emerald (surplus), amber (exactly covered), red
 * (understaffed, showing the gap). Horizontally scrollable; today outlined.
 */
export function ShortfallStrip({ days }: { days: StripDay[] }) {
  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex w-max pr-12">
        {days.map((d) => (
          <div key={d.iso} className="w-7 flex-none">
            <div className="relative h-4">
              {d.monthLabel && (
                <span className="absolute left-0 top-0 whitespace-nowrap text-[10px] font-semibold uppercase tracking-wide text-ink-500">
                  {d.monthLabel}
                </span>
              )}
            </div>
            <div
              title={d.tip}
              className={clsx(
                "mx-px flex h-8 cursor-default items-center justify-center rounded-sm text-[10px] font-bold",
                d.shortfall > 0 && "bg-emerald-200 text-emerald-200",
                d.shortfall === 0 && "bg-amber-300 text-amber-300",
                d.shortfall < 0 && "bg-red-600 text-white",
                d.isToday && "outline outline-2 -outline-offset-1 outline-ink-900"
              )}
            >
              {d.shortfall < 0 ? d.shortfall : ""}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-200" /> Surplus
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-300" /> Exactly covered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-red-600" /> Understaffed (gap shown)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-200 outline outline-2 -outline-offset-1 outline-ink-900" />{" "}
          Today
        </span>
      </div>
    </div>
  );
}
