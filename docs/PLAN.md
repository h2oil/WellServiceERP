# H2Oil Well Services ERP — Project Plan

## Vision

A modular, web-based operations-management ERP for **H2Oil Well Services** — a well testing
and upstream well services company. The system manages the full service-company revenue
cycle:

```
Quote  →  Job (Dispatch)  →  Field Tickets  →  Invoice  →  Payment
   ↑            ↑                  ↑
Price Books   Crew &           Well test data
(per customer) Equipment        capture (readings,
               availability     signatures)
```

plus the supporting asset side: **equipment lifecycle** (inspections, certifications,
repairs, maintenance) and **reporting** (revenue, utilization, pipeline, receivables).

## Product pillars

| Pillar | Summary |
|---|---|
| **Quote** | Quote generation, customer-specific price management, sales pipeline |
| **Dispatch** | Equipment availability, crew assignment, job scheduling board |
| **Ticket** | Mobile-friendly field tickets, well-test data capture, offline drafts, signatures, approval workflow |
| **Invoice** | One-click invoice from approved tickets, comprehensive billing, VAT treatments, payments |
| **Equipment Services** | Asset register, inspections, repairs, maintenance, certification tracking |
| **Reports** | KPI dashboards, revenue/utilization/receivables reporting |

## Domain focus — well testing & upstream services

- Service lines: surface well testing, DST, early production facilities, flowback &
  clean-up, sand management, nitrogen services, coiled tubing, slickline, cementing,
  stimulation, completions, downhole gauges, sampling/PVT, reservoir engineering,
  well site supervision, equipment rental.
- Field tickets capture **well test readings** (choke size, WHP/WHT, separator P/T,
  oil/gas/water rates, GOR, BS&W, sand rate, H2S/CO2) alongside billable line items.
- Day-rate commercial model: equipment day rates, personnel day rates, lump-sum
  mobilization, standby rates, consumables and disbursements.
- Multi-currency (USD/GBP/EUR/RON) and UK-aware VAT treatments (standard, reverse
  charge, outside scope — e.g. UKCS work beyond 12nm, zero-rated).

## Architecture (summary — see ARCHITECTURE.md)

- **Next.js 14 (App Router) + TypeScript + Tailwind CSS** single deployable web app
- **Prisma ORM** — SQLite for development, PostgreSQL-ready for production
- **NextAuth** — Google (Gmail) sign-in + optional seeded demo credentials
- Role-based access control: Admin, Operations Manager, Dispatcher, Field Technician,
  Finance, Viewer
- Server components for reads, server actions for writes, Zod validation

## Delivery phases

### Phase 1 — Foundation ✅
- [x] Project scaffold (Next.js, Tailwind, Prisma, NextAuth)
- [x] Full data model for all modules
- [x] Google sign-in + demo credentials login, first-user-becomes-admin bootstrap
- [x] RBAC, pricing engine (customer price book → default book → catalog), document
      numbering, app shell & shared UI components
- [x] Seed data: users, customers, wells, catalog, price books, fleet, quotes, jobs,
      tickets with test readings, invoices

### Phase 2 — Core modules ✅
- [x] **CRM**: customers, contacts, wells
- [x] **Pricing**: service/equipment catalog, default + per-customer price books
- [x] **Quotes**: builder with price-book-driven lines, statuses, approval, printable
      quote, convert-to-job
- [x] **Dispatch**: job lifecycle, scheduling board, crew assignment, equipment
      assignment with availability/certification checks
- [x] **Field Tickets**: daily tickets from job data, billable lines, well test
      readings, signature capture, submit/approve/reject workflow, offline draft support
- [x] **Invoices**: generate from approved tickets (single or batched), manual lines,
      VAT treatment, payments, printable invoice
- [x] **Equipment Services**: asset register, status board, inspections/repairs/
      maintenance/certification work orders, due-date alerts
- [x] **Reports**: operations dashboard, revenue & pipeline, equipment utilization,
      receivables aging
- [x] **Admin**: user & role management

### Phase 2.5 — Planning & forecasting ✅
- [x] Zoomable, groupable Gantt schedule board (day/week/month scales,
      phase-segmented bars, per-job show/hide, collapsible customer groups)
- [x] Job activity phases with daily crew sizes (drive Gantt + forecast)
- [x] Resources view: personnel & equipment lanes — who is where, conflicts,
      availability underlay
- [x] Manpower forecast: daily demand vs availability, shortfall detection,
      weekly availability matrix, availability window management

### Phase 3 — Hardening & extensions (backlog)
- [ ] File attachments (photos on tickets, certificates on equipment)
- [ ] Customer portal (ticket/invoice self-service approval)
- [ ] Accounting export (QuickBooks/Sage/Xero CSV + API)
- [ ] E-invoicing network integrations
- [ ] Timesheets & payroll export; competency/certification matrix for personnel
- [ ] HSE module: JSAs, permits, incident reporting
- [ ] Purchasing: POs, vendor invoices, approval limits
- [ ] Full offline PWA mode with background sync
- [ ] PostgreSQL migration + multi-entity (UK Ltd / Romanian SRL) support
- [ ] Automated tests (unit + Playwright e2e), CI pipeline

## Non-goals (for now)

Accounting general ledger, payroll processing, drilling/geology data management —
the ERP integrates with specialist systems rather than replacing them.
