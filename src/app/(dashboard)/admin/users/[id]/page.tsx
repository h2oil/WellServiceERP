import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtStatus } from "@/lib/format";
import { requireUser } from "@/lib/rbac";
import { ProfileForm, ResetPasswordForm } from "./forms";

export const metadata = { title: "User detail" };

export default async function AdminUserDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await requireUser();
  if (session.user.role !== "ADMIN") {
    return (
      <>
        <PageHeader title="User detail" subtitle="User management" />
        <EmptyState
          title="Administrator access required"
          hint="Only administrators can manage users. Contact an administrator if you need access."
        />
      </>
    );
  }

  const [user, activity] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.id },
      include: {
        _count: {
          select: {
            quotesCreated: true,
            ticketsCreated: true,
            invoicesCreated: true,
            jobAssignments: true,
          },
        },
      },
    }),
    prisma.activityLog.findMany({
      where: { userId: params.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  if (!user) notFound();

  const isSelf = user.id === session.user.id;

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {user.name ?? user.email ?? "User"}
            <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
          </span>
        }
        subtitle={
          <>
            {user.email ?? "No email"} · {ROLE_LABELS[user.role as Role] ?? user.role} ·{" "}
            {user.passwordHash ? "Demo login" : "Google sign-in"} · Created{" "}
            {fmtDate(user.createdAt)}
          </>
        }
        actions={
          <Link href="/admin/users" className="btn-secondary">
            Back to users
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Quotes created" value={user._count.quotesCreated} />
        <StatCard label="Field tickets created" value={user._count.ticketsCreated} />
        <StatCard label="Invoices created" value={user._count.invoicesCreated} />
        <StatCard label="Job assignments" value={user._count.jobAssignments} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
              Profile
            </h2>
            <ProfileForm
              user={{
                id: user.id,
                name: user.name,
                jobTitle: user.jobTitle,
                phone: user.phone,
                role: user.role as Role,
                isActive: user.isActive,
              }}
              isSelf={isSelf}
            />
          </section>

          <section className="card">
            <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
              Reset demo password
            </h2>
            <ResetPasswordForm userId={user.id} />
          </section>
        </div>

        <section className="card self-start">
          <h2 className="border-b border-ink-200 px-4 py-3 text-sm font-semibold text-ink-900">
            Recent activity
          </h2>
          {activity.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-400">
              No activity recorded for this user yet.
            </p>
          ) : (
            <ul className="divide-y divide-ink-100">
              {activity.map((log) => (
                <li key={log.id} className="px-4 py-3">
                  <p className="text-sm text-ink-700">
                    <span className="font-medium">{fmtStatus(log.action)}</span>
                    <span className="text-ink-400"> · {log.entityType}</span>
                  </p>
                  {log.detail && <p className="text-sm text-ink-500">{log.detail}</p>}
                  <p className="mt-0.5 text-xs text-ink-400">{fmtDateTime(log.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
