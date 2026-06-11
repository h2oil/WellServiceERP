# Architecture

## Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 14, App Router, TypeScript | Single deployable full-stack app |
| Styling | Tailwind CSS | Shared component classes in `globals.css` (`.btn`, `.input`, `.card`, `.table-base`) |
| Database | Prisma ORM + SQLite (dev) | String-backed enums (constants in `src/lib/constants.ts`) keep the schema PostgreSQL-portable |
| Auth | NextAuth (Google OAuth + credentials) | JWT sessions; Prisma adapter persists users |
| Validation | Zod in server actions | |
| Charts | Recharts | Reports module |
| Icons | lucide-react | |

## Directory layout

```
prisma/
  schema.prisma        # full data model (all modules)
  seed.ts              # demo dataset
src/
  app/
    signin/            # public sign-in page
    api/auth/          # NextAuth route handler
    (dashboard)/       # authenticated app shell (sidebar layout)
      dashboard/       # KPI dashboard
      customers/       # CRM: customers, contacts, wells
      pricebooks/      # catalog + default & per-customer price books
      quotes/          # quote builder, statuses, print view
      dispatch/        # jobs, scheduling board, crew/equipment assignment
      tickets/         # field tickets, well test readings, approvals
      invoices/        # invoice generation, payments, print view
      equipment/       # asset register + service work orders
      reports/         # operational & financial reports
      admin/users/     # user & role management
  components/          # shared UI (StatusBadge, PageHeader, StatCard, …)
  lib/
    auth.ts            # NextAuth options, domain allow-list, bootstrap admin
    rbac.ts            # role→module write/approve permissions
    pricing.ts         # price resolution + line/document totals
    numbering.ts       # QT-/JOB-/FT-/INV-yyyy-nnnn sequences
    constants.ts       # roles, statuses, service types, categories
    db.ts, format.ts, activity.ts, password.ts
docs/                  # this documentation
```

## Authentication & authorization

- **Google sign-in** (any Gmail / Google Workspace account). Optionally restricted by
  `ALLOWED_EMAIL_DOMAINS`. New users default to the `VIEWER` role; the **first user to
  sign in is promoted to ADMIN** automatically.
- **Demo credentials login** (`ALLOW_DEMO_LOGIN=true`) authenticates seeded users by
  email/password (scrypt hashes — no external dependency).
- Roles: `ADMIN`, `MANAGER`, `DISPATCHER`, `FIELD_TECH`, `FINANCE`, `VIEWER`.
  All signed-in users can read; writes are gated per module in `src/lib/rbac.ts`
  (`requireWrite("quotes")` etc. inside every server action). Approvals (quotes,
  tickets) require `ADMIN`/`MANAGER`.

## Data-flow conventions

- **Reads**: server components query Prisma directly; list pages support `?q=` search
  via the shared `SearchInput` component.
- **Writes**: server actions (`"use server"` files per module) validate input with Zod,
  call `requireWrite(module)`, then `revalidatePath`. Interactive editors (quote/ticket
  line grids) are client components that submit JSON to server actions.
- **Pricing**: `resolvePricesForCustomer()` resolves each catalog item through
  customer price book → default price book → catalog default, and reports which source
  won. Quotes/tickets snapshot the resolved unit price onto their lines, so later price
  changes never mutate historical documents.
- **Document totals** are always computed from lines (`documentTotals(lines, taxRatePct)`),
  never stored, so they cannot drift.
- **Numbering**: `nextNumber("quote" | "job" | "ticket" | "invoice")` issues
  year-scoped sequential numbers (`QT-2026-0001`).
- **Audit**: `logActivity()` appends to `ActivityLog` for the dashboard feed; failures
  are swallowed so logging can never break a business operation.

## Pipeline integrity rules

- A quote can be **converted to a job** once `APPROVED`; conversion copies customer,
  well and reference data and marks the quote `CONVERTED`.
- Tickets belong to a job; only `SUBMITTED` tickets can be approved; only `APPROVED`
  tickets can be invoiced. Invoicing marks tickets `INVOICED` and links each invoice
  line back to its source ticket for a full audit trail.
- Equipment with expired certification or `OUT_OF_SERVICE`/`MAINTENANCE` status is
  flagged (and blocked) during dispatch assignment.
- Deleting documents is restricted to `DRAFT` status; everything else transitions
  through statuses to preserve history.

## Production notes

- Switch `datasource db` to `postgresql` and run `prisma migrate` for production.
- Set `ALLOW_DEMO_LOGIN=false`, configure `GOOGLE_CLIENT_ID/SECRET`, a strong
  `NEXTAUTH_SECRET`, and `ALLOWED_EMAIL_DOMAINS` for company-only access.
- Money is stored as floats for SQLite compatibility; move to `Decimal` columns on
  PostgreSQL if invoicing at scale.
