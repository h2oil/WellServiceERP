"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { requireWrite } from "@/lib/rbac";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function firstError(error: z.ZodError): string {
  return error.errors[0]?.message ?? "Invalid input";
}

// <input type="date"> posts YYYY-MM-DD; parse as UTC midnight so inclusive
// from/to ranges line up with the forecast's UTC day arithmetic.
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required")
  .transform((v) => new Date(`${v}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()), { message: "Invalid date" });

const addAvailabilitySchema = z
  .object({
    userId: z.string().min(1, "Select a person"),
    fromDate: isoDate,
    toDate: isoDate,
    note: z.string().max(200, "Note is too long"),
  })
  .refine((d) => d.toDate >= d.fromDate, {
    message: "To date must be on or after from date",
  });

export async function addAvailability(formData: FormData) {
  const session = await requireWrite("dispatch");

  const parsed = addAvailabilitySchema.safeParse({
    userId: str(formData, "userId"),
    fromDate: str(formData, "fromDate"),
    toDate: str(formData, "toDate"),
    note: str(formData, "note"),
  });
  if (!parsed.success) throw new Error(firstError(parsed.error));
  const data = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: data.userId } });
  if (!user || !user.isActive) throw new Error("User not found or inactive");

  const window = await prisma.availabilityWindow.create({
    data: {
      userId: user.id,
      fromDate: data.fromDate,
      toDate: data.toDate,
      note: data.note || null,
    },
  });

  await logActivity({
    entityType: "User",
    entityId: user.id,
    action: "AVAILABILITY_ADDED",
    detail: `${user.name ?? user.email}: available ${fmtDate(window.fromDate)} → ${fmtDate(
      window.toDate
    )}${window.note ? ` (${window.note})` : ""}`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch/forecast");
}

export async function deleteAvailability(formData: FormData) {
  const session = await requireWrite("dispatch");

  const id = str(formData, "id");
  if (!id) throw new Error("Missing availability window");

  const window = await prisma.availabilityWindow.findUnique({
    where: { id },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!window) throw new Error("Availability window not found");

  await prisma.availabilityWindow.delete({ where: { id: window.id } });

  await logActivity({
    entityType: "User",
    entityId: window.userId,
    action: "AVAILABILITY_REMOVED",
    detail: `${window.user.name ?? window.user.email}: availability ${fmtDate(
      window.fromDate
    )} → ${fmtDate(window.toDate)} removed`,
    userId: session.user.id,
  });

  revalidatePath("/dispatch/forecast");
}
