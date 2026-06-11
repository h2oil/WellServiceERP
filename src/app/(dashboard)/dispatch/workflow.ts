// Dispatch module — job status workflow + crew/equipment availability logic.
// Plain server-side module shared by the pages (reads) and actions.ts (writes).
// All status values are derived from src/lib/constants.ts (never hardcoded).

import { differenceInCalendarDays } from "date-fns";

import {
  EQUIPMENT_STATUSES,
  JOB_STATUSES,
  ROLES,
  type Role,
} from "@/lib/constants";
import { fmtDate, fmtStatus } from "@/lib/format";

export type JobStatus = (typeof JOB_STATUSES)[number];
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

// Destructure the canonical tuples so every literal below provably comes from
// constants.ts (a re-ordering there becomes a type error here).
const [PLANNED, DISPATCHED, IN_PROGRESS, COMPLETED, INVOICED, CLOSED, CANCELLED] =
  JOB_STATUSES;
const [AVAILABLE, ON_JOB, MAINTENANCE, OUT_OF_SERVICE] = EQUIPMENT_STATUSES;
const [, MANAGER, DISPATCHER, FIELD_TECH] = ROLES;

export const JOB_STATUS = {
  PLANNED,
  DISPATCHED,
  IN_PROGRESS,
  COMPLETED,
  INVOICED,
  CLOSED,
  CANCELLED,
} as const;

export const EQUIPMENT_STATUS = {
  AVAILABLE,
  ON_JOB,
  MAINTENANCE,
  OUT_OF_SERVICE,
} as const;

/** Roles eligible for crew assignment on a job. */
export const CREW_ROLES: readonly Role[] = [FIELD_TECH, DISPATCHER, MANAGER];

/** Field technician role — always shown as a lane in the resources view. */
export const FIELD_TECH_ROLE: Role = FIELD_TECH;

/** Statuses in which schedule/references and crew/equipment may still change. */
export const EDITABLE_JOB_STATUSES: readonly JobStatus[] = [
  PLANNED,
  DISPATCHED,
  IN_PROGRESS,
];

/** Jobs that keep their equipment committed (block double-assignment). */
export const EQUIPMENT_HOLDING_JOB_STATUSES: readonly JobStatus[] = [
  DISPATCHED,
  IN_PROGRESS,
];

/** "Live" jobs — everything except closed/cancelled (board + crew warnings). */
export const OPEN_JOB_STATUSES: readonly JobStatus[] = [
  PLANNED,
  DISPATCHED,
  IN_PROGRESS,
  COMPLETED,
  INVOICED,
];

export function isJobEditable(status: string): boolean {
  return (EDITABLE_JOB_STATUSES as readonly string[]).includes(status);
}

/**
 * Statuses in which the phase plan is locked. Phases stay editable later than
 * other job fields (through COMPLETED/INVOICED) so the plan can be tidied for
 * forecasting, but never on closed or cancelled jobs.
 */
export const PHASE_LOCKED_JOB_STATUSES: readonly JobStatus[] = [CLOSED, CANCELLED];

export function arePhasesEditable(status: string): boolean {
  return !(PHASE_LOCKED_JOB_STATUSES as readonly string[]).includes(status);
}

// ---------------------------------------------------------------------------
// Status workflow
// ---------------------------------------------------------------------------

export const TRANSITION_ACTIONS = [
  "dispatch",
  "start",
  "complete",
  "close",
  "cancel",
] as const;
export type TransitionAction = (typeof TRANSITION_ACTIONS)[number];

export type JobTransition = {
  action: TransitionAction;
  label: string;
  from: readonly JobStatus[];
  to: JobStatus;
  /** When set, the UI asks for confirmation and styles the button as danger. */
  confirm?: string;
};

export const JOB_TRANSITIONS: readonly JobTransition[] = [
  { action: "dispatch", label: "Dispatch", from: [PLANNED], to: DISPATCHED },
  { action: "start", label: "Start job", from: [DISPATCHED], to: IN_PROGRESS },
  { action: "complete", label: "Complete", from: [IN_PROGRESS], to: COMPLETED },
  { action: "close", label: "Close", from: [COMPLETED, INVOICED], to: CLOSED },
  {
    action: "cancel",
    label: "Cancel job",
    from: [PLANNED, DISPATCHED],
    to: CANCELLED,
    confirm: "Cancel this job? Assigned equipment will be released.",
  },
];

