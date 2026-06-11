"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { CURRENCIES, CUSTOMER_STATUSES, TAX_TREATMENTS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { requireWrite } from "@/lib/rbac";
import { WELL_STATUSES, WELL_TYPES } from "./helpers";

// ---------------------------------------------------------------------------
// Shared parsing helpers
// ---------------------------------------------------------------------------

const EMAIL_RE = /^\S+@\S+\.\S+$/;

/** Optional free-text field: trims and maps empty strings to null. */
const optionalText = z
  .string()
  .max(2000, "Text is too long")
  .optional()
  .transform((v) => {
    const trimmed = v?.trim();
    return trimmed ? trimmed : null;
  });

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input.";
}

function isUniqueConstraintError(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Bounce back to the customer detail page with a friendly error banner. */
function redirectWithError(path: string, error: string): never {
  redirect(`${path}?error=${encodeURIComponent(error)}`);
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

const CUSTOMER_FORM_FIELDS = [
  "code",
  "name",
  "status",
  "currency",
  "country",
  "vatNumber",
  "taxTreatment",
  "taxRatePct",
  "paymentTermsDays",
  "billingAddress",
  "website",
  "notes",
] as const;

const customerSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Customer code is required")
    .max(16, "Customer code must be 16 characters or fewer")
    .transform((v) => v.toUpperCase())
    .pipe(
      z
        .string()
        .regex(/^[A-Z0-9][A-Z0-9-]*$/, "Code may only contain letters, numbers and dashes")
    ),
  name: z.string().trim().min(1, "Customer name is required").max(160),
  status: z.enum(CUSTOMER_STATUSES),
  currency: z.enum(CURRENCIES),
  country: optionalText,
  vatNumber: optionalText,
  taxTreatment: z.enum(TAX_TREATMENTS),
  taxRatePct: z.coerce
    .number({ invalid_type_error: "Tax rate must be a number" })
    .min(0, "Tax rate cannot be negative")
    .max(100, "Tax rate cannot exceed 100%"),
  paymentTermsDays: z.coerce
    .number({ invalid_type_error: "Payment terms must be a number of days" })
    .int("Payment terms must be a whole number of days")
    .min(0, "Payment terms cannot be negative")
    .max(365, "Payment terms cannot exceed 365 days"),
  billingAddress: optionalText,
  website: optionalText,
  notes: optionalText,
});

function customerInput(formData: FormData) {
  return Object.fromEntries(CUSTOMER_FORM_FIELDS.map((f) => [f, str(formData, f)]));
}

/**
 * Bounce back to the create/edit form, echoing the submitted values via query
 * params so the user does not lose their input.
 */
function redirectToCustomerForm(path: string, formData: FormData, error: string): never {
  const params = new URLSearchParams();
  for (const field of CUSTOMER_FORM_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value.length > 0) params.set(field, value);
  }
  params.set("error", error);
  redirect(`${path}?${params.toString()}`);
}

