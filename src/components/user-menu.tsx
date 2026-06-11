"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import { ROLE_LABELS, type Role } from "@/lib/constants";

export function UserMenu({
  name,
  email,
  image,
  role,
}: {
  name: string | null | undefined;
  email: string | null | undefined;
  image: string | null | undefined;
  role: Role;
}) {
  return (
    <div className="flex items-center gap-3 border-t border-ink-800 px-4 py-3">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" />
      ) : (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
          {(name ?? email ?? "?").charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-white">{name ?? email}</p>
        <p className="truncate text-xs text-ink-400">{ROLE_LABELS[role] ?? role}</p>
      </div>
      <button
        type="button"
        title="Sign out"
        onClick={() => signOut({ callbackUrl: "/signin" })}
        className="rounded-md p-1.5 text-ink-400 transition-colors hover:bg-ink-800 hover:text-white"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}
