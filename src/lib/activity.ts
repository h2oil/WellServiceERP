import { prisma } from "@/lib/db";

export async function logActivity(params: {
  entityType: string;
  entityId: string;
  action: string;
  detail?: string;
  userId?: string | null;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        detail: params.detail,
        userId: params.userId ?? undefined,
      },
    });
  } catch {
    // Activity logging must never break the main operation.
  }
}
