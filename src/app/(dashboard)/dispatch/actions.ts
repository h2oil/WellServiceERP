"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { JOB_PRIORITIES, SERVICE_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtStatus } from "@/lib/format";
import { nextNumber } from "@/lib/numbering";
import { requireWrite } from "@/lib/rbac";
import {
  CREW_ROLES,
  EQUIPMENT_HOLDING_JOB_STATUSES,
  EQUIPMENT_STATUS,
  JOB_STATUS,
  JOB_TRANSITIONS,
  TRANSITION_ACTIONS,
  equipmentBlockReason,
  isJobEditable,
  type DateWindow,
} from "./workflow";

// ---------------------------------------------------------------------------
// Form helpers
// ---------------------------------------------------------------------------

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

const optionalDate = z
  .string()
  .transform((v) => (v ? new Date(v) : null))
  .refine((d) => d === null || !Number.isNaN(d.getTime()), { message: "Invalid date" });

function firstError(error: z.ZodError): string {
  return error.errors[0]?.message ?? "Invalid input";
}

const dateOrderRule = {
  check: (d: { scheduledStart?: Date | null; scheduledEnd?: Date | null }) =>
    !d.scheduledStart || !d.scheduledEnd || d.scheduledEnd >= d.scheduledStart,
  message: "Scheduled end must be on or after scheduled start",
};

// ---------------------------------------------------------------------------
// Create job
// ---------------------------------------------------------------------------

const createJobSchema = z
  .object({
    customerId: z.string().min(1, "Customer is required"),
    wellId: z.string(),
    title: z.string().min(1, "Title is required"),
    serviceType: z.enum(SERVICE_TYPES),
    priority: z.enum(JOB_PRIORITIES),
    scheduledStart: optionalDate,
    scheduledEnd: optionalDate,
    location: z.string(),
    poNumber: z.string(),
    afeNumber: z.string(),
    costCenter: z.string(),
    description: z.string(),
  })
  .refine(dateOrderRule.check, { message: dateOrderRule.message });

export async function createJob(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = createJobSchema.safeParse({
    customerId: str(formData, "customerId"),
    wellId: str(formData, "wellId"),
    title: str(formData, "title"),
    serviceType: str(formData, "serviceType"),
    priority: str(formData, "priority"),
    scheduledStart: str(formData, "scheduledStart"),
    scheduledEnd: str(formData, "scheduledEnd"),
    location: str(formData, "location"),
    poNumber: str(formData, "poNumber"),
    afeNumber: str(formData, "afeNumber"),
    costCenter: str(formData, "costCenter"),
    description: str(formData, "description"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));
  const data = parsed.data;

  const customer = await prisma.customer.findUnique({ where: { id: data.customerId } });
  if (!customer) throw new Error("Customer not found");

  let wellId: string | null = null;
  if (data.wellId) {
    const well = await prisma.well.findUnique({ where: { id: data.wellId } });
    if (!well || well.customerId !== customer.id) {
      throw new Error("Selected well does not belong to the selected customer");
    }
    wellId = well.id;
  }

  const number = await nextNumber("job");
  const job = await prisma.job.create({
    data: {
      number,
      customerId: customer.id,
      wellId,
      title: data.title,
      serviceType: data.serviceType,
      status: JOB_STATUS.PLANNED,
      priority: data.priority,
      scheduledStart: data.scheduledStart,
      scheduledEnd: data.scheduledEnd,
      location: data.location || null,
      poNumber: data.poNumber || null,
      afeNumber: data.afeNumber || null,
      costCenter: data.costCenter || null,
      description: data.description || null,
    },
  });

  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "CREATED",
    detail: `${job.number} — ${job.title} for ${customer.name}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  redirect(`/dispatch/${job.id}`);
}

// ---------------------------------------------------------------------------
// Update schedule & references (only before COMPLETED)
// ---------------------------------------------------------------------------

const updateJobSchema = z
  .object({
    jobId: z.string().min(1),
    scheduledStart: optionalDate,
    scheduledEnd: optionalDate,
    location: z.string(),
    poNumber: z.string(),
    afeNumber: z.string(),
    costCenter: z.string(),
  })
  .refine(dateOrderRule.check, { message: dateOrderRule.message });

export async function updateJobDetails(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = updateJobSchema.safeParse({
    jobId: str(formData, "jobId"),
    scheduledStart: str(formData, "scheduledStart"),
    scheduledEnd: str(formData, "scheduledEnd"),
    location: str(formData, "location"),
    poNumber: str(formData, "poNumber"),
    afeNumber: str(formData, "afeNumber"),
    costCenter: str(formData, "costCenter"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));
  const data = parsed.data;

  const job = await prisma.job.findUnique({ where: { id: data.jobId } });
  if (!job) throw new Error("Job not found");
  if (!isJobEditable(job.status)) {
    throw new Error(`A ${fmtStatus(job.status)} job can no longer be edited`);
  }

  await prisma.job.update({
    where: { id: job.id },
    data: {
      scheduledStart: data.scheduledStart,
      scheduledEnd: data.scheduledEnd,
      location: data.location || null,
      poNumber: data.poNumber || null,
      afeNumber: data.afeNumber || null,
      costCenter: data.costCenter || null,
    },
  });

  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "UPDATED",
    detail: `${job.number}: schedule & references updated`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${job.id}`);
}

