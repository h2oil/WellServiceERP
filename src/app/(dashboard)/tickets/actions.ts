"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { prisma } from "@/lib/db";
import { nextNumber } from "@/lib/numbering";
import { resolvePricesForCustomer, type ResolvedPrice } from "@/lib/pricing";
import { canApprove, requireWrite } from "@/lib/rbac";
import {
  LINE_EDITABLE_STATUSES,
  OPEN_JOB_STATUSES,
  READING_EDITABLE_STATUSES,
  SIGNABLE_STATUSES,
  SUBMITTABLE_STATUSES,
  statusIn,
  TICKET_APPROVED,
  TICKET_DRAFT,
  TICKET_REJECTED,
  TICKET_SUBMITTED,
  type CatalogPrice,
} from "./shared";

type ActionResult = { ok: true } | { ok: false; error: string };

function fail(error: string): ActionResult {
  return { ok: false, error };
}

function revalidateTicket(ticketId: string) {
  revalidatePath("/tickets");
  revalidatePath(`/tickets/${ticketId}`);
  revalidatePath(`/tickets/${ticketId}/print`);
}

async function getTicketSummary(ticketId: string) {
  return prisma.ticket.findUnique({
    where: { id: ticketId },
    select: {
      id: true,
      number: true,
      status: true,
      job: { select: { id: true, number: true, customerId: true } },
    },
  });
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

const createTicketSchema = z.object({
  jobId: z.string().min(1, "Select a job."),
  ticketDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid ticket date."),
  workSummary: z.string().max(10000, "Work summary is too long."),
});

/**
 * Creates a DRAFT field ticket. Lines are intentionally left empty — field
 * staff add billable lines on site (catalog picker applies agreement pricing),
 * rather than copying the job's quote lines.
 */
export async function createTicket(formData: FormData): Promise<{ error: string } | void> {
  const session = await requireWrite("tickets");

  const parsed = createTicketSchema.safeParse({
    jobId: formData.get("jobId"),
    ticketDate: formData.get("ticketDate"),
    workSummary: formData.get("workSummary") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message ?? "Invalid input." };
  }

  const ticketDate = new Date(`${parsed.data.ticketDate}T00:00:00`);
  if (Number.isNaN(ticketDate.getTime())) return { error: "Enter a valid ticket date." };

  const job = await prisma.job.findUnique({
    where: { id: parsed.data.jobId },
    select: { id: true, number: true, status: true },
  });
  if (!job) return { error: "Job not found." };
  if (!statusIn(job.status, OPEN_JOB_STATUSES)) {
    return { error: "Field tickets can only be raised against open jobs." };
  }

  const number = await nextNumber("ticket");
  const workSummary = parsed.data.workSummary.trim();
  const ticket = await prisma.ticket.create({
    data: {
      number,
      jobId: job.id,
      ticketDate,
      status: TICKET_DRAFT,
      workSummary: workSummary || null,
      createdById: session.user.id,
    },
  });

  await logActivity({
    entityType: "Ticket",
    entityId: ticket.id,
    action: "CREATED",
    detail: `${number} created for job ${job.number}`,
    userId: session.user.id,
  });

  revalidatePath("/tickets");
  redirect(`/tickets/${ticket.id}`);
}

// ---------------------------------------------------------------------------
// Work summary
// ---------------------------------------------------------------------------

const workSummarySchema = z.object({
  workSummary: z.string().max(10000, "Work summary is too long."),
});

export async function updateWorkSummary(ticketId: string, formData: FormData): Promise<void> {
  const session = await requireWrite("tickets");
  const parsed = workSummarySchema.safeParse({
    workSummary: formData.get("workSummary") ?? "",
  });
  if (!parsed.success) throw new Error(parsed.error.errors[0]?.message ?? "Invalid input.");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) throw new Error("Ticket not found.");
  if (!statusIn(ticket.status, LINE_EDITABLE_STATUSES)) {
    throw new Error("The work summary can only be edited on draft or rejected tickets.");
  }

  const workSummary = parsed.data.workSummary.trim();
  await prisma.ticket.update({
    where: { id: ticketId },
    data: { workSummary: workSummary || null },
  });
  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "UPDATED",
    detail: `${ticket.number} work summary updated`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
}

// ---------------------------------------------------------------------------
// Catalog picker — customer-resolved pricing for the ticket's job
// ---------------------------------------------------------------------------

