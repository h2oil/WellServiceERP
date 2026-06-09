"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import {
  JOB_STATUSES,
  QUOTE_STATUSES,
  SERVICE_TYPES,
  TAX_TREATMENTS,
} from "@/lib/constants";
import { prisma } from "@/lib/db";
import { nextNumber } from "@/lib/numbering";
import { resolvePricesForCustomer } from "@/lib/pricing";
import { canApprove, requireWrite } from "@/lib/rbac";
import { QUOTE_SECTIONS, sectionForCategory, type CatalogPick } from "./sections";

const [DRAFT, SENT, APPROVED, REJECTED, EXPIRED, CONVERTED] = QUOTE_STATUSES;
const [PLANNED] = JOB_STATUSES;
const [STANDARD] = TAX_TREATMENTS;
const FALLBACK_SERVICE_TYPE = SERVICE_TYPES[SERVICE_TYPES.length - 1]; // "Other"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getQuote(quoteId: string) {
  const quote = await prisma.quote.findUnique({ where: { id: quoteId } });
  if (!quote) throw new Error("Quote not found.");
  return quote;
}

function assertStatus(
  quote: { number: string; status: string },
  allowed: string[]
) {
  if (!allowed.includes(quote.status)) {
    throw new Error(
      `Quote ${quote.number} is ${quote.status}; this action requires ${allowed.join(" or ")}.`
    );
  }
}

function revalidateQuote(quoteId: string) {
  revalidatePath("/quotes");
  revalidatePath(`/quotes/${quoteId}`);
  revalidatePath(`/quotes/${quoteId}/print`);
}

/** FormData values: trim, treat empty strings as undefined. */
function opt(value: FormDataEntryValue | null): string | undefined {
  const s = typeof value === "string" ? value.trim() : "";
  return s.length > 0 ? s : undefined;
}

// ---------------------------------------------------------------------------
// Create quote
// ---------------------------------------------------------------------------

const createQuoteSchema = z.object({
  customerId: z.string().min(1, "Customer is required."),
  contactId: z.string().optional(),
  wellId: z.string().optional(),
  title: z.string().trim().min(1, "Title is required.").max(200),
  serviceType: z.enum(SERVICE_TYPES).optional(),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date.")
    .optional(),
  description: z.string().trim().max(4000).optional(),
});

export async function createQuote(formData: FormData) {
  const session = await requireWrite("quotes");

  const data = createQuoteSchema.parse({
    customerId: opt(formData.get("customerId")) ?? "",
    contactId: opt(formData.get("contactId")),
    wellId: opt(formData.get("wellId")),
    title: opt(formData.get("title")) ?? "",
    serviceType: opt(formData.get("serviceType")),
    validUntil: opt(formData.get("validUntil")),
    description: opt(formData.get("description")),
  });

  const [customer, contact, well, priceBook] = await Promise.all([
    prisma.customer.findUnique({ where: { id: data.customerId } }),
    data.contactId
      ? prisma.contact.findUnique({ where: { id: data.contactId } })
      : Promise.resolve(null),
    data.wellId
      ? prisma.well.findUnique({ where: { id: data.wellId } })
      : Promise.resolve(null),
    // The customer's active price book (most recently updated wins).
    prisma.priceBook.findFirst({
      where: { customerId: data.customerId, status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  if (!customer) throw new Error("Customer not found.");
  if (contact && contact.customerId !== customer.id) {
    throw new Error("Contact does not belong to the selected customer.");
  }
  if (well && well.customerId !== customer.id) {
    throw new Error("Well does not belong to the selected customer.");
  }

  const number = await nextNumber("quote");
  const quote = await prisma.quote.create({
    data: {
      number,
      customerId: customer.id,
      contactId: contact?.id,
      wellId: well?.id,
      priceBookId: priceBook?.id,
      title: data.title,
      description: data.description,
      serviceType: data.serviceType,
      status: DRAFT,
      currency: customer.currency,
      taxRatePct: customer.taxTreatment === STANDARD ? customer.taxRatePct : 0,
      validUntil: data.validUntil ? new Date(data.validUntil) : undefined,
      createdById: session.user.id,
    },
  });

  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "CREATED",
    detail: `${quote.number} — ${quote.title} for ${customer.name}`,
    userId: session.user.id,
  });

  revalidatePath("/quotes");
  redirect(`/quotes/${quote.id}`);
}

// ---------------------------------------------------------------------------
// Catalog picker (prices resolved per customer; snapshotted onto lines on add)
// ---------------------------------------------------------------------------

export async function getCatalogForQuote(quoteId: string): Promise<CatalogPick[]> {
  await requireWrite("quotes");
  const quote = await getQuote(quoteId);

  const [resolved, items] = await Promise.all([
    resolvePricesForCustomer(quote.customerId),
    prisma.catalogItem.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { code: "asc" }],
    }),
  ]);

  return items.map((item) => {
    const price = resolved.get(item.id);
    return {
      catalogItemId: item.id,
      code: item.code,
      name: item.name,
      category: item.category,
      description: item.description,
      unit: price?.unit ?? item.unit,
      unitPrice: price?.unitPrice ?? item.defaultPrice,
      discountPct: price?.discountPct ?? 0,
      source: price?.source ?? "CATALOG_DEFAULT",
    };
  });
}

