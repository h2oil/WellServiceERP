# CLAUDE.md — project conventions

ERP for H2Oil Well Services (well testing & upstream services). Next.js 14 App Router +
TypeScript + Tailwind + Prisma (SQLite dev) + NextAuth (Google + seeded demo credentials).

## Commands

- `npm run dev` / `npm run build` / `npm run typecheck`
- `npm run db:push`, `npm run db:seed`, `npm run db:reset`
- Demo users seeded with password `h2oil-demo` (admin@h2oil.co.uk etc.)

## Conventions (follow these when extending)

- **Reads** = server components querying Prisma directly. **Writes** = server actions in
  a module-local `actions.ts` (`"use server"`), each calling `requireWrite("<module>")`
  from `src/lib/rbac.ts` and validating with Zod, then `revalidatePath`.
- String-backed enums only (SQLite) — every status/category lives in
  `src/lib/constants.ts`; render with `<StatusBadge>`; never hardcode status strings in
  components.
- Money: floats + `lineTotal`/`documentTotals` from `src/lib/pricing.ts` — totals are
  always derived from lines, never stored. Format with `money()` from `src/lib/format.ts`.
- Prices come from `resolvePricesForCustomer()` (customer book → default book → catalog)
  and are snapshotted onto document lines at entry time.
- Document numbers via `nextNumber()` (`QT-/JOB-/FT-/INV-YYYY-NNNN`).
- Shared UI: `PageHeader`, `StatusBadge`, `StatCard`, `EmptyState`, `SearchInput`
  (syncs `?q=`), `ConfirmButton`; Tailwind component classes `.btn-primary`,
  `.btn-secondary`, `.input`, `.label`, `.card`, `.table-base` from `globals.css`.
- List pages accept `searchParams` (`q`, `status`) for search/filtering.
- Log notable mutations with `logActivity()` (entityType/entityId/action/detail/userId).
- Status transitions only (no hard deletes except DRAFT documents).

## Docs

`docs/PLAN.md` (roadmap), `docs/ARCHITECTURE.md`, `docs/MODULES.md` (feature specs),
`docs/DATA_MODEL.md`. Keep these in sync with behavior changes.

Also read `CLAUDE.local.md` if present (local-only notes, never committed).