const SOURCE_LABELS: Record<ResolvedPrice["source"], string> = {
  CUSTOMER_PRICE_BOOK: "Customer agreement",
  DEFAULT_PRICE_BOOK: "Standard price book",
  CATALOG_DEFAULT: "List price",
};

export async function getCatalogPricesForTicket(ticketId: string): Promise<CatalogPrice[]> {
  await requireWrite("tickets");
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { job: { select: { customerId: true } } },
  });
  if (!ticket) return [];

  const [prices, items] = await Promise.all([
    resolvePricesForCustomer(ticket.job.customerId),
    prisma.catalogItem.findMany({
      where: { isActive: true },
      select: { id: true, category: true },
    }),
  ]);
  const categoryById = new Map(items.map((i) => [i.id, i.category]));

  return Array.from(prices.values()).map((p) => ({
    catalogItemId: p.catalogItemId,
    code: p.code,
    name: p.name,
    category: categoryById.get(p.catalogItemId) ?? "",
    unit: p.unit,
    unitPrice: p.unitPrice,
    discountPct: p.discountPct,
    sourceLabel: SOURCE_LABELS[p.source],
  }));
}

// ---------------------------------------------------------------------------
// Line items (replace-all save from the editor)
// ---------------------------------------------------------------------------

const lineSchema = z.object({
  catalogItemId: z.string().min(1).nullable(),
  description: z.string().trim().min(1, "Every line needs a description."),
  quantity: z.number().finite("Quantity must be a number."),
  unit: z.string().trim().min(1, "Every line needs a unit."),
  unitPrice: z.number().finite("Unit price must be a number."),
  discountPct: z
    .number()
    .min(0, "Discount must be between 0 and 100.")
    .max(100, "Discount must be between 0 and 100."),
});

export async function saveTicketLines(ticketId: string, rawLines: unknown): Promise<ActionResult> {
  const session = await requireWrite("tickets");

  const parsed = z.array(lineSchema).max(200).safeParse(rawLines);
  if (!parsed.success) return fail(parsed.error.errors[0]?.message ?? "Invalid line items.");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) return fail("Ticket not found.");
  if (!statusIn(ticket.status, LINE_EDITABLE_STATUSES)) {
    return fail("Line items can only be edited on draft or rejected tickets.");
  }

  await prisma.$transaction([
    prisma.ticketLine.deleteMany({ where: { ticketId } }),
    prisma.ticketLine.createMany({
      data: parsed.data.map((line, index) => ({
        ticketId,
        catalogItemId: line.catalogItemId,
        description: line.description,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discountPct: line.discountPct,
        sortOrder: index,
      })),
    }),
  ]);

  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "UPDATED",
    detail: `${ticket.number}: ${parsed.data.length} line item(s) saved`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Well test readings (replace-all save from the grid)
// ---------------------------------------------------------------------------

const nullableNumber = z.number().finite().nullable();

const readingSchema = z.object({
  recordedAt: z.coerce.date(),
  chokeSize: nullableNumber,
  whp: nullableNumber,
  wht: nullableNumber,
  sepPressure: nullableNumber,
  sepTemp: nullableNumber,
  oilRate: nullableNumber,
  gasRate: nullableNumber,
  waterRate: nullableNumber,
  gor: nullableNumber,
  bsw: nullableNumber,
  sandRate: nullableNumber,
  h2s: nullableNumber,
  co2: nullableNumber,
  notes: z.string().trim().max(2000).nullable(),
});

export async function saveTicketReadings(
  ticketId: string,
  rawReadings: unknown
): Promise<ActionResult> {
  const session = await requireWrite("tickets");

  const parsed = z.array(readingSchema).max(500).safeParse(rawReadings);
  if (!parsed.success) return fail(parsed.error.errors[0]?.message ?? "Invalid readings.");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) return fail("Ticket not found.");
  if (!statusIn(ticket.status, READING_EDITABLE_STATUSES)) {
    return fail("Readings can only be edited on draft, rejected or submitted tickets.");
  }

  await prisma.$transaction([
    prisma.wellTestReading.deleteMany({ where: { ticketId } }),
    prisma.wellTestReading.createMany({
      data: parsed.data.map((r) => ({
        ticketId,
        recordedAt: r.recordedAt,
        chokeSize: r.chokeSize,
        whp: r.whp,
        wht: r.wht,
        sepPressure: r.sepPressure,
        sepTemp: r.sepTemp,
        oilRate: r.oilRate,
        gasRate: r.gasRate,
        waterRate: r.waterRate,
        gor: r.gor,
        bsw: r.bsw,
        sandRate: r.sandRate,
        h2s: r.h2s,
        co2: r.co2,
        notes: r.notes,
      })),
    }),
  ]);

  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "UPDATED",
    detail: `${ticket.number}: ${parsed.data.length} well test reading(s) saved`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Signature capture
