"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { logActivity } from "@/lib/activity";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { requireWrite } from "@/lib/rbac";

export type ActionState = { error?: string; success?: string };

const roleSchema = z.enum(ROLES);

/** Empty string (field left blank) or a password of at least 8 characters. */
const optionalPasswordSchema = z.union([
  z.literal(""),
  z.string().min(8, "Temporary password must be at least 8 characters."),
]);

function roleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role;
}

/** Active admins other than the given user (guards "last admin" operations). */
async function otherActiveAdmins(excludeUserId: string): Promise<number> {
  return prisma.user.count({
    where: { role: "ADMIN", isActive: true, id: { not: excludeUserId } },
  });
}

// ---------------------------------------------------------------------------
// Change a user's role (inline select on the list page / detail form).
// ---------------------------------------------------------------------------

export async function updateRole(userId: string, role: string): Promise<ActionState> {
  const session = await requireWrite("admin");

  const parsed = z
    .object({ userId: z.string().min(1), role: roleSchema })
    .safeParse({ userId, role });
  if (!parsed.success) return { error: "Invalid role selection." };

  if (parsed.data.userId === session.user.id) {
    return { error: "You cannot change your own role." };
  }

  const target = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!target) return { error: "User not found." };
  if (target.role === parsed.data.role) return {};

  if (target.role === "ADMIN" && target.isActive && parsed.data.role !== "ADMIN") {
    if ((await otherActiveAdmins(target.id)) === 0) {
      return { error: "Cannot demote the last active administrator." };
    }
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { role: parsed.data.role },
  });

  await logActivity({
    entityType: "User",
    entityId: target.id,
    action: "ROLE_CHANGED",
    detail: `${target.name ?? target.email}: ${roleLabel(target.role)} → ${roleLabel(parsed.data.role)}`,
    userId: session.user.id,
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { success: "Role updated." };
}

// ---------------------------------------------------------------------------
// Activate / deactivate a user.
// ---------------------------------------------------------------------------

export async function toggleActive(userId: string): Promise<ActionState> {
  const session = await requireWrite("admin");

  const parsed = z.string().min(1).safeParse(userId);
  if (!parsed.success) return { error: "Invalid user." };

  if (parsed.data === session.user.id) {
    return { error: "You cannot deactivate your own account." };
  }

  const target = await prisma.user.findUnique({ where: { id: parsed.data } });
  if (!target) return { error: "User not found." };

  if (target.isActive && target.role === "ADMIN") {
    if ((await otherActiveAdmins(target.id)) === 0) {
      return { error: "Cannot deactivate the last active administrator." };
    }
  }

  const nextActive = !target.isActive;
  await prisma.user.update({ where: { id: target.id }, data: { isActive: nextActive } });

  await logActivity({
    entityType: "User",
    entityId: target.id,
    action: nextActive ? "ACTIVATED" : "DEACTIVATED",
    detail: `${target.name ?? target.email} ${nextActive ? "activated" : "deactivated"}`,
    userId: session.user.id,
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { success: nextActive ? "User activated." : "User deactivated." };
}

// ---------------------------------------------------------------------------
// Invite / add a user.
// ---------------------------------------------------------------------------

const inviteSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  email: z.string().trim().toLowerCase().email("A valid email address is required."),
  role: roleSchema,
  jobTitle: z.string().trim(),
  password: optionalPasswordSchema,
});

export async function inviteUser(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("admin");

  const parsed = inviteSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    role: String(formData.get("role") ?? ""),
    jobTitle: String(formData.get("jobTitle") ?? ""),
    password: String(formData.get("password") ?? "").trim(),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { name, email, role, jobTitle, password } = parsed.data;

  let userId: string;
  try {
    const user = await prisma.user.create({
      data: {
        name,
        email,
        role,
        jobTitle: jobTitle || null,
        passwordHash: password ? hashPassword(password) : null,
      },
    });
    userId = user.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: `A user with the email ${email} already exists.` };
    }
    throw err;
  }

  await logActivity({
    entityType: "User",
    entityId: userId,
    action: "CREATED",
    detail: `${name} (${email}) added as ${roleLabel(role)}`,
    userId: session.user.id,
  });

  revalidatePath("/admin/users");
  return {
    success: password
      ? `${name} added — they can sign in with the demo login.`
      : `${name} added — they will be matched by email when they sign in with Google.`,
  };
}

// ---------------------------------------------------------------------------
// Update profile fields (detail page).
// ---------------------------------------------------------------------------

const profileSchema = z.object({
  userId: z.string().min(1),
  name: z.string().trim().min(1, "Name is required."),
  jobTitle: z.string().trim(),
  phone: z.string().trim(),
  role: roleSchema,
  isActive: z.boolean(),
});

export async function updateProfile(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("admin");

  const parsed = profileSchema.safeParse({
    userId: String(formData.get("userId") ?? ""),
    name: String(formData.get("name") ?? ""),
    jobTitle: String(formData.get("jobTitle") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    role: String(formData.get("role") ?? ""),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { userId, name, jobTitle, phone, role, isActive } = parsed.data;

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "User not found." };

  const isSelf = userId === session.user.id;
  if (isSelf && role !== target.role) {
    return { error: "You cannot change your own role." };
  }
  if (isSelf && !isActive) {
    return { error: "You cannot deactivate your own account." };
  }

  if (target.role === "ADMIN" && target.isActive && (role !== "ADMIN" || !isActive)) {
    if ((await otherActiveAdmins(target.id)) === 0) {
      return { error: "Cannot demote or deactivate the last active administrator." };
    }
  }

  await prisma.user.update({
    where: { id: target.id },
    data: { name, jobTitle: jobTitle || null, phone: phone || null, role, isActive },
  });

  const changes: string[] = [];
  if (name !== target.name) changes.push("name");
  if ((jobTitle || null) !== target.jobTitle) changes.push("job title");
  if ((phone || null) !== target.phone) changes.push("phone");
  if (role !== target.role)
    changes.push(`role ${roleLabel(target.role)} → ${roleLabel(role)}`);
  if (isActive !== target.isActive) changes.push(isActive ? "activated" : "deactivated");

  await logActivity({
    entityType: "User",
    entityId: target.id,
    action: "UPDATED",
    detail: `${name}: ${changes.length ? changes.join(", ") : "no changes"}`,
    userId: session.user.id,
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { success: "Profile updated." };
}

// ---------------------------------------------------------------------------
// Reset demo-login password (detail page).
// ---------------------------------------------------------------------------

const resetPasswordSchema = z.object({
  userId: z.string().min(1),
  password: z.string().min(8, "New password must be at least 8 characters."),
});

export async function resetPassword(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await requireWrite("admin");

  const parsed = resetPasswordSchema.safeParse({
    userId: String(formData.get("userId") ?? ""),
    password: String(formData.get("password") ?? "").trim(),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const target = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!target) return { error: "User not found." };

  await prisma.user.update({
    where: { id: target.id },
    data: { passwordHash: hashPassword(parsed.data.password) },
  });

  await logActivity({
    entityType: "User",
    entityId: target.id,
    action: "PASSWORD_RESET",
    detail: `Demo-login password set for ${target.name ?? target.email}`,
    userId: session.user.id,
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${target.id}`);
  return { success: "Demo-login password set." };
}