export async function createCustomer(formData: FormData) {
  const session = await requireWrite("customers");

  const parsed = customerSchema.safeParse(customerInput(formData));
  if (!parsed.success) {
    redirectToCustomerForm("/customers/new", formData, firstIssue(parsed.error));
  }

  let created: { id: string };
  try {
    created = await prisma.customer.create({ data: parsed.data, select: { id: true } });
  } catch (e) {
    if (isUniqueConstraintError(e)) {
      redirectToCustomerForm(
        "/customers/new",
        formData,
        `Customer code "${parsed.data.code}" is already in use — choose another.`
      );
    }
    throw e;
  }

  await logActivity({
    entityType: "Customer",
    entityId: created.id,
    action: "CREATED",
    detail: `${parsed.data.code} — ${parsed.data.name}`,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  redirect(`/customers/${created.id}`);
}

export async function updateCustomer(customerId: string, formData: FormData) {
  const session = await requireWrite("customers");
  const editPath = `/customers/${customerId}/edit`;

  const parsed = customerSchema.safeParse(customerInput(formData));
  if (!parsed.success) {
    redirectToCustomerForm(editPath, formData, firstIssue(parsed.error));
  }

  try {
    await prisma.customer.update({ where: { id: customerId }, data: parsed.data });
  } catch (e) {
    if (isUniqueConstraintError(e)) {
      redirectToCustomerForm(
        editPath,
        formData,
        `Customer code "${parsed.data.code}" is already in use — choose another.`
      );
    }
    throw e;
  }

  await logActivity({
    entityType: "Customer",
    entityId: customerId,
    action: "UPDATED",
    detail: `${parsed.data.code} — ${parsed.data.name}`,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  revalidatePath(`/customers/${customerId}`);
  redirect(`/customers/${customerId}`);
}

/** Hard delete — only allowed while the customer has no quotes, jobs or invoices. */
export async function deleteCustomer(customerId: string) {
  const session = await requireWrite("customers");

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: {
      code: true,
      name: true,
      _count: { select: { quotes: true, jobs: true, invoices: true } },
    },
  });
  if (!customer) redirect("/customers");

  const { quotes, jobs, invoices } = customer._count;
  if (quotes + jobs + invoices > 0) {
    redirectWithError(
      `/customers/${customerId}/edit`,
      `Cannot delete ${customer.name}: it has ${quotes} quote(s), ${jobs} job(s) and ` +
        `${invoices} invoice(s). Set the customer to Inactive instead.`
    );
  }

  await prisma.customer.delete({ where: { id: customerId } });
  await logActivity({
    entityType: "Customer",
    entityId: customerId,
    action: "DELETED",
    detail: `${customer.code} — ${customer.name}`,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  redirect("/customers");
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

const contactSchema = z.object({
  name: z.string().trim().min(1, "Contact name is required").max(160),
  jobTitle: optionalText,
  email: optionalText.refine((v) => v === null || EMAIL_RE.test(v), {
    message: "Enter a valid email address",
  }),
  phone: optionalText,
  notes: optionalText,
  isPrimary: z.boolean(),
});

function contactInput(formData: FormData) {
  return {
    name: str(formData, "name"),
    jobTitle: str(formData, "jobTitle"),
    email: str(formData, "email"),
    phone: str(formData, "phone"),
    notes: str(formData, "notes"),
    isPrimary: formData.get("isPrimary") === "on",
  };
}

export async function addContact(customerId: string, formData: FormData) {
  const session = await requireWrite("customers");
  const detailPath = `/customers/${customerId}`;

  const parsed = contactSchema.safeParse(contactInput(formData));
  if (!parsed.success) redirectWithError(detailPath, firstIssue(parsed.error));

  const data = parsed.data;
  await prisma.$transaction(async (tx) => {
    if (data.isPrimary) {
      await tx.contact.updateMany({ where: { customerId }, data: { isPrimary: false } });
    }
    await tx.contact.create({ data: { ...data, customerId } });
  });

  await logActivity({
    entityType: "Customer",
    entityId: customerId,
    action: "CONTACT_ADDED",
    detail: data.name,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  revalidatePath(detailPath);
  redirect(detailPath);
}

export async function updateContact(contactId: string, formData: FormData) {
  const session = await requireWrite("customers");

  const existing = await prisma.contact.findUnique({
    where: { id: contactId },
    select: { customerId: true },
  });
  if (!existing) redirect("/customers");
  const detailPath = `/customers/${existing.customerId}`;

  const parsed = contactSchema.safeParse(contactInput(formData));
  if (!parsed.success) redirectWithError(detailPath, firstIssue(parsed.error));

  const data = parsed.data;
  await prisma.$transaction(async (tx) => {
    if (data.isPrimary) {
      await tx.contact.updateMany({
        where: { customerId: existing.customerId, id: { not: contactId } },
        data: { isPrimary: false },
      });
    }
    await tx.contact.update({ where: { id: contactId }, data });
  });

  await logActivity({
    entityType: "Customer",
    entityId: existing.customerId,
    action: "CONTACT_UPDATED",
    detail: data.name,
    userId: session.user.id,
  });
  revalidatePath(detailPath);
  redirect(detailPath);
}

export async function deleteContact(contactId: string) {
  const session = await requireWrite("customers");

  const existing = await prisma.contact.findUnique({
    where: { id: contactId },
    select: { customerId: true, name: true },
  });
  if (!existing) redirect("/customers");
  const detailPath = `/customers/${existing.customerId}`;

  await prisma.contact.delete({ where: { id: contactId } });

  await logActivity({
    entityType: "Customer",
    entityId: existing.customerId,
    action: "CONTACT_REMOVED",
    detail: existing.name,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  revalidatePath(detailPath);
  redirect(detailPath);
}

// ---------------------------------------------------------------------------
// Wells
// ---------------------------------------------------------------------------

const wellSchema = z.object({
  name: z.string().trim().min(1, "Well name is required").max(160),
  field: optionalText,
  type: z.enum(WELL_TYPES),
  country: optionalText,
  status: z.enum(WELL_STATUSES),
});

function wellInput(formData: FormData) {
  return {
    name: str(formData, "name"),
    field: str(formData, "field"),
    type: str(formData, "type"),
    country: str(formData, "country"),
    status: str(formData, "status"),
  };
}

export async function addWell(customerId: string, formData: FormData) {
  const session = await requireWrite("customers");
  const detailPath = `/customers/${customerId}`;

  const parsed = wellSchema.safeParse(wellInput(formData));
  if (!parsed.success) redirectWithError(detailPath, firstIssue(parsed.error));

  await prisma.well.create({ data: { ...parsed.data, customerId } });

  await logActivity({
    entityType: "Customer",
    entityId: customerId,
    action: "WELL_ADDED",
    detail: parsed.data.name,
    userId: session.user.id,
  });
  revalidatePath("/customers");
  revalidatePath(detailPath);
  redirect(detailPath);
}

export async function updateWell(wellId: string, formData: FormData) {
  const session = await requireWrite("customers");

  const existing = await prisma.well.findUnique({
    where: { id: wellId },
    select: { customerId: true },
  });
  if (!existing) redirect("/customers");
  const detailPath = `/customers/${existing.customerId}`;

  const parsed = wellSchema.safeParse(wellInput(formData));
  if (!parsed.success) redirectWithError(detailPath, firstIssue(parsed.error));

  await prisma.well.update({ where: { id: wellId }, data: parsed.data });

  await logActivity({
    entityType: "Customer",
    entityId: existing.customerId,
    action: "WELL_UPDATED",
    detail: parsed.data.name,
    userId: session.user.id,
  });
  revalidatePath(detailPath);
  redirect(detailPath);
}
