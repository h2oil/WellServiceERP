import { Droplets } from "lucide-react";
import Link from "next/link";

import { SidebarNav } from "@/components/sidebar-nav";
import { UserMenu } from "@/components/user-menu";
import { auth, ensureBootstrapAdmin } from "@/lib/auth";
import { COMPANY, type Role } from "@/lib/constants";
import { requireUser } from "@/lib/rbac";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser();
  await ensureBootstrapAdmin(session.user.id);
  const fresh = await auth(); // re-read in case bootstrap promoted this user
  const user = fresh?.user ?? session.user;

  return (
    <div className="flex min-h-screen">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-ink-900 lg:flex">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight text-white">{COMPANY.name}</p>
            <p className="text-[11px] leading-tight text-ink-400">{COMPANY.tagline}</p>
          </div>
        </Link>
        <SidebarNav role={user.role} />
        <UserMenu name={user.name} email={user.email} image={user.image} role={user.role} />
      </aside>

      {/* Mobile top bar */}
      <div className="no-print fixed inset-x-0 top-0 z-40 flex items-center justify-between bg-ink-900 px-4 py-3 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 text-white">
          <Droplets className="h-5 w-5 text-brand-500" />
          <span className="text-sm font-bold">{COMPANY.name}</span>
        </Link>
        <MobileNav role={user.role} />
      </div>

      <main className="min-w-0 flex-1 px-4 pb-12 pt-16 sm:px-6 lg:ml-60 lg:pt-6">
        {children}
      </main>
    </div>
  );
}

function MobileNav({ role }: { role: Role }) {
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-md border border-ink-700 px-3 py-1.5 text-sm text-ink-200">
        Menu
      </summary>
      <div className="absolute right-0 top-10 w-56 rounded-lg bg-ink-900 p-2 shadow-xl ring-1 ring-ink-700">
        <SidebarNav role={role} />
      </div>
    </details>
  );
}
