"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { fmtStatus } from "@/lib/format";

/** Status dropdown that syncs its value to the `status` query-string parameter. */
export function StatusFilter({ statuses }: { statuses: readonly string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const value = searchParams.get("status") ?? "";

  function onChange(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("status", next);
    else params.delete("status");
    router.replace(`${pathname}?${params.toString()}`);
  }

  return (
    <select
      aria-label="Filter by status"
      className="input w-auto"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All statuses</option>
      {statuses.map((s) => (
        <option key={s} value={s}>
          {fmtStatus(s)}
        </option>
      ))}
    </select>
  );
}
