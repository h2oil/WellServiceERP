import clsx from "clsx";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { requireUser } from "@/lib/rbac";
import { InviteUserForm } from "./invite-user-form";
import { ActiveToggle, RoleSelect } from "./row-controls";

export const metadata = { title: "Users" };

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: { q?: string; role?: string };
}) {
  const session = await requireUser();
  if (session.user.role !== "ADMIN") {
    return (
      <>
        <PageHeader title="Users" subtitle="User management" />
        <EmptyState
          title="Administrator access required"
          hint="Only administrators can manage users. Contact an administrator if you need access."
        />
      </>
    );
  }

  const q = searchParams.q?.trim() ?? "";
  const roleFilter = ROLES.find((r) => r === searchParams.role);

  const where = {
    ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}),
    ...(roleFilter ? { role: roleFilter } : {}),
  };

  const [users, total, active, admins, fieldTechs] = await Promise.all([
    prisma.user.findMany({ where, orderBy: [{ name: "asc" }] }),
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
    prisma.user.count({ where: { role: "FIELD_TECH" } }),
  ]);

  const chipHref = (role?: Role) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (role) params.set("role", role);
    const qs = params.toString();
    return qs ? `/admin/users?${qs}` : "/admin/users";
  };

  return (
    <>
      <PageHeader title="Users" subtitle="Manage accounts, roles and access" />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total users" value={total} />
        <StatCard label="Active" value={active} tone="positive" />
        <StatCard label="Administrators" value={admins} />
        <StatCard label="Field technicians" value={fieldTechs} />
      </div>

      <details className="card mb-6">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink-700">
          Invite / add user
        </summary>
        <div className="border-t border-ink-100 p-4">
          <InviteUserForm />
        </div>
      </details>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search name or email…" />
        <div className="flex flex-wrap items-center gap-1.5">
          <RoleChip href={chipHref()} label="All" active={!roleFilter} />
          {ROLES.map((r) => (
            <RoleChip
              key={r}
              href={chipHref(r)}
              label={ROLE_LABELS[r]}
              active={roleFilter === r}
            />
          ))}
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyState
          title="No users found"
          hint={
            q || roleFilter
              ? "Try adjusting the search or role filter."
              : "Add a user with the form above."
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>User</th>
                <th>Job title</th>
                <th>Role</th>
                <th>Status</th>
                <th>Sign-in</th>
                <th>Created</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const isSelf = user.id === session.user.id;
                return (
                  <tr key={user.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {user.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.image}
                            alt=""
                            className="h-8 w-8 shrink-0 rounded-full"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
                            {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <Link
                            href={`/admin/users/${user.id}`}
                            className="block truncate text-sm font-medium text-ink-900 hover:text-brand-600"
                          >
                            {user.name ?? "—"}
                            {isSelf && <span className="ml-1.5 text-xs text-ink-400">(you)</span>}
                          </Link>
                          <p className="truncate text-xs text-ink-500">{user.email ?? "—"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-ink-600">{user.jobTitle ?? "—"}</td>
                    <td>
                      <RoleSelect
                        userId={user.id}
                        role={user.role as Role}
                        disabled={isSelf}
                      />
                    </td>
                    <td>
                      <StatusBadge status={user.isActive ? "ACTIVE" : "INACTIVE"} />
                    </td>
                    <td className="text-ink-600">
                      {user.passwordHash ? "Demo login" : "Google"}
                    </td>
                    <td className="whitespace-nowrap text-ink-600">{fmtDate(user.createdAt)}</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        <ActiveToggle
                          userId={user.id}
                          isActive={user.isActive}
                          name={user.name ?? user.email ?? "this user"}
                          disabled={isSelf}
                        />
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="btn-secondary px-2.5 py-1 text-xs"
                        >
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function RoleChip({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={clsx(
        "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors",
        active
          ? "bg-brand-600 text-white ring-brand-600"
          : "bg-white text-ink-600 ring-ink-300 hover:bg-ink-50"
      )}
    >
      {label}
    </Link>
  );
}
