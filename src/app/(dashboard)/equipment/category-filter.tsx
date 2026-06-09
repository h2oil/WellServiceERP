"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { EQUIPMENT_CATEGORIES } from "@/lib/constants";

/** Category dropdown that syncs its value to the `category` query parameter. */
export function CategoryFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("category") ?? "";

  return (
    <select
      aria-label="Filter by category"
      className="input w-auto"
      value={current}
      onChange={(e) => {
        const params = new URLSearchParams(searchParams.toString());
        if (e.target.value) params.set("category", e.target.value);
        else params.delete("category");
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname);
      }}
    >
      <option value="">All categories</option>
      {EQUIPMENT_CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {category}
        </option>
      ))}
    </select>
  );
}
