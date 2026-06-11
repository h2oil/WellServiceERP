"use server";

import { addDays } from "date-fns";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { PAYMENT_METHODS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { money } from "@/lib/format";
import { nextNumber } from "@/lib/numbering";
import { documentTotals, round2 } from "@/lib/pricing";
import { requireWrite } from "@/lib/rbac";

function revalidateInvoice(id: string) {
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`);
  revalidatePath(`/invoices/${id}/print`);
}

// ---------------------------------------------------------------------------
// Ticket-to-invoice generator
// ---------------------------------------------------------------------------

const generateSchema = z.object({
  customerId: z.string().min(1),
  ticketIds: z.array(z.string().min(1)).min(1, "Select at least one ticket"),
});

export async function generateInvoice(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = generateSchema.parse({
    customerId: formData.get("customerId"),
    ticketIds: formData.getAll("ticketIds"),
  });

  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: parsed.customerId },
  });

  const tickets = await prisma.ticket.findMany({
    where: {
      id: { in: parsed.ticketIds },
      status: "APPROVED",
      job: { customerId: customer.id },
    },
    include: { lines: { orderBy: { sortOrder: "asc" } }, job: true },
    orderBy: [{ ticketDate: "asc" }, { number: "asc" }],
  });
  if (tickets.length === 0) {
    throw new Error("No approved, un-invoiced tickets found for that selection.");
  }

  const number = await nextNumber("invoice");
  const jobIds = Array.from(new Set(tickets.map((t) => t.jobId)));
  const singleJob = jobIds.length === 1 ? tickets[0].job : null;

  let sortOrder = 0;
  const lineData = tickets.flatMap((ticket) =>
    ticket.lines.map((line) => ({
      ticketId: ticket.id,
      description: `${ticket.number} — ${line.description}`,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      discountPct: line.discountPct,
      sortOrder: sortOrder++,
    }))
  );

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        number,
        customerId: customer.id,
        jobId: singleJob?.id ?? null,
        status: "DRAFT",
        currency: customer.currency,
        taxTreatment: customer.taxTreatment,
        taxRatePct: customer.taxTreatment === "STANDARD" ? customer.taxRatePct : 0,
        poNumber: singleJob?.poNumber ?? null,
        afeNumber: singleJob?.afeNumber ?? null,
        createdById: session.user.id,
        lines: { create: lineData },
      },
    });

    await tx.ticket.updateMany({
      where: { id: { in: tickets.map((t) => t.id) } },
      data: { status: "INVOICED" },
    });

    // A COMPLETED job becomes INVOICED once all its approved tickets are invoiced.
    for (const jobId of jobIds) {
      const remaining = await tx.ticket.count({ where: { jobId, status: "APPROVED" } });
      if (remaining === 0) {
        await tx.job.updateMany({
          where: { id: jobId, status: "COMPLETED" },
          data: { status: "INVOICED" },
        });
      }
    }

    return created;
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "CREATED",
    detail: `${invoice.number} generated from ${tickets.length} field ticket(s) for ${customer.name}`,
    userId: session.user.id,
  });

  revalidatePath("/invoices");
  revalidatePath("/tickets");
  revalidatePath("/dispatch");
  redirect(`/invoices/${invoice.id}`);
}

const blankSchema = z.object({ customerId: z.string().min(1) });

export async function createBlankInvoice(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = blankSchema.parse({ customerId: formData.get("customerId") });

  const customer = await prisma.customer.findUniqueOrThrow({
    where: { id: parsed.customerId },
  });

  const invoice = await prisma.invoice.create({
    data: {
      number: await nextNumber("invoice"),
      customerId: customer.id,
      status: "DRAFT",
      currency: customer.currency,
      taxTreatment: customer.taxTreatment,
      taxRatePct: customer.taxTreatment === "STANDARD" ? customer.taxRatePct : 0,
      createdById: session.user.id,
    },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "CREATED",
    detail: `${invoice.number} created (blank manual invoice) for ${customer.name}`,
    userId: session.user.id,
  });

  revalidatePath("/invoices");
  redirect(`/invoices/${invoice.id}`);
}

// ---------------------------------------------------------------------------
// Header references (DRAFT only)
// ---------------------------------------------------------------------------

const refsSchema = z.object({
  id: z.string().min(1),
  poNumber: z.string().trim().max(100).optional(),
  afeNumber: z.string().trim().max(100).optional(),
});

export async function updateInvoiceRefs(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = refsSchema.parse({
    id: formData.get("id"),
    poNumber: formData.get("poNumber") ?? undefined,
    afeNumber: formData.get("afeNumber") ?? undefined,
  });

  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: parsed.id } });
  if (invoice.status !== "DRAFT") {
    throw new Error("References can only be edited while the invoice is a draft.");
  }

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: {
      poNumber: parsed.poNumber || null,
      afeNumber: parsed.afeNumber || null,
    },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "UPDATED",
    detail: `${invoice.number} PO/AFE references updated`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

// ---------------------------------------------------------------------------
// Lines (DRAFT only)
// ---------------------------------------------------------------------------

async function requireDraftInvoice(invoiceId: string) {
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  if (invoice.status !== "DRAFT") {
    throw new Error("Lines can only be changed while the invoice is a draft.");
  }
  return invoice;
}

const addLineSchema = z.object({
  invoiceId: z.string().min(1),
  description: z.string().trim().min(1).max(500),
  quantity: z.coerce.number().positive(),
  unit: z.string().trim().min(1).max(20),
  unitPrice: z.coerce.number(),
  discountPct: z.coerce.number().min(0).max(100).default(0),
});

export async function addInvoiceLine(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = addLineSchema.parse({
    invoiceId: formData.get("invoiceId"),
    description: formData.get("description"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
    unitPrice: formData.get("unitPrice"),
    discountPct: formData.get("discountPct") || 0,
  });

  const invoice = await requireDraftInvoice(parsed.invoiceId);
  const last = await prisma.invoiceLine.findFirst({
    where: { invoiceId: invoice.id },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  await prisma.invoiceLine.create({
    data: {
      invoiceId: invoice.id,
      description: parsed.description,
      quantity: parsed.quantity,
      unit: parsed.unit,
      unitPrice: parsed.unitPrice,
      discountPct: parsed.discountPct,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "LINE_ADDED",
    detail: `${invoice.number}: line "${parsed.description}" added`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

const updateLineSchema = z.object({
  id: z.string().min(1),
  description: z.string().trim().min(1).max(500),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number(),
  discountPct: z.coerce.number().min(0).max(100),
});

/** Called from the client row editor with a plain object. */
export async function updateInvoiceLine(input: z.infer<typeof updateLineSchema>) {
  const session = await requireWrite("invoices");
  const parsed = updateLineSchema.parse(input);

  const line = await prisma.invoiceLine.findUniqueOrThrow({ where: { id: parsed.id } });
  const invoice = await requireDraftInvoice(line.invoiceId);

  await prisma.invoiceLine.update({
    where: { id: line.id },
    data: {
      description: parsed.description,
      quantity: parsed.quantity,
      unitPrice: parsed.unitPrice,
      discountPct: parsed.discountPct,
    },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "LINE_UPDATED",
    detail: `${invoice.number}: line "${parsed.description}" updated`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

const deleteLineSchema = z.object({ id: z.string().min(1) });

/** Called from the client row editor with a plain object. */
export async function deleteInvoiceLine(input: z.infer<typeof deleteLineSchema>) {
  const session = await requireWrite("invoices");
  const parsed = deleteLineSchema.parse(input);

  const line = await prisma.invoiceLine.findUniqueOrThrow({ where: { id: parsed.id } });
  const invoice = await requireDraftInvoice(line.invoiceId);

  await prisma.invoiceLine.delete({ where: { id: line.id } });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "LINE_DELETED",
    detail: `${invoice.number}: line "${line.description}" removed`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

// ---------------------------------------------------------------------------
// Status transitions
// ---------------------------------------------------------------------------

const idSchema = z.object({ id: z.string().min(1) });

export async function issueInvoice(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = idSchema.parse({ id: formData.get("id") });

  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: parsed.id },
    include: { customer: true, lines: true },
  });
  if (invoice.status !== "DRAFT") throw new Error("Only draft invoices can be issued.");
  if (invoice.lines.length === 0) {
    throw new Error("Add at least one line before issuing the invoice.");
  }

  const issueDate = new Date();
  const dueDate = addDays(issueDate, invoice.customer.paymentTermsDays);

  await prisma.invoice.update({
    where: { id: invoice.id },
    data: { status: "ISSUED", issueDate, dueDate },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "STATUS_CHANGED",
    detail: `${invoice.number} issued (terms ${invoice.customer.paymentTermsDays} days)`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

export async function voidInvoice(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = idSchema.parse({ id: formData.get("id") });

  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: parsed.id } });
  if (invoice.status === "PAID" || invoice.status === "VOID") {
    throw new Error("Paid or already void invoices cannot be voided.");
  }

  await prisma.invoice.update({ where: { id: invoice.id }, data: { status: "VOID" } });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "STATUS_CHANGED",
    detail: `${invoice.number} voided (source tickets remain INVOICED)`,
    userId: session.user.id,
  });
  revalidateInvoice(invoice.id);
}

export async function deleteDraftInvoice(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = idSchema.parse({ id: formData.get("id") });

  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: parsed.id },
    include: { lines: { select: { ticketId: true } } },
  });
  if (invoice.status !== "DRAFT") throw new Error("Only draft invoices can be deleted.");

  const ticketIds = Array.from(
    new Set(invoice.lines.map((l) => l.ticketId).filter((t): t is string => !!t))
  );

  await prisma.$transaction(async (tx) => {
    // Deleting the invoice cascades its lines; release the source tickets first.
    if (ticketIds.length > 0) {
      const tickets = await tx.ticket.findMany({
        where: { id: { in: ticketIds } },
        select: { id: true, jobId: true },
      });
      await tx.ticket.updateMany({
        where: { id: { in: ticketIds }, status: "INVOICED" },
        data: { status: "APPROVED" },
      });
      // Jobs flipped to INVOICED by generation now have approved tickets again.
      const jobIds = Array.from(new Set(tickets.map((t) => t.jobId)));
      await tx.job.updateMany({
        where: { id: { in: jobIds }, status: "INVOICED" },
        data: { status: "COMPLETED" },
      });
    }
    await tx.invoice.delete({ where: { id: invoice.id } });
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "DELETED",
    detail: `${invoice.number} draft deleted; ${ticketIds.length} ticket(s) reverted to APPROVED`,
    userId: session.user.id,
  });

  revalidatePath("/invoices");
  revalidatePath("/tickets");
  revalidatePath("/dispatch");
  redirect("/invoices");
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

/** Re-derive PAID / PARTIALLY_PAID / ISSUED from recorded payments. */
async function recomputePaymentStatus(invoiceId: string, userId: string) {
  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { lines: true, payments: true },
  });
  if (invoice.status === "DRAFT" || invoice.status === "VOID") return;

  const { total } = documentTotals(invoice.lines, invoice.taxRatePct);
  const paid = round2(invoice.payments.reduce((sum, p) => sum + p.amount, 0));

  const next =
    total > 0 && paid >= total - 0.005 ? "PAID" : paid > 0 ? "PARTIALLY_PAID" : "ISSUED";

  if (next !== invoice.status) {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { status: next } });
    await logActivity({
      entityType: "Invoice",
      entityId: invoice.id,
      action: "STATUS_CHANGED",
      detail: `${invoice.number} → ${next} (paid ${money(paid, invoice.currency)} of ${money(total, invoice.currency)})`,
      userId,
    });
  }
}

const addPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  paidAt: z.coerce.date(),
  amount: z.coerce.number().positive(),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(200).optional(),
});

export async function addPayment(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = addPaymentSchema.parse({
    invoiceId: formData.get("invoiceId"),
    paidAt: formData.get("paidAt"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    reference: formData.get("reference") ?? undefined,
  });

  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: parsed.invoiceId },
  });
  if (invoice.status === "DRAFT" || invoice.status === "VOID") {
    throw new Error("Payments can only be recorded against issued invoices.");
  }

  await prisma.payment.create({
    data: {
      invoiceId: invoice.id,
      paidAt: parsed.paidAt,
      amount: parsed.amount,
      method: parsed.method,
      reference: parsed.reference || null,
    },
  });

  await logActivity({
    entityType: "Invoice",
    entityId: invoice.id,
    action: "PAYMENT_RECORDED",
    detail: `${invoice.number}: payment of ${money(parsed.amount, invoice.currency)} recorded`,
    userId: session.user.id,
  });

  await recomputePaymentStatus(invoice.id, session.user.id);
  revalidateInvoice(invoice.id);
}

const deletePaymentSchema = z.object({ paymentId: z.string().min(1) });

export async function deletePayment(formData: FormData) {
  const session = await requireWrite("invoices");
  const parsed = deletePaymentSchema.parse({ paymentId: formData.get("paymentId") });

  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: parsed.paymentId },
    include: { invoice: true },
  });

  await prisma.payment.delete({ where: { id: payment.id } });

  await logActivity({
    entityType: "Invoice",
    entityId: payment.invoiceId,
    action: "PAYMENT_DELETED",
    detail: `${payment.invoice.number}: payment of ${money(payment.amount, payment.invoice.currency)} removed`,
    userId: session.user.id,
  });

  await recomputePaymentStatus(payment.invoiceId, session.user.id);
  revalidateInvoice(payment.invoiceId);
}
