"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_SERVICE_TYPES,
  EQUIPMENT_STATUSES,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { requireWrite } from "@/lib/rbac";

import type { EquipmentFormState } from "./lib";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Read a trimmed string field from FormData; blank values become undefined. */
function field(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input.";
}

// ---------------------------------------------------------------------------
// Equipment units
// ---------------------------------------------------------------------------

const equipmentSchema = z.object({
  assetCode: z
    .string({ required_error: "Asset code is required." })
    .min(1, "Asset code is required."),
  name: z.string({ required_error: "Name is required." }).min(1, "Name is required."),
  category: z.enum(EQUIPMENT_CATEGORIES, {
    errorMap: () => ({ message: "Select a valid category." }),
  }),
  status: z.enum(EQUIPMENT_STATUSES, {
    errorMap: () => ({ message: "Select a valid status." }),
  }),
  manufacturer: z.string().optional(),
  serialNumber: z.string().optional(),
  baseLocation: z.string().optional(),
  dayRate: z.coerce
    .number({ invalid_type_error: "Day rate must be a number." })
    .min(0, "Day rate cannot be negative.")
    .optional(),
  pressureRating: z.string().optional(),
  certificationExpiry: z.coerce
    .date({ invalid_type_error: "Certification expiry must be a valid date." })
    .optional(),
  lastInspection: z.coerce
    .date({ invalid_type_error: "Last inspection must be a valid date." })
    .optional(),
  nextInspectionDue: z.coerce
    .date({ invalid_type_error: "Next inspection due must be a valid date." })
    .optional(),
  notes: z.string().optional(),
});

function equipmentInput(formData: FormData) {
  return {
    assetCode: field(formData, "assetCode"),
    name: field(formData, "name"),
    category: field(formData, "category"),
    status: field(formData, "status"),
    manufacturer: field(formData, "manufacturer"),
    serialNumber: field(formData, "serialNumber"),
    baseLocation: field(formData, "baseLocation"),
    dayRate: field(formData, "dayRate"),
    pressureRating: field(formData, "pressureRating"),
    certificationExpiry: field(formData, "certificationExpiry"),
    lastInspection: field(formData, "lastInspection"),
    nextInspectionDue: field(formData, "nextInspectionDue"),
    notes: field(formData, "notes"),
  };
}

function equipmentData(d: z.infer<typeof equipmentSchema>) {
  return {
    assetCode: d.assetCode,
    name: d.name,
    category: d.category,
    status: d.status,
    manufacturer: d.manufacturer ?? null,
    serialNumber: d.serialNumber ?? null,
    baseLocation: d.baseLocation ?? null,
    dayRate: d.dayRate ?? null,
    pressureRating: d.pressureRating ?? null,
    certificationExpiry: d.certificationExpiry ?? null,
    lastInspection: d.lastInspection ?? null,
    nextInspectionDue: d.nextInspectionDue ?? null,
    notes: d.notes ?? null,
  };
}

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

