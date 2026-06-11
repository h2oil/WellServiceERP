# Module Specifications

Functional spec for each module. All list pages support search (`?q=`), status filters
where noted, and respect RBAC (see ARCHITECTURE.md).

---

## 1. CRM — Customers (`/customers`)

- Customer list: code, name, status (Active/Prospect/Inactive), country, currency,
  payment terms, open balance.
- Customer detail: billing details (VAT number, tax treatment, terms), **contacts**
  (primary flag), **wells** (field, onshore/offshore, country, status), linked price
  books, and tabs of related quotes / jobs / invoices with totals.
- Create/edit customer, contacts and wells. Wells are the anchor for jobs and
  test data (operators reconcile per well).

## 2. Price Management (`/pricebooks`)

- **Service & equipment catalog**: coded items (services, equipment, personnel,
  consumables, disbursements) with unit and default/list price.
- **Price books**: one global default book plus any number of **customer-specific
  books** (negotiated call-off/frame-agreement rates, own currency, effective date).
- Price resolution at quoting/ticketing time: customer book → default book → catalog
  default; the UI shows which source supplied each rate.
- Editable book lines with per-item discount %; archive/activate books.

## 3. Quotes (`/quotes`)

- Pipeline list with status chips (Draft → Sent → Approved/Rejected/Expired →
  Converted) and value totals.
- Quote builder: customer (pulls their price book + currency + tax defaults), contact,
  well, service type, validity date; line grid grouped by section (Mobilization /
  Equipment / Personnel / Services / Consumables / Disbursements) with
  qty × unit price × discount; live subtotal/tax/total.
- Add lines from the priced catalog (one click, price pre-resolved) or free-text lines.
- Status workflow with timestamps: send, approve (Manager/Admin), reject, expire.
- **Convert to job** (approved quotes): creates a dispatch-ready job carrying customer,
  well, PO/AFE references; quote becomes `CONVERTED`.
- Printable quote document (print-to-PDF) with company branding and totals.

## 4. Dispatch (`/dispatch`)

- Four views: **Board** (Gantt), **List**, **Resources**, **Forecast**.
- **Schedule board (Gantt)**: zoomable time scale (day / week / month) with
  adjustable window and prev/next/today navigation (URL-addressable);
  **phase-segmented job bars** (rig up, operate, frac, well test… colored per
  `PHASE_TYPES`); group-by customer/status with collapsible groups (collapsed
  groups condense to a single stacked lane); per-job show/hide toggles
  (persisted locally); today marker and weekend shading.
- **Job phases**: each job carries a phase plan (name, inclusive date range,
  daily crew size) edited on the job page — phases drive both the Gantt
  segments and the manpower forecast.
- **Resources view** ("who is where"): timeline lanes per person — availability
  windows as underlay, job assignment bars on top, double-booking conflicts
  highlighted — and per equipment unit; daily available vs assigned totals.
- **Manpower forecast** (`/dispatch/forecast`): daily crew demand from job
  phases (stacked by customer) vs personnel supply from availability windows;
  shortfall strip (surplus/exact/understaffed per day), campaign schedule
  table, weekly availability matrix per person, availability management and
  CSV export. Horizon selectable (30–180 days).
- Job detail: schedule (planned vs actual), location, PO/AFE/cost-center references,
  description; **crew assignment** (role on job, date range) and **equipment
  assignment** (date range) pickers.
- Availability guards: warns/blocks assigning equipment that is on another job in the
  window, out of service, in maintenance, or **certification-expired**; warns on crew
  double-booking.
- Status workflow: Planned → Dispatched → In Progress → Completed → Invoiced → Closed
  (or Cancelled), with actual start/end stamps; equipment status flips to ON_JOB /
  AVAILABLE on dispatch/completion.
- Each job links its field tickets and invoices for end-to-end traceability.

## 5. Field Tickets (`/tickets`)

- Mobile-first daily work ticket per job: work summary, billable **line items**
  (pre-filled from the job's quote/price book), customer representative, and
  **digital signature capture** (draw-to-sign on touch or mouse).
- **Well test readings** table per ticket: time, choke (1/64"), WHP/WHT, separator P/T,
  oil/gas/water rates, GOR, BS&W, sand rate, H2S/CO2 — the daily test data sheet.
- Workflow: Draft → Submitted → Approved (Manager/Admin) / Rejected (with reason) →
  Invoiced (locked). Approved data flows straight to invoicing.
- **Offline support**: ticket drafts are kept in browser storage while disconnected
  and synced when back online.
- Printable ticket (customer copy with signature and readings).

## 6. Invoices (`/invoices`)

- **One-click generation from approved tickets**: pick a customer (and optionally a
  job), select un-invoiced approved tickets, and the invoice is built with one line
  per ticket line, each line traceable to its source ticket. Tickets flip to
  `INVOICED`.
- Manual invoices and additional free-text lines also supported.
- Header: currency, **VAT treatment** (standard / reverse charge / outside scope /
  zero-rated) with the right tax math and legal note, PO/AFE references, terms-driven
  due date.
- **Payments**: record payments (method, reference); status auto-advances
  Draft → Issued → Partially Paid → Paid, with Overdue highlighting; void support.
- Receivables summary (outstanding, overdue) and printable invoice document.

## 7. Equipment Services (`/equipment`)

- **Asset register**: asset code, category (separator, surge tank, choke manifold,
  flare boom, ESD, sand filter, gauges, lab cabin, nitrogen unit…), pressure rating,
  serial, base location, day rate, status (Available / On Job / Maintenance / Out of
  Service).
- **Certification & inspection tracking**: cert expiry and next-inspection dates with
  expiring-soon (≤30/60/90 days) and overdue alerts; out-of-cert units are blocked
  from dispatch.
- **Service work orders** per unit: Inspection / Repair / Maintenance / Certification,
  with status, due/completed dates, findings, cost and technician; history per asset.
- Utilization data (days on job) feeds the Reports module.

## 8. Reports & Dashboards (`/dashboard`, `/reports`)

- **Operations dashboard**: live KPIs (active jobs, pending tickets, unbilled approved
  ticket value, outstanding/overdue AR, equipment status mix, expiring certifications),
  this-week schedule and recent activity feed.
- **Revenue report**: invoiced revenue by month/customer/service type (charts + tables).
- **Pipeline report**: quote funnel by status and win rate.
- **Equipment utilization**: days on job vs available per unit/category, top earners.
- **Receivables aging**: current / 1–30 / 31–60 / 61–90 / 90+ buckets per customer.
- All tables exportable to CSV.

## 9. Admin (`/admin/users`)

- User list with role assignment (Admin, Operations Manager, Dispatcher, Field
  Technician, Finance, Viewer), activate/deactivate.
- Google sign-ins create `VIEWER` users pending role assignment; first user becomes
  Admin.
