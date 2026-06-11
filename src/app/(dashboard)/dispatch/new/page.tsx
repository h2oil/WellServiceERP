import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/page-header";
import { JOB_PRIORITIES, SERVICE_TYPES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtStatus } from "@/lib/format";
import { canWrite, requireUser } from "@/lib/rbac";

import { createJob } from "../actions";

export const metadata = { title: "New Job" };

export default async function NewJobPage() {
  const session = await requireUser();
  if (!canWrite(session.user.role, "dispatch")) redirect("/dispatch");

  const [customers, wells] = await Promise.all([
    prisma.customer.findMany({ orderBy: { name: "asc" } }),
    prisma.well.findMany({
      include: { customer: { select: { name: true } } },
      orderBy: [{ customer: { name: "asc" } }, { name: "asc" }],
    }),
  ]);

  return (
    <>
      <PageHeader
        title="New job"
        subtitle="Plan a new job for dispatch — it is created as Planned"
      />

      <form action={createJob} className="card max-w-3xl p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="customerId">
              Customer *
            </label>
            <select id="customerId" name="customerId" required className="input" defaultValue="">
              <option value="" disabled>
                Select customer…
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="wellId">
              Well
            </label>
            <select id="wellId" name="wellId" className="input" defaultValue="">
              <option value="">No well</option>
              {wells.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.customer.name} — {w.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-ink-400">
              Pick a well belonging to the selected customer (checked on save).
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">
              Title *
            </label>
            <input
              id="title"
              name="title"
              required
              className="input"
              placeholder="e.g. Surface well test — 3 flow periods"
            />
          </div>

          <div>
            <label className="label" htmlFor="serviceType">
              Service type *
            </label>
            <select id="serviceType" name="serviceType" required className="input" defaultValue="">
              <option value="" disabled>
                Select service type…
              </option>
              {SERVICE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="priority">
              Priority
            </label>
            <select id="priority" name="priority" className="input" defaultValue={JOB_PRIORITIES[1]}>
              {JOB_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {fmtStatus(p)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="scheduledStart">
              Scheduled start
            </label>
            <input id="scheduledStart" name="scheduledStart" type="date" className="input" />
          </div>

          <div>
            <label className="label" htmlFor="scheduledEnd">
              Scheduled end
            </label>
            <input id="scheduledEnd" name="scheduledEnd" type="date" className="input" />
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="location">
              Location
            </label>
            <input
              id="location"
              name="location"
              className="input"
              placeholder="e.g. Central North Sea, Block 28/9"
            />
          </div>

          <div>
            <label className="label" htmlFor="poNumber">
              PO number
            </label>
            <input id="poNumber" name="poNumber" className="input" />
          </div>

          <div>
            <label className="label" htmlFor="afeNumber">
              AFE number
            </label>
            <input id="afeNumber" name="afeNumber" className="input" />
          </div>

          <div>
            <label className="label" htmlFor="costCenter">
              Cost center
            </label>
            <input id="costCenter" name="costCenter" className="input" />
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={4}
              className="input"
              placeholder="Scope of work, objectives, special requirements…"
            />
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2">
          <button type="submit" className="btn-primary">
            Create job
          </button>
          <Link href="/dispatch" className="btn-secondary">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}
