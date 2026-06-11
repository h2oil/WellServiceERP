# Data Model

See `prisma/schema.prisma` for the authoritative definition. String-backed enums are
defined in `src/lib/constants.ts`.

```
User ─┬─< JobAssignment >─ Job
      ├─< Ticket (created/approved)
      ├─< Quote (created/approved)
      └─< Invoice (created)

Customer ─┬─< Contact
          ├─< Well
          ├─< PriceBook (customer-specific; null customer = global default)
          │      └─< PriceBookItem >── CatalogItem
          ├─< Quote ──< QuoteLine >── CatalogItem
          ├─< Job ──┬─< JobAssignment >── User
          │         ├─< JobEquipment >── Equipment
          │         ├─< JobPhase (activity phases + daily crew size)
          │         └─< Ticket ─┬─< TicketLine >── CatalogItem
          │                     └─< WellTestReading
User ──< AvailabilityWindow (rotation/availability periods)
          └─< Invoice ─┬─< InvoiceLine ──(provenance)── Ticket
                       └─< Payment

Equipment ──< EquipmentService (inspection/repair/maintenance/certification)
ActivityLog (polymorphic audit feed)
```

## Key design decisions

- **Price snapshots**: `QuoteLine`/`TicketLine`/`InvoiceLine` store `unitPrice` at the
  time of creation. Price books are *defaults applied at entry*, not live references —
  changing a book never rewrites history.
- **Totals are derived**, never stored: `documentTotals()` recomputes
  subtotal/tax/total from lines on every render.
- **Pipeline provenance**: `Job.quoteId`, `Ticket.jobId`, `InvoiceLine.ticketId` give a
  full audit chain from payment back to quote.
- **Well test readings** hang off the field ticket (the daily data sheet), keyed by
  timestamp — choke size, WHP/WHT, separator P/T, oil/gas/water rates, GOR, BS&W,
  sand, H2S/CO2.
- **Manpower planning**: `JobPhase` date ranges are inclusive and carry a daily
  `crewSize` (demand); `AvailabilityWindow` marks when a person can deploy
  (supply). The forecast derives needed/available/shortfall per day from these —
  nothing is denormalized.
- **Documents** (quote/job/ticket/invoice) get year-scoped sequential numbers:
  `QT-2026-0001`, `JOB-2026-0001`, `FT-2026-0001`, `INV-2026-0001`.
- **SQLite-portable**: no native enums or Decimal; statuses validated by Zod against
  the constant lists, money as floats (acceptable for dev; use Decimal on PostgreSQL).