// ---------------------------------------------------------------------------
// Crew assignment
// ---------------------------------------------------------------------------

const assignCrewSchema = z
  .object({
    jobId: z.string().min(1),
    userId: z.string().min(1, "Select a crew member"),
    roleOnJob: z.string().transform((v) => v || "Operator"),
    fromDate: optionalDate,
    toDate: optionalDate,
  })
  .refine((d) => !d.fromDate || !d.toDate || d.toDate >= d.fromDate, {
    message: "To date must be on or after from date",
  });

export async function assignCrew(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = assignCrewSchema.safeParse({
    jobId: str(formData, "jobId"),
    userId: str(formData, "userId"),
    roleOnJob: str(formData, "roleOnJob"),
    fromDate: str(formData, "fromDate"),
    toDate: str(formData, "toDate"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));
  const data = parsed.data;

  const job = await prisma.job.findUnique({ where: { id: data.jobId } });
  if (!job) throw new Error("Job not found");
  if (!isJobEditable(job.status)) {
    throw new Error(`Crew cannot be changed on a ${fmtStatus(job.status)} job`);
  }

  const user = await prisma.user.findUnique({ where: { id: data.userId } });
  if (!user || !user.isActive) throw new Error("User not found or inactive");
  if (!(CREW_ROLES as readonly string[]).includes(user.role)) {
    throw new Error("Only field technicians, dispatchers and managers can be assigned");
  }

  const existing = await prisma.jobAssignment.findUnique({
    where: { jobId_userId: { jobId: job.id, userId: user.id } },
  });
  if (existing) throw new Error(`${user.name ?? "User"} is already assigned to this job`);

  await prisma.jobAssignment.create({
    data: {
      jobId: job.id,
      userId: user.id,
      roleOnJob: data.roleOnJob,
      fromDate: data.fromDate,
      toDate: data.toDate,
    },
  });

  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "CREW_ASSIGNED",
    detail: `${user.name ?? user.email} assigned to ${job.number} as ${data.roleOnJob}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${job.id}`);
}

