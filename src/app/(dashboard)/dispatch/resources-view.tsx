"use client";

// Interactive "who is where" Resources view. Personnel lanes show availability
// windows as a light green underlay with job-assignment bars on top (stable
// color per job); overlapping assignments on the same person are flagged red.
// Equipment lanes show unit commitments. Shares the timeline controls/header
// with the Gantt board; section toggle (Personnel/Equipment/Both) is local.

import clsx from "clsx";
import { AlertTriangle, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { fmtDate } from "@/lib/format";

import {
  barPosition,
  buildTimelineWindow,
  isoToDayNum,
  jobColor,
  rangePosition,
  type AvailabilitySpan,
  type BarPosition,
  type EquipmentLane,
  type PersonLane,
  type ResourceBar,
  type TimelineParams,
  type TimelineWindow,
} from "./timeline";
import {
  LABEL_COL_CLASS,
  TimelineControls,
  TimelineGridCells,
  TimelineHeader,
  timelineMinWidth,
  windowRangeLabel,
} from "./timeline-ui";

const SECTIONS = [
  { value: "both", label: "Both" },
  { value: "people", label: "Personnel" },
  { value: "equipment", label: "Equipment" },
] as const;
type Section = (typeof SECTIONS)[number]["value"];

type ConflictStripe = BarPosition & { label: string };

/** Red stripes where two assignments of the same lane overlap (inclusive). */
function conflictStripes(win: TimelineWindow, bars: ResourceBar[]): ConflictStripe[] {
  const out: ConflictStripe[] = [];
  for (let i = 0; i < bars.length; i++) {
    for (let j = i + 1; j < bars.length; j++) {
      const a = bars[i];
      const b = bars[j];
      if (a.jobId === b.jobId) continue;
      const s = Math.max(isoToDayNum(a.startISO), isoToDayNum(b.startISO));
      const e = Math.min(isoToDayNum(a.endISO), isoToDayNum(b.endISO)) + 1;
      if (e <= s) continue;
      const pos = rangePosition(win, s, e);
      if (pos) out.push({ ...pos, label: `Conflict: ${a.jobNumber} overlaps ${b.jobNumber}` });
    }
  }
  return out;
}

export function ResourcesView({
  timeline,
  people,
  idle,
  equipment,
}: {
  timeline: TimelineParams;
  people: PersonLane[];
  idle: PersonLane[];
  equipment: EquipmentLane[];
}) {
  const win = useMemo(
    () => buildTimelineWindow(timeline),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [timeline.scale, timeline.span, timeline.fromISO]
  );
  const [section, setSection] = useState<Section>("both");
  const [idleOpen, setIdleOpen] = useState(false);

  const showPeople = section !== "equipment";
  const showEquipment = section !== "people";
  const minWidth = timelineMinWidth(win);

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <TimelineControls timeline={timeline} />

        <div className="inline-flex rounded-md border border-ink-300 bg-white p-0.5 shadow-sm">
          {SECTIONS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => setSection(s.value)}
              className={clsx(
                "rounded px-3 py-1.5 text-sm font-medium transition-colors",
                section === s.value ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"
              )}
              aria-pressed={section === s.value}
            >
              {s.label}
            </button>
          ))}
        </div>

        <span className="ml-auto text-sm text-ink-400">{windowRangeLabel(win)}</span>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-emerald-100 ring-1 ring-inset ring-emerald-300" />
          Available (rotation)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-ink-600" />
          Assignment (colored per job)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm border-2 border-red-500 bg-red-500/20" />
          Conflict (double-booked)
        </span>
      </div>

      {/* PERSONNEL */}
      {showPeople && (
        <section className="card overflow-x-auto">
          <div style={{ minWidth }}>
            <TimelineHeader
              win={win}
              label={
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Personnel · {people.length}
                </span>
              }
            />

            {people.length === 0 && idle.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-400">
                No personnel with availability or assignments in this window.
              </p>
            ) : (
              <>
                {people.map((lane) => (
                  <PersonLaneRow key={lane.id} lane={lane} win={win} />
                ))}

                {idle.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIdleOpen((v) => !v)}
                      className="flex w-full items-center gap-2 border-b border-ink-100 bg-ink-50/60 px-3 py-2 text-left hover:bg-ink-100/60"
                      aria-expanded={idleOpen}
                    >
                      <ChevronDown
                        className={clsx(
                          "h-4 w-4 text-ink-400 transition-transform",
                          !idleOpen && "-rotate-90"
                        )}
                      />
                      <span className="text-xs font-medium text-ink-500">
                        No availability in window — {idle.length}{" "}
                        {idle.length === 1 ? "person" : "people"}
                      </span>
                    </button>
                    {idleOpen &&
                      idle.map((lane) => (
                        <PersonLaneRow key={lane.id} lane={lane} win={win} muted />
                      ))}
                  </>
                )}

                {win.scale === "day" && <DayTotalsFooter win={win} people={people} />}
              </>
            )}
          </div>
        </section>
      )}

      {/* EQUIPMENT */}
      {showEquipment && (
        <section className="card overflow-x-auto">
          <div style={{ minWidth }}>
            <TimelineHeader
              win={win}
              label={
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  Equipment · {equipment.length}
                </span>
              }
            />
            {equipment.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-400">
                No equipment committed to jobs in this window.
              </p>
            ) : (
              equipment.map((lane) => (
                <EquipmentLaneRow key={lane.id} lane={lane} win={win} />
              ))
            )}
          </div>
        </section>
      )}

    </div>
  );
}

