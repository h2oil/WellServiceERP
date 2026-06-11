import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { Role } from "@/lib/constants";

// Module-level permissions. "write" implies create/update/status changes.
export type Module =
  | "customers"
  | "pricing"
  | "quotes"
  | "dispatch"
  | "tickets"
  | "invoices"
  | "equipment"
  | "reports"
  | "admin";

const WRITE: Record<Module, Role[]> = {
  customers: ["ADMIN", "MANAGER", "DISPATCHER"],
  pricing: ["ADMIN", "MANAGER", "FINANCE"],
  quotes: ["ADMIN", "MANAGER", "FINANCE"],
  dispatch: ["ADMIN", "MANAGER", "DISPATCHER"],
  tickets: ["ADMIN", "MANAGER", "DISPATCHER", "FIELD_TECH"],
  invoices: ["ADMIN", "MANAGER", "FINANCE"],
  equipment: ["ADMIN", "MANAGER", "DISPATCHER", "FIELD_TECH"],
  reports: ["ADMIN", "MANAGER", "FINANCE"],
  admin: ["ADMIN"],
};

// Roles allowed to approve documents (tickets, quotes).
const APPROVE: Role[] = ["ADMIN", "MANAGER"];

export function canWrite(role: Role, module: Module): boolean {
  return WRITE[module].includes(role);
}

export function canApprove(role: Role): boolean {
  return APPROVE.includes(role);
}

/** All signed-in users can read every module; writes are role-gated. */
export function canRead(_role: Role, _module: Module): boolean {
  return true;
}

/** For server components/actions: returns session or redirects to sign-in. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) redirect("/signin");
  return session;
}

/** For server actions: throws unless the user's role can write to the module. */
export async function requireWrite(module: Module) {
  const session = await requireUser();
  if (!canWrite(session.user.role, module)) {
    throw new Error("You do not have permission to perform this action.");
  }
  return session;
}