export async function removeCrew(formData: FormData) {
  const session = await requireWrite("dispatch");

  const assignmentId = str(formData, "assignmentId");
  if (!assignmentId) throw new Error("Missing assignment");

  const assignment = await prisma.jobAssignment.findUnique({
    where: { id: assignmentId },
    include: { job: true, user: true },
  });
  if (!assignment) throw new Error("Assignment not found");
  if (!isJobEditable(assignment.job.status)) {
    throw new Error(`Crew cannot be changed on a ${fmtStatus(assignment.job.status)} job`);
  }

  await prisma.jobAssignment.delete({ where: { id: assignment.id } });

  await logActivity({
    entityType: "Job",
    entityId: assignment.jobId,
    action: "CREW_REMOVED",
    detail: `${assignment.user.name ?? assignment.user.email} removed from ${assignment.job.number}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${assignment.jobId}`);
}

// ---------------------------------------------------------------------------
// Equipment assignment (availability re-validated server-side)
// ---------------------------------------------------------------------------

const assignEquipmentSchema = z
  .object({
    jobId: z.string().min(1),
    equipmentId: z.string().min(1, "Select a unit"),
    fromDate: optionalDate,
    toDate: optionalDate,
  })
  .refine((d) => !d.fromDate || !d.toDate || d.toDate >= d.fromDate, {
    message: "To date must be on or after from date",
  });

export async function assignEquipment(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = assignEquipmentSchema.safeParse({
    jobId: str(formData, "jobId"),
    equipmentId: str(formData, "equipmentId"),
    fromDate: str(formData, "fromDate"),
    toDate: str(formData, "toDate"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));
  const data = parsed.data;

  const job = await prisma.job.findUnique({ where: { id: data.jobId } });
  if (!job) throw new Error("Job not found");
  if (!isJobEditable(job.status)) {
    throw new Error(`Equipment cannot be changed on a ${fmtStatus(job.status)} job`);
  }

  const unit = await prisma.equipment.findUnique({
    where: { id: data.equipmentId },
    include: {
      jobAssignments: {
        where: {
          jobId: { not: job.id },
          job: { status: { in: [...EQUIPMENT_HOLDING_JOB_STATUSES] } },
        },
        include: {
          job: {
            select: {
              id: true,
              number: true,
              status: true,
              scheduledStart: true,
              scheduledEnd: true,
            },
          },
        },
      },
    },
  });
  if (!unit) throw new Error("Equipment not found");

  const existing = await prisma.jobEquipment.findUnique({
    where: { jobId_equipmentId: { jobId: job.id, equipmentId: unit.id } },
  });
  if (existing) throw new Error(`${unit.assetCode} is already assigned to this job`);

  const window: DateWindow = {
    start: data.fromDate ?? job.scheduledStart,
    end: data.toDate ?? job.scheduledEnd,
  };
  const blocked = equipmentBlockReason(unit, window);
  if (blocked) throw new Error(`Cannot assign ${unit.assetCode}: ${blocked}`);

  await prisma.jobEquipment.create({
    data: {
      jobId: job.id,
      equipmentId: unit.id,
      fromDate: data.fromDate,
      toDate: data.toDate,
    },
  });

  // Joining an already-dispatched/in-progress job commits the unit immediately.
  if ((EQUIPMENT_HOLDING_JOB_STATUSES as readonly string[]).includes(job.status)) {
    await prisma.equipment.update({
      where: { id: unit.id },
      data: { status: EQUIPMENT_STATUS.ON_JOB },
    });
  }

  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "EQUIPMENT_ASSIGNED",
    detail: `${unit.assetCode} ${unit.name} assigned to ${job.number}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${job.id}`);
}

export async function removeEquipment(formData: FormData) {
  const session = await requireWrite("dispatch");

  const jobEquipmentId = str(formData, "jobEquipmentId");
  if (!jobEquipmentId) throw new Error("Missing equipment assignment");

  const link = await prisma.jobEquipment.findUnique({
    where: { id: jobEquipmentId },
    include: { job: true, equipment: true },
  });
  if (!link) throw new Error("Equipment assignment not found");
  if (!isJobEditable(link.job.status)) {
    throw new Error(`Equipment cannot be changed on a ${fmtStatus(link.job.status)} job`);
  }

  await prisma.jobEquipment.delete({ where: { id: link.id } });

  // Free the unit if this job was holding it and no other active job needs it.
  if (link.equipment.status === EQUIPMENT_STATUS.ON_JOB) {
    const otherActive = await prisma.jobEquipment.count({
      where: {
        equipmentId: link.equipmentId,
        jobId: { not: link.jobId },
        job: { status: { in: [...EQUIPMENT_HOLDING_JOB_STATUSES] } },
      },
    });
    if (otherActive === 0) {
      await prisma.equipment.update({
        where: { id: link.equipmentId },
        data: { status: EQUIPMENT_STATUS.AVAILABLE },
      });
    }
  }

  await logActivity({
    entityType: "Job",
    entityId: link.jobId,
    action: "EQUIPMENT_REMOVED",
    detail: `${link.equipment.assetCode} removed from ${link.job.number}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${link.jobId}`);
}

// ---------------------------------------------------------------------------
// Status workflow
// ---------------------------------------------------------------------------

/**
 * Release a job's units back to AVAILABLE — unless a unit is held by ANOTHER
 * job that is currently DISPATCHED/IN_PROGRESS, or is not ON_JOB (e.g. was
 * moved to MAINTENANCE in the meantime). Returns the number released.
 */
async function releaseEquipment(jobId: string): Promise<number> {
  const assigned = await prisma.jobEquipment.findMany({
    where: { jobId },
    include: { equipment: true },
  });

  let released = 0;
  for (const link of assigned) {
    if (link.equipment.status !== EQUIPMENT_STATUS.ON_JOB) continue;
    const otherActive = await prisma.jobEquipment.count({
      where: {
        equipmentId: link.equipmentId,
        jobId: { not: jobId },
        job: { status: { in: [...EQUIPMENT_HOLDING_JOB_STATUSES] } },
      },
    });
    if (otherActive === 0) {
      await prisma.equipment.update({
        where: { id: link.equipmentId },
        data: { status: EQUIPMENT_STATUS.AVAILABLE },
      });
      released += 1;
    }
  }
  return released;
}

const transitionSchema = z.object({
  jobId: z.string().min(1),
  transition: z.enum(TRANSITION_ACTIONS),
});

export async function transitionJob(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = transitionSchema.safeParse({
    jobId: str(formData, "jobId"),
    transition: str(formData, "transition"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));

  const job = await prisma.job.findUnique({
    where: { id: parsed.data.jobId },
    include: { equipment: true },
  });
  if (!job) throw new Error("Job not found");

  const def = JOB_TRANSITIONS.find((t) => t.action === parsed.data.transition);
  if (!def) throw new Error("Unknown transition");
  if (!(def.from as readonly string[]).includes(job.status)) {
    throw new Error(
      `Cannot ${def.label.toLowerCase()} a job that is ${fmtStatus(job.status)}`
    );
  }

  const update: { status: string; actualStart?: Date; actualEnd?: Date } = {
    status: def.to,
  };
  if (def.to === JOB_STATUS.IN_PROGRESS && !job.actualStart) update.actualStart = new Date();
  if (def.to === JOB_STATUS.COMPLETED && !job.actualEnd) update.actualEnd = new Date();

  await prisma.job.update({ where: { id: job.id }, data: update });

  let equipmentNote = "";
  if (def.to === JOB_STATUS.DISPATCHED && job.equipment.length > 0) {
    await prisma.equipment.updateMany({
      where: { id: { in: job.equipment.map((e) => e.equipmentId) } },
      data: { status: EQUIPMENT_STATUS.ON_JOB },
    });
    equipmentNote = `; ${job.equipment.length} unit(s) set to On Job`;
  }
  if (def.to === JOB_STATUS.COMPLETED || def.to === JOB_STATUS.CANCELLED) {
    const released = await releaseEquipment(job.id);
    if (released > 0) equipmentNote = `; ${released} unit(s) released to Available`;
  }

  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "STATUS_CHANGED",
    detail: `${job.number}: ${fmtStatus(job.status)} → ${fmtStatus(def.to)}${equipmentNote}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch");
  revalidatePath(`/dispatch/${job.id}`);
}