function AssignmentBar({ bar, pos }: { bar: ResourceBar; pos: BarPosition }) {
  return (
    <Link
      href={`/dispatch/${bar.jobId}`}
      className={clsx(
        "absolute top-1/2 z-10 h-5 -translate-y-1/2 overflow-hidden whitespace-nowrap px-1.5 text-[10px] font-semibold leading-5 text-white hover:opacity-90",
        !pos.clipLeft && "rounded-l",
        !pos.clipRight && "rounded-r"
      )}
      style={{
        left: `${pos.leftPct}%`,
        width: `${pos.widthPct}%`,
        backgroundColor: jobColor(bar.jobId),
      }}
      title={`${bar.jobNumber} — ${bar.jobTitle}${bar.detail ? ` · ${bar.detail}` : ""} (${fmtDate(
        bar.startISO
      )} → ${fmtDate(bar.endISO)})`}
    >
      {pos.clipLeft ? "« " : ""}
      {bar.jobNumber}
      {pos.clipRight ? " »" : ""}
    </Link>
  );
}

function AvailabilityUnderlay({ span, pos }: { span: AvailabilitySpan; pos: BarPosition }) {
  return (
    <div
      className={clsx(
        "absolute inset-y-1 bg-emerald-100/90 ring-1 ring-inset ring-emerald-200",
        !pos.clipLeft && "rounded-l",
        !pos.clipRight && "rounded-r"
      )}
      style={{ left: `${pos.leftPct}%`, width: `${pos.widthPct}%` }}
      title={`Available — ${span.note ?? "rotation"} (${fmtDate(span.startISO)} → ${fmtDate(
        span.endISO
      )})`}
    />
  );
}