// ---------------------------------------------------------------------------
// Line editing (only while DRAFT; unit prices are snapshots, never auto-updated)
// ---------------------------------------------------------------------------

async function getEditableQuote(quoteId: string) {
  const quote = await getQuote(quoteId);
  assertStatus(quote, [DRAFT]);
  return quote;
}

async function nextSortOrder(quoteId: string): Promise<number> {
  const max = await prisma.quoteLine.aggregate({
    where: { quoteId },
    _max: { sortOrder: true },
  });
  return (max._max.sortOrder ?? 0) + 1;
}

const addCatalogLineSchema = z.object({
  quoteId: z.string().min(1),
  catalogItemId: z.string().min(1),
});

export async function addCatalogLine(input: {
  quoteId: string;
  catalogItemId: string;
}) {
  await requireWrite("quotes");
  const { quoteId, catalogItemId } = addCatalogLineSchema.parse(input);
  const quote = await getEditableQuote(quoteId);

  const item = await prisma.catalogItem.findUnique({ where: { id: catalogItemId } });
  if (!item || !item.isActive) throw new Error("Catalog item not found.");

  // Re-resolve at add time so the snapshotted price is authoritative.
  const price = (await resolvePricesForCustomer(quote.customerId)).get(item.id);

  await prisma.quoteLine.create({
    data: {
      quoteId: quote.id,
      catalogItemId: item.id,
      section: sectionForCategory(item.category),
      description: item.name,
      quantity: 1,
      unit: price?.unit ?? item.unit,
      unitPrice: price?.unitPrice ?? item.defaultPrice,
      discountPct: price?.discountPct ?? 0,
      sortOrder: await nextSortOrder(quote.id),
    },
  });

  revalidateQuote(quote.id);
}

const lineFieldsSchema = z.object({
  section: z.enum(QUOTE_SECTIONS),
  description: z.string().trim().min(1, "Description is required.").max(500),
  quantity: z.coerce.number().finite().min(0),
  unit: z.string().trim().min(1).max(30),
  unitPrice: z.coerce.number().finite(),
  discountPct: z.coerce.number().finite().min(0).max(100),
});

const addFreeLineSchema = lineFieldsSchema.extend({
  quoteId: z.string().min(1),
});

export async function addFreeLine(input: {
  quoteId: string;
  section: string;
  description: string;
  quantity: number | string;
  unit: string;
  unitPrice: number | string;
  discountPct: number | string;
}) {
  await requireWrite("quotes");
  const data = addFreeLineSchema.parse(input);
  const quote = await getEditableQuote(data.quoteId);

  await prisma.quoteLine.create({
    data: {
      quoteId: quote.id,
      section: data.section,
      description: data.description,
      quantity: data.quantity,
      unit: data.unit,
      unitPrice: data.unitPrice,
      discountPct: data.discountPct,
      sortOrder: await nextSortOrder(quote.id),
    },
  });

  revalidateQuote(quote.id);
}

const updateLineSchema = lineFieldsSchema.extend({
  lineId: z.string().min(1),
});

export async function updateLine(input: {
  lineId: string;
  section: string;
  description: string;
  quantity: number | string;
  unit: string;
  unitPrice: number | string;
  discountPct: number | string;
}) {
  await requireWrite("quotes");
  const data = updateLineSchema.parse(input);

  const line = await prisma.quoteLine.findUnique({
    where: { id: data.lineId },
    include: { quote: { select: { id: true, number: true, status: true } } },
  });
  if (!line) throw new Error("Quote line not found.");
  assertStatus(line.quote, [DRAFT]);

  await prisma.quoteLine.update({
    where: { id: line.id },
    data: {
      section: data.section,
      description: data.description,
      quantity: data.quantity,
      unit: data.unit,
      unitPrice: data.unitPrice,
      discountPct: data.discountPct,
    },
  });

  revalidateQuote(line.quote.id);
}