// ---------------------------------------------------------------------------

const signatureSchema = z.object({
  dataUrl: z
    .string()
    .startsWith("data:image/", "Signature image is invalid.")
    .max(2_000_000, "Signature image is too large."),
  signedByName: z.string().trim().min(1, "Enter the signatory's name."),
  customerRepName: z.string().trim().max(200).optional(),
});

export async function saveSignature(ticketId: string, payload: unknown): Promise<ActionResult> {
  const session = await requireWrite("tickets");

  const parsed = signatureSchema.safeParse(payload);
  if (!parsed.success) return fail(parsed.error.errors[0]?.message ?? "Invalid signature.");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) return fail("Ticket not found.");
  if (!statusIn(ticket.status, SIGNABLE_STATUSES)) {
    return fail("This ticket can no longer be signed.");
  }

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      signatureDataUrl: parsed.data.dataUrl,
      signedByName: parsed.data.signedByName,
      customerRepName: parsed.data.customerRepName?.trim() || null,
      signedAt: new Date(),
    },
  });

  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "SIGNED",
    detail: `${ticket.number} signed by ${parsed.data.signedByName}`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Workflow transitions
// ---------------------------------------------------------------------------

export async function submitTicket(ticketId: string): Promise<void> {
  const session = await requireWrite("tickets");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) throw new Error("Ticket not found.");
  if (!statusIn(ticket.status, SUBMITTABLE_STATUSES)) {
    throw new Error("Only draft or rejected tickets can be submitted.");
  }

  await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: TICKET_SUBMITTED, rejectionReason: null },
  });
  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "STATUS_CHANGED",
    detail: `${ticket.number} submitted for approval`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
}

export async function approveTicket(ticketId: string): Promise<void> {
  const session = await requireWrite("tickets");
  if (!canApprove(session.user.role)) {
    throw new Error("You do not have permission to approve tickets.");
  }

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.status !== TICKET_SUBMITTED) {
    throw new Error("Only submitted tickets can be approved.");
  }

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: TICKET_APPROVED,
      approvedById: session.user.id,
      approvedAt: new Date(),
      rejectionReason: null,
    },
  });
  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "APPROVED",
    detail: `${ticket.number} approved`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
}

const rejectSchema = z.object({
  reason: z.string().trim().min(3, "Enter a rejection reason."),
});

export async function rejectTicket(ticketId: string, formData: FormData): Promise<void> {
  const session = await requireWrite("tickets");
  if (!canApprove(session.user.role)) {
    throw new Error("You do not have permission to reject tickets.");
  }

  const parsed = rejectSchema.safeParse({ reason: formData.get("reason") });
  if (!parsed.success) throw new Error(parsed.error.errors[0]?.message ?? "Enter a reason.");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.status !== TICKET_SUBMITTED) {
    throw new Error("Only submitted tickets can be rejected.");
  }

  await prisma.ticket.update({
    where: { id: ticketId },
    data: { status: TICKET_REJECTED, rejectionReason: parsed.data.reason },
  });
  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "REJECTED",
    detail: `${ticket.number} rejected: ${parsed.data.reason}`,
    userId: session.user.id,
  });
  revalidateTicket(ticketId);
}

export async function deleteTicket(ticketId: string): Promise<void> {
  const session = await requireWrite("tickets");

  const ticket = await getTicketSummary(ticketId);
  if (!ticket) throw new Error("Ticket not found.");
  if (ticket.status !== TICKET_DRAFT) {
    throw new Error("Only draft tickets can be deleted.");
  }

  await prisma.ticket.delete({ where: { id: ticketId } });
  await logActivity({
    entityType: "Ticket",
    entityId: ticketId,
    action: "DELETED",
    detail: `${ticket.number} draft deleted`,
    userId: session.user.id,
  });
  revalidatePath("/tickets");
  redirect("/tickets");
}
