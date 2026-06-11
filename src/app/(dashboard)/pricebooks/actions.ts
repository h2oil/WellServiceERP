"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { CATALOG_CATEGORIES, CURRENCIES, UNITS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { requireWrite } from "@/lib/rbac";

/** Shared shape for useFormState-driven forms. */
export type ActionState = { error: string } | null;

function isP2002(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

function firstError(error: z.ZodError): ActionState {
  return { error: error.errors[0]?.message ?? "Invalid input." };
}

// ---------------------------------------------------------------------------
// Catalog items
// ---------------------------------------------------------------------------

const catalogItemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required.")
    .max(40, "Code must be 40 characters or fewer."),
  name: z.string().trim().min(1, "Name is required."),
  description: z.string().trim().optional(),
  category: z.enum(CATALOG_CATEGORIES, { message: "Pick a valid category." }),
  unit: z.enum(UNITS, { message: "Pick a valid unit." }),
  defaultPrice: z.coerce.number().min(0, "Default price must be zero or more."),
  isActive: z.coerce.boolean(),
});

function catalogItemInput(formData: FormData) {
  return catalogItemSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    description: formData.get("description") ?? undefined,
    category: formData.get("category"),
    unit: formData.get("unit"),
    defaultPrice: formData.get("defaultPrice"),
    isActive: formData.get("isActive"),
  });
}

export async function createCatalogItem(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("pricing");
  const parsed = catalogItemInput(formData);
  if (!parsed.success) return firstError(parsed.error);
  const data = parsed.data;
  const code = data.code.toUpperCase();

  try {
    const item = await prisma.catalogItem.create({
      data: {
        code,
        name: data.name,
        description: data.description || null,
        category: data.category,
        unit: data.unit,
        defaultPrice: data.defaultPrice,
        isActive: data.isActive,
      },
    });
    await logActivity({
      entityType: "CatalogItem",
      entityId: item.id,
      action: "CREATED",
      detail: `${item.code} — ${item.name}`,
      userId: session.user.id,
    });
  } catch (e) {
    if (isP2002(e)) return { error: `A catalog item with code "${code}" already exists.` };
    throw e;
  }

  revalidatePath("/pricebooks");
  redirect("/pricebooks?tab=catalog");
}

export async function updateCatalogItem(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("pricing");
  const parsed = catalogItemInput(formData);
  if (!parsed.success) return firstError(parsed.error);
  const data = parsed.data;
  const code = data.code.toUpperCase();

  try {
    const item = await prisma.catalogItem.update({
      where: { id },
      data: {
        code,
        name: data.name,
        description: data.description || null,
        category: data.category,
        unit: data.unit,
        defaultPrice: data.defaultPrice,
        isActive: data.isActive,
      },
    });
    await logActivity({
      entityType: "CatalogItem",
      entityId: item.id,
      action: "UPDATED",
      detail: `${item.code} — ${item.name}`,
      userId: session.user.id,
    });
  } catch (e) {
    if (isP2002(e)) return { error: `A catalog item with code "${code}" already exists.` };
    throw e;
  }

  revalidatePath("/pricebooks");
  redirect("/pricebooks?tab=catalog");
}

export async function toggleCatalogItemActive(id: string): Promise<void> {
  const session = await requireWrite("pricing");
  const item = await prisma.catalogItem.findUniqueOrThrow({ where: { id } });
  const updated = await prisma.catalogItem.update({
    where: { id },
    data: { isActive: !item.isActive },
  });
  await logActivity({
    entityType: "CatalogItem",
    entityId: id,
    action: "STATUS_CHANGED",
    detail: `${updated.code} ${updated.isActive ? "activated" : "deactivated"}`,
    userId: session.user.id,
  });
  revalidatePath("/pricebooks");
}

// ---------------------------------------------------------------------------
// Price books
// ---------------------------------------------------------------------------

const priceBookSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required."),
    customerId: z.string().trim().optional(),
    currency: z.enum(CURRENCIES, { message: "Pick a valid currency." }),
    isDefault: z.coerce.boolean(),
    effectiveFrom: z.string().trim().optional(),
    notes: z.string().trim().optional(),
  })
  .refine((v) => !(v.isDefault && v.customerId), {
    message: "The global default book cannot be customer-specific — clear the customer first.",
  });

function priceBookInput(formData: FormData) {
  return priceBookSchema.safeParse({
    name: formData.get("name"),
    customerId: formData.get("customerId") ?? undefined,
    currency: formData.get("currency"),
    isDefault: formData.get("isDefault"),
    effectiveFrom: formData.get("effectiveFrom") ?? undefined,
    notes: formData.get("notes") ?? undefined,
  });
}

export async function createPriceBook(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("pricing");
  const parsed = priceBookInput(formData);
  if (!parsed.success) return firstError(parsed.error);
  const data = parsed.data;

  const book = await prisma.$transaction(async (tx) => {
    // Only one default book may be active at a time.
    if (data.isDefault) {
      await tx.priceBook.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
    }
    return tx.priceBook.create({
      data: {
        name: data.name,
        customerId: data.customerId || null,
        currency: data.currency,
        isDefault: data.isDefault,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : null,
        notes: data.notes || null,
      },
    });
  });

  await logActivity({
    entityType: "PriceBook",
    entityId: book.id,
    action: "CREATED",
    detail: book.name,
    userId: session.user.id,
  });
  revalidatePath("/pricebooks");
  redirect(`/pricebooks/${book.id}`);
}

