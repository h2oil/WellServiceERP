# H2Oil Well Services ERP

Web-based operations management for **well testing and upstream well services**:
quote it, dispatch it, ticket it, invoice it — with full equipment lifecycle tracking
and reporting.

```
Quote → Dispatch → Field Ticket → Invoice → Payment
          (crew & equipment)  (well test data, signatures)
```

## Modules

| Module | Highlights |
|---|---|
| **Quotes** | Quote builder, customer-specific price books, approval workflow, convert-to-job, printable PDF |
| **Dispatch** | Job scheduling board, crew assignment, equipment availability & certification checks |
| **Field Tickets** | Mobile-friendly daily tickets, well test readings (choke, WHP, rates, GOR, BS&W…), digital signatures, offline drafts, approval workflow |
| **Invoices** | One-click invoice from approved tickets, batch billing, VAT treatments (standard/reverse charge/outside scope), payments & receivables |
| **Equipment Services** | Asset register, inspections, repairs, maintenance, certification expiry alerts |
| **Reports** | KPI dashboard, revenue, quote pipeline, equipment utilization, receivables aging |
| **CRM & Admin** | Customers, contacts, wells; user & role management |

## Getting started

```bash
npm install
cp .env.example .env        # defaults work out of the box for local dev
npm run db:push             # create the SQLite database
npm run db:seed             # load demo data
npm run dev                 # http://localhost:3000
```

Sign in with a demo account (password **`h2oil-demo`**):

| Email | Role |
|---|---|
| `admin@h2oil.co.uk` | Administrator |
| `ops@h2oil.co.uk` | Operations Manager |
| `dispatch@h2oil.co.uk` | Dispatcher |
| `tech1@h2oil.co.uk` | Field Technician |
| `finance@h2oil.co.uk` | Finance |

### Google (Gmail) sign-in

Create OAuth credentials at <https://console.cloud.google.com/apis/credentials> with
redirect URI `http://localhost:3000/api/auth/callback/google`, then set in `.env`:

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
ALLOWED_EMAIL_DOMAINS=h2oil.co.uk   # optional domain restriction
```

The **first user to sign in becomes Administrator**; later users start as Viewers
until an admin assigns a role (`/admin/users`). Set `ALLOW_DEMO_LOGIN=false` in
production.

## Tech stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · Prisma (SQLite dev /
PostgreSQL-ready) · NextAuth (Google OAuth) · Recharts · Zod

## Documentation

- [Project plan & roadmap](docs/PLAN.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Module specifications](docs/MODULES.md)
- [Data model](docs/DATA_MODEL.md)

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run db:push` | Apply schema to the database |
| `npm run db:seed` | Load demo data |
| `npm run db:reset` | Recreate database + seed |
| `npm run typecheck` | TypeScript check |

## License

Apache-2.0 — see [LICENSE](LICENSE).