export async function createEquipment(
  _prev: EquipmentFormState,
  formData: FormData
): Promise<EquipmentFormState> {
  const session = await requireWrite("equipment");

  const parsed = equipmentSchema.safeParse(equipmentInput(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;

  let createdId: string;
  try {
    const created = await prisma.equipment.create({ data: equipmentData(d) });
    createdId = created.id;
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { error: `Asset code "${d.assetCode}" is already in use — codes must be unique.` };
    }
    throw e;
  }

  await logActivity({
    entityType: "Equipment",
    entityId: createdId,
    action: "CREATED",
    detail: `${d.assetCode} — ${d.name}`,
    userId: session.user.id,
  });

  revalidatePath("/equipment");
  redirect(`/equipment/${createdId}`);
}

export async function updateEquipment(
  _prev: EquipmentFormState,
  formData: FormData
): Promise<EquipmentFormState> {
  const session = await requireWrite("equipment");

  const id = field(formData, "id");
  if (!id) return { error: "Missing equipment id." };

  const existing = await prisma.equipment.findUnique({ where: { id } });
  if (!existing) return { error: "Equipment unit not found." };

  const parsed = equipmentSchema.safeParse(equipmentInput(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;

  try {
    await prisma.equipment.update({ where: { id }, data: equipmentData(d) });
  } catch (e) {
    if (isUniqueViolation(e)) {
      return { error: `Asset code "${d.assetCode}" is already in use — codes must be unique.` };
    }
    throw e;
  }

  const statusNote =
    existing.status === d.status ? "" : ` (status ${existing.status} → ${d.status})`;
  await logActivity({
    entityType: "Equipment",
    entityId: id,
    action: existing.status === d.status ? "UPDATED" : "STATUS_CHANGED",
    detail: `${d.assetCode} — ${d.name} updated${statusNote}`,
    userId: session.user.id,
  });

  revalidatePath("/equipment");
  revalidatePath(`/equipment/${id}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Service work orders
// ---------------------------------------------------------------------------

const workOrderSchema = z.object({
  equipmentId: z.string({ required_error: "Missing equipment id." }).min(1),
  type: z.enum(EQUIPMENT_SERVICE_TYPES, {
    errorMap: () => ({ message: "Select a valid work order type." }),
  }),
  title: z.string({ required_error: "Title is required." }).min(1, "Title is required."),
  description: z.string().optional(),
  dueDate: z.coerce.date({ invalid_type_error: "Due date must be a valid date." }).optional(),
  performedById: z.string().optional(),
  cost: z.coerce
    .number({ invalid_type_error: "Cost must be a number." })
    .min(0, "Cost cannot be negative.")
    .optional(),
});

export async function createWorkOrder(
  _prev: EquipmentFormState,
  formData: FormData
): Promise<EquipmentFormState> {
  const session = await requireWrite("equipment");

  const parsed = workOrderSchema.safeParse({
    equipmentId: field(formData, "equipmentId"),
    type: field(formData, "type"),
    title: field(formData, "title"),
    description: field(formData, "description"),
    dueDate: field(formData, "dueDate"),
    performedById: field(formData, "performedById"),
    cost: field(formData, "cost"),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;

  const equipment = await prisma.equipment.findUnique({
    where: { id: d.equipmentId },
    select: { id: true, assetCode: true },
  });
  if (!equipment) return { error: "Equipment unit not found." };

  const service = await prisma.equipmentService.create({
    data: {
      equipmentId: d.equipmentId,
      type: d.type,
      title: d.title,
      description: d.description ?? null,
      dueDate: d.dueDate ?? null,
      performedById: d.performedById ?? null,
      cost: d.cost ?? null,
    },
  });

  await logActivity({
    entityType: "EquipmentService",
    entityId: service.id,
    action: "CREATED",
    detail: `${d.type} "${d.title}" raised for ${equipment.assetCode}`,
    userId: session.user.id,
  });

  revalidatePath(`/equipment/${d.equipmentId}`);
  revalidatePath("/equipment");
  return { ok: true };
}

async function getWorkOrder(formData: FormData) {
  const id = field(formData, "id");
  if (!id) throw new Error("Missing work order id.");
  const service = await prisma.equipmentService.findUnique({
    where: { id },
    include: { equipment: { select: { id: true, assetCode: true, status: true } } },
  });
  if (!service) throw new Error("Work order not found.");
  return service;
}

export async function startWorkOrder(formData: FormData) {
  const session = await requireWrite("equipment");
  const service = await getWorkOrder(formData);
  if (service.status !== "OPEN") throw new Error("Only open work orders can be started.");

  await prisma.equipmentService.update({
    where: { id: service.id },
    data: { status: "IN_PROGRESS" },
  });
  await logActivity({
    entityType: "EquipmentService",
    entityId: service.id,
    action: "STATUS_CHANGED",
    detail: `${service.type} "${service.title}" on ${service.equipment.assetCode}: OPEN → IN_PROGRESS`,
    userId: session.user.id,
  });

  revalidatePath(`/equipment/${service.equipmentId}`);
  revalidatePath("/equipment");
}

const completeSchema = z.object({
  findings: z.string().optional(),
  cost: z.coerce
    .number({ invalid_type_error: "Cost must be a number." })
    .min(0, "Cost cannot be negative.")
    .optional(),
  nextInspectionDue: z.coerce
    .date({ invalid_type_error: "Next inspection due must be a valid date." })
    .optional(),
  certificationExpiry: z.coerce
    .date({ invalid_type_error: "Certification expiry must be a valid date." })
    .optional(),
});

export async function completeWorkOrder(formData: FormData) {
  const session = await requireWrite("equipment");
  const service = await getWorkOrder(formData);
  if (service.status !== "OPEN" && service.status !== "IN_PROGRESS") {
    throw new Error("Only open or in-progress work orders can be completed.");
  }

  const parsed = completeSchema.safeParse({
    findings: field(formData, "findings"),
    cost: field(formData, "cost"),
    nextInspectionDue: field(formData, "nextInspectionDue"),
    certificationExpiry: field(formData, "certificationExpiry"),
  });
  if (!parsed.success) throw new Error(firstIssue(parsed.error));
  const d = parsed.data;

  const now = new Date();
  await prisma.equipmentService.update({
    where: { id: service.id },
    data: {
      status: "COMPLETED",
      completedDate: now,
      findings: d.findings ?? service.findings,
      cost: d.cost ?? service.cost,
    },
  });

  // Roll compliance dates forward on the unit where it makes sense.
  const equipmentUpdate: Prisma.EquipmentUpdateInput = {};
  if (service.type === "INSPECTION") {
    equipmentUpdate.lastInspection = now;
    if (d.nextInspectionDue) equipmentUpdate.nextInspectionDue = d.nextInspectionDue;
  }
  if (service.type === "CERTIFICATION" && d.certificationExpiry) {
    equipmentUpdate.certificationExpiry = d.certificationExpiry;
  }

  // A unit held in maintenance / out of service returns to AVAILABLE once no
  // other open repair/certification work orders remain.
  let returnedToService = false;
  if (
    service.equipment.status === "MAINTENANCE" ||
    service.equipment.status === "OUT_OF_SERVICE"
  ) {
    const blockingOrders = await prisma.equipmentService.count({
      where: {
        equipmentId: service.equipmentId,
        id: { not: service.id },
        status: { in: ["OPEN", "IN_PROGRESS"] },
        type: { in: ["REPAIR", "CERTIFICATION"] },
      },
    });
    if (blockingOrders === 0) {
      equipmentUpdate.status = "AVAILABLE";
      returnedToService = true;
    }
  }

  if (Object.keys(equipmentUpdate).length > 0) {
    await prisma.equipment.update({
      where: { id: service.equipmentId },
      data: equipmentUpdate,
    });
  }

  await logActivity({
    entityType: "EquipmentService",
    entityId: service.id,
    action: "COMPLETED",
    detail: `${service.type} "${service.title}" completed on ${service.equipment.assetCode}`,
    userId: session.user.id,
  });
  if (returnedToService) {
    await logActivity({
      entityType: "Equipment",
      entityId: service.equipmentId,
      action: "STATUS_CHANGED",
      detail: `${service.equipment.assetCode}: ${service.equipment.status} → AVAILABLE (open work orders cleared)`,
      userId: session.user.id,
    });
  }

  revalidatePath(`/equipment/${service.equipmentId}`);
  revalidatePath("/equipment");
}

export async function cancelWorkOrder(formData: FormData) {
  const session = await requireWrite("equipment");
  const service = await getWorkOrder(formData);
  if (service.status !== "OPEN" && service.status !== "IN_PROGRESS") {
    throw new Error("Only open or in-progress work orders can be cancelled.");
  }

  await prisma.equipmentService.update({
    where: { id: service.id },
    data: { status: "CANCELLED" },
  });
  await logActivity({
    entityType: "EquipmentService",
    entityId: service.id,
    action: "STATUS_CHANGED",
    detail: `${service.type} "${service.title}" on ${service.equipment.assetCode}: ${service.status} → CANCELLED`,
    userId: session.user.id,
  });

  revalidatePath(`/equipment/${service.equipmentId}`);
  revalidatePath("/equipment");
}