const deleteLineSchema = z.object({ lineId: z.string().min(1) });

export async function deleteLine(input: { lineId: string }) {
  await requireWrite("quotes");
  const { lineId } = deleteLineSchema.parse(input);

  const line = await prisma.quoteLine.findUnique({
    where: { id: lineId },
    include: { quote: { select: { id: true, number: true, status: true } } },
  });
  if (!line) throw new Error("Quote line not found.");
  assertStatus(line.quote, [DRAFT]);

  await prisma.quoteLine.delete({ where: { id: line.id } });

  revalidateQuote(line.quote.id);
}

// ---------------------------------------------------------------------------
// Status workflow
// ---------------------------------------------------------------------------

export async function sendQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [DRAFT]);

  const lineCount = await prisma.quoteLine.count({ where: { quoteId: quote.id } });
  if (lineCount === 0) {
    throw new Error("Add at least one line before sending the quote.");
  }

  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: SENT, sentAt: new Date() },
  });
  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "STATUS_CHANGED",
    detail: `${quote.number} sent to customer (${DRAFT} → ${SENT})`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
}

export async function approveQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  if (!canApprove(session.user.role)) {
    throw new Error("Only managers or administrators can approve quotes.");
  }
  const quote = await getQuote(quoteId);
  assertStatus(quote, [SENT]);

  await prisma.quote.update({
    where: { id: quote.id },
    data: {
      status: APPROVED,
      approvedById: session.user.id,
      decidedAt: new Date(),
    },
  });
  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "APPROVED",
    detail: `${quote.number} approved (${SENT} → ${APPROVED})`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
}

export async function rejectQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [SENT]);

  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: REJECTED, decidedAt: new Date() },
  });
  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "STATUS_CHANGED",
    detail: `${quote.number} rejected (${SENT} → ${REJECTED})`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
}

export async function expireQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [SENT]);

  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: EXPIRED, decidedAt: new Date() },
  });
  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "STATUS_CHANGED",
    detail: `${quote.number} marked expired (${SENT} → ${EXPIRED})`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
}

export async function reviseQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [SENT, REJECTED, EXPIRED]);

  const updated = await prisma.quote.update({
    where: { id: quote.id },
    data: {
      status: DRAFT,
      revision: { increment: 1 },
      sentAt: null,
      decidedAt: null,
      approvedById: null,
    },
  });
  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "STATUS_CHANGED",
    detail: `${quote.number} revised back to ${DRAFT} (Rev ${updated.revision})`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
}

export async function deleteQuote(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [DRAFT]);

  await prisma.quote.delete({ where: { id: quote.id } }); // lines cascade

  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "DELETED",
    detail: `${quote.number} — ${quote.title} (draft) deleted`,
    userId: session.user.id,
  });

  revalidatePath("/quotes");
  redirect("/quotes");
}

// ---------------------------------------------------------------------------
// Convert to job
// ---------------------------------------------------------------------------

export async function convertToJob(quoteId: string) {
  const session = await requireWrite("quotes");
  const quote = await getQuote(quoteId);
  assertStatus(quote, [APPROVED]);

  const number = await nextNumber("job");
  const job = await prisma.job.create({
    data: {
      number,
      customerId: quote.customerId,
      wellId: quote.wellId,
      quoteId: quote.id,
      title: quote.title,
      serviceType: quote.serviceType ?? FALLBACK_SERVICE_TYPE,
      description: quote.description,
      status: PLANNED,
    },
  });
  await prisma.quote.update({
    where: { id: quote.id },
    data: { status: CONVERTED },
  });

  await logActivity({
    entityType: "Quote",
    entityId: quote.id,
    action: "CONVERTED",
    detail: `${quote.number} converted to job ${job.number}`,
    userId: session.user.id,
  });
  await logActivity({
    entityType: "Job",
    entityId: job.id,
    action: "CREATED",
    detail: `${job.number} created from quote ${quote.number}`,
    userId: session.user.id,
  });

  revalidateQuote(quote.id);
  revalidatePath("/dispatch");
  redirect(`/dispatch/${job.id}`);
}