export async function updatePriceBook(
  id: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("pricing");
  const parsed = priceBookInput(formData);
  if (!parsed.success) return firstError(parsed.error);
  const data = parsed.data;

  const book = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.priceBook.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return tx.priceBook.update({
      where: { id },
      data: {
        name: data.name,
        customerId: data.customerId || null,
        currency: data.currency,
        isDefault: data.isDefault,
        effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : null,
        notes: data.notes || null,
      },
    });
  });

  await logActivity({
    entityType: "PriceBook",
    entityId: book.id,
    action: "UPDATED",
    detail: book.name,
    userId: session.user.id,
  });
  revalidatePath("/pricebooks");
  revalidatePath(`/pricebooks/${id}`);
  return null;
}

const BOOK_STATUSES = ["ACTIVE", "DRAFT", "ARCHIVED"] as const;

export async function setPriceBookStatus(id: string, status: string): Promise<void> {
  const session = await requireWrite("pricing");
  const parsed = z.enum(BOOK_STATUSES).safeParse(status);
  if (!parsed.success) throw new Error("Invalid price book status.");

  const book = await prisma.priceBook.update({ where: { id }, data: { status: parsed.data } });
  await logActivity({
    entityType: "PriceBook",
    entityId: id,
    action: "STATUS_CHANGED",
    detail: `${book.name} → ${parsed.data}`,
    userId: session.user.id,
  });
  revalidatePath("/pricebooks");
  revalidatePath(`/pricebooks/${id}`);
}

export async function deletePriceBook(id: string): Promise<void> {
  const session = await requireWrite("pricing");
  const book = await prisma.priceBook.findUniqueOrThrow({
    where: { id },
    include: { _count: { select: { quotes: true } } },
  });
  if (book._count.quotes > 0) {
    throw new Error("This price book is referenced by quotes and cannot be deleted.");
  }

  await prisma.priceBook.delete({ where: { id } });
  await logActivity({
    entityType: "PriceBook",
    entityId: id,
    action: "DELETED",
    detail: book.name,
    userId: session.user.id,
  });
  revalidatePath("/pricebooks");
  redirect("/pricebooks");
}

// ---------------------------------------------------------------------------
// Price book lines
// ---------------------------------------------------------------------------

const bookItemSchema = z.object({
  catalogItemId: z.string().trim().min(1, "Pick a catalog item."),
  unitPrice: z.coerce.number().min(0, "Unit price must be zero or more."),
  discountPct: z.coerce
    .number()
    .min(0, "Discount must be between 0 and 100.")
    .max(100, "Discount must be between 0 and 100."),
});

export async function addPriceBookItem(
  priceBookId: string,
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("pricing");
  const parsed = bookItemSchema.safeParse({
    catalogItemId: formData.get("catalogItemId"),
    unitPrice: formData.get("unitPrice"),
    discountPct: formData.get("discountPct") ?? 0,
  });
  if (!parsed.success) return firstError(parsed.error);

  try {
    const line = await prisma.priceBookItem.create({
      data: { priceBookId, ...parsed.data },
      include: { catalogItem: { select: { code: true } } },
    });
    await logActivity({
      entityType: "PriceBook",
      entityId: priceBookId,
      action: "UPDATED",
      detail: `Added ${line.catalogItem.code} at ${parsed.data.unitPrice}`,
      userId: session.user.id,
    });
  } catch (e) {
    if (isP2002(e)) return { error: "That item is already in this price book." };
    throw e;
  }

  revalidatePath(`/pricebooks/${priceBookId}`);
  revalidatePath("/pricebooks");
  return null;
}

const linePatchSchema = z.object({
  unitPrice: z.coerce.number().min(0, "Unit price must be zero or more."),
  discountPct: z.coerce
    .number()
    .min(0, "Discount must be between 0 and 100.")
    .max(100, "Discount must be between 0 and 100."),
});

export async function updatePriceBookItem(
  id: string,
  unitPrice: number,
  discountPct: number
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireWrite("pricing");
  const parsed = linePatchSchema.safeParse({ unitPrice, discountPct });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.errors[0]?.message ?? "Invalid input." };
  }

  const line = await prisma.priceBookItem.update({
    where: { id },
    data: parsed.data,
    include: { catalogItem: { select: { code: true } } },
  });
  await logActivity({
    entityType: "PriceBook",
    entityId: line.priceBookId,
    action: "UPDATED",
    detail: `${line.catalogItem.code} → ${parsed.data.unitPrice} (-${parsed.data.discountPct}%)`,
    userId: session.user.id,
  });
  revalidatePath(`/pricebooks/${line.priceBookId}`);
  return { ok: true };
}

export async function removePriceBookItem(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const session = await requireWrite("pricing");
  const line = await prisma.priceBookItem.findUnique({
    where: { id },
    include: { catalogItem: { select: { code: true } } },
  });
  if (!line) return { ok: true }; // already gone

  await prisma.priceBookItem.delete({ where: { id } });
  await logActivity({
    entityType: "PriceBook",
    entityId: line.priceBookId,
    action: "UPDATED",
    detail: `Removed ${line.catalogItem.code}`,
    userId: session.user.id,
  });
  revalidatePath(`/pricebooks/${line.priceBookId}`);
  revalidatePath("/pricebooks");
  return { ok: true };
}