/** Transitions valid from the given current status (render only these). */
export function transitionsFor(status: string): JobTransition[] {
  return JOB_TRANSITIONS.filter((t) => (t.from as readonly string[]).includes(status));
}

// ---------------------------------------------------------------------------
// Date-window overlap helpers (null = open-ended)
// ---------------------------------------------------------------------------

export type DateWindow = { start: Date | null; end: Date | null };

export function rangesOverlap(a: DateWindow, b: DateWindow): boolean {
  const aStart = a.start?.getTime() ?? -Infinity;
  const aEnd = a.end?.getTime() ?? Infinity;
  const bStart = b.start?.getTime() ?? -Infinity;
  const bEnd = b.end?.getTime() ?? Infinity;
  return aStart <= bEnd && bStart <= aEnd;
}

type JobWindowSource = { scheduledStart: Date | null; scheduledEnd: Date | null };

export function jobWindow(job: JobWindowSource): DateWindow {
  return { start: job.scheduledStart, end: job.scheduledEnd };
}

export type AssignmentWithJob = {
  fromDate: Date | null;
  toDate: Date | null;
  job: JobWindowSource & { id: string; number: string; status: string };
};

/** Effective window of an assignment: its own dates, falling back to the job's. */
export function assignmentWindow(a: AssignmentWithJob): DateWindow {
  return {
    start: a.fromDate ?? a.job.scheduledStart,
    end: a.toDate ?? a.job.scheduledEnd,
  };
}

export function windowLabel(w: DateWindow): string {
  return `${fmtDate(w.start)} → ${fmtDate(w.end)}`;
}

// ---------------------------------------------------------------------------
// Crew double-booking + equipment availability
// ---------------------------------------------------------------------------

/**
 * Human-readable double-booking warnings for a user. `assignments` must be the
 * user's assignments on OTHER non-closed/cancelled jobs.
 */
export function crewConflicts(
  assignments: AssignmentWithJob[],
  window: DateWindow
): string[] {
  return assignments
    .filter((a) => rangesOverlap(assignmentWindow(a), window))
    .map(
      (a) =>
        `${a.job.number} (${fmtStatus(a.job.status)}, ${windowLabel(assignmentWindow(a))})`
    );
}

export const CERT_WARNING_DAYS = 30;

export type CertWarning = { level: "expired" | "expiring"; message: string };

/** Warning when a certification is expired or expires within 30 days. */
export function certWarning(
  certificationExpiry: Date | null,
  now: Date = new Date()
): CertWarning | null {
  if (!certificationExpiry) return null;
  const days = differenceInCalendarDays(certificationExpiry, now);
  if (days < 0) {
    return {
      level: "expired",
      message: `Certification expired ${fmtDate(certificationExpiry)}`,
    };
  }
  if (days <= CERT_WARNING_DAYS) {
    return {
      level: "expiring",
      message: `Certification expires ${fmtDate(certificationExpiry)} (${days}d)`,
    };
  }
  return null;
}

export type EquipmentAvailability = {
  status: string;
  certificationExpiry: Date | null;
  jobAssignments: AssignmentWithJob[];
};

/**
 * Reason a unit cannot be assigned for the given window, or null if it can.
 * `jobAssignments` must be pre-filtered to OTHER jobs whose status is in
 * EQUIPMENT_HOLDING_JOB_STATUSES (DISPATCHED / IN_PROGRESS).
 */
export function equipmentBlockReason(
  unit: EquipmentAvailability,
  window: DateWindow,
  now: Date = new Date()
): string | null {
  if (unit.status === EQUIPMENT_STATUS.OUT_OF_SERVICE) return "Unit is out of service";
  if (unit.status === EQUIPMENT_STATUS.MAINTENANCE) return "Unit is in maintenance";
  if (unit.certificationExpiry && unit.certificationExpiry.getTime() < now.getTime()) {
    return `Certification expired ${fmtDate(unit.certificationExpiry)}`;
  }
  const conflict = unit.jobAssignments.find((a) =>
    rangesOverlap(assignmentWindow(a), window)
  );
  if (conflict) {
    return `On ${conflict.job.number} (${fmtStatus(conflict.job.status)}, ${windowLabel(
      assignmentWindow(conflict)
    )})`;
  }
  return null;
}