function PersonLaneRow({
  lane,
  win,
  muted = false,
}: {
  lane: PersonLane;
  win: TimelineWindow;
  muted?: boolean;
}) {
  const availPos = lane.avail
    .map((a) => ({ span: a, pos: barPosition(win, a.startISO, a.endISO) }))
    .filter((x): x is { span: AvailabilitySpan; pos: BarPosition } => x.pos !== null);
  const barPos = lane.bars
    .map((b) => ({ bar: b, pos: barPosition(win, b.startISO, b.endISO) }))
    .filter((x): x is { bar: ResourceBar; pos: BarPosition } => x.pos !== null);
  const conflicts = conflictStripes(win, lane.bars);

  return (
    <div className="flex border-b border-ink-100 last:border-b-0">
      <div className={clsx(LABEL_COL_CLASS, "min-w-0 px-3 py-1.5")}>
        <p
          className={clsx(
            "flex items-center gap-1.5 truncate text-xs font-semibold",
            muted ? "text-ink-400" : "text-ink-800"
          )}
        >
          {lane.name}
          {conflicts.length > 0 && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-inset ring-red-600/20"
              title="Overlapping assignments in this window"
            >
              <AlertTriangle className="h-3 w-3" /> Conflict
            </span>
          )}
        </p>
        {lane.jobTitle && (
          <p className="truncate text-[11px] text-ink-400">{lane.jobTitle}</p>
        )}
      </div>
      <div className="relative min-h-[2.75rem] flex-1">
        <TimelineGridCells win={win} />
        {availPos.map(({ span, pos }) => (
          <AvailabilityUnderlay key={span.id} span={span} pos={pos} />
        ))}
        {barPos.map(({ bar, pos }) => (
          <AssignmentBar key={bar.id} bar={bar} pos={pos} />
        ))}
        {conflicts.map((c, i) => (
          <div
            key={i}
            className="pointer-events-none absolute inset-y-0.5 z-20 rounded border-2 border-red-500 bg-red-500/20"
            style={{ left: `${c.leftPct}%`, width: `${c.widthPct}%` }}
            title={c.label}
          />
        ))}
      </div>
    </div>
  );
}

function EquipmentLaneRow({ lane, win }: { lane: EquipmentLane; win: TimelineWindow }) {
  const barPos = lane.bars
    .map((b) => ({ bar: b, pos: barPosition(win, b.startISO, b.endISO) }))
    .filter((x): x is { bar: ResourceBar; pos: BarPosition } => x.pos !== null);

  return (
    <div className="flex border-b border-ink-100 last:border-b-0">
      <div className={clsx(LABEL_COL_CLASS, "min-w-0 px-3 py-1.5")}>
        <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-ink-800">
          {lane.assetCode}
          {lane.certExpired && (
            <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600 ring-1 ring-inset ring-red-600/20">
              Cert expired
            </span>
          )}
        </p>
        <p className="truncate text-[11px] text-ink-400">{lane.name}</p>
      </div>
      <div className="relative min-h-[2.5rem] flex-1">
        <TimelineGridCells win={win} />
        {barPos.map(({ bar, pos }) => (
          <AssignmentBar key={bar.id} bar={bar} pos={pos} />
        ))}
      </div>
    </div>
  );
}

/**
 * Day-scale manpower check: per visible day, how many people have an
 * availability window covering it vs how many have at least one assignment.
 */
function DayTotalsFooter({ win, people }: { win: TimelineWindow; people: PersonLane[] }) {
  const cells = win.slots.map((slot) => {
    const dn = isoToDayNum(slot.fromISO);
    const covers = (startISO: string, endISO: string) =>
      isoToDayNum(startISO) <= dn && dn <= isoToDayNum(endISO);
    let available = 0;
    let assigned = 0;
    for (const lane of people) {
      if (lane.avail.some((a) => covers(a.startISO, a.endISO))) available++;
      if (lane.bars.some((b) => covers(b.startISO, b.endISO))) assigned++;
    }
    return { slot, available, assigned };
  });

  return (
    <div className="flex border-t border-ink-200 bg-ink-50/60">
      <div className={clsx(LABEL_COL_CLASS, "px-3 py-1")}>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-600">
          Available
        </p>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-500">
          Assigned
        </p>
      </div>
      <div className="flex flex-1">
        {cells.map(({ slot, available, assigned }) => (
          <div
            key={slot.fromISO}
            className={clsx(
              "border-l border-ink-100 py-1 text-center first:border-l-0",
              slot.isWeekend && "bg-ink-100/50"
            )}
            style={{ width: `${slot.widthPct}%` }}
            title={`${slot.label}: ${available} available, ${assigned} assigned`}
          >
            <p className="text-[10px] font-semibold text-emerald-600">{available}</p>
            <p
              className={clsx(
                "text-[10px] font-semibold",
                assigned > available ? "text-red-600" : "text-ink-600"
              )}
            >
              {assigned}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
