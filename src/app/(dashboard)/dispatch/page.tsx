import clsx from "clsx";
import { CalendarDays, List, Plus, TrendingUp, Users } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { StatusBadge } from "@/components/status-badge";
import { JOB_STATUSES } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { canWrite, requireUser } from "@/lib/rbac";

import { ScheduleBoard } from "./board";
import { ResourcesBoard } from "./resources";
import { StatusFilter } from "./status-filter";
import { resolveTimelineParams } from "./timeline";

export const metadata = { title: "Dispatch" };

type SearchParams = {
  view?: string;
  q?: string;
  status?: string;
  scale?: string;
  from?: string;
  span?: string;
  group?: string;
};

type View = "board" | "list" | "resources";

const SUBTITLES: Record<View, string> = {
  board: "Schedule Gantt — jobs and phases across the selected window",
  list: "All jobs — search and filter by status",
  resources: "Who is where — crew availability and equipment commitments",
};

export default async function DispatchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await requireUser();
  const writer = canWrite(session.user.role, "dispatch");
  const view: View =
    searchParams.view === "list"
      ? "list"
      : searchParams.view === "resources"
        ? "resources"
        : "board";
  const timeline = resolveTimelineParams(searchParams);

  return (
    <>
      <PageHeader
        title="Dispatch"
        subtitle={SUBTITLES[view]}
        actions={
          <>
            <ViewTabs view={view} searchParams={searchParams} />
            {writer && (
              <Link href="/dispatch/new" className="btn-primary">
                <Plus className="h-4 w-4" /> New job
              </Link>
            )}
          </>
        }
      />

      {view === "list" ? (
        <JobList searchParams={searchParams} />
      ) : view === "resources" ? (
        <ResourcesBoard timeline={timeline} />
      ) : (
        <ScheduleBoard timeline={timeline} />
      )}
    </>
  );
}

/** Carry the timeline window (and grouping) across Board ⇄ Resources. */
function viewHref(view: View, sp: SearchParams): string {
  const params = new URLSearchParams();
  if (view !== "board") params.set("view", view);
  if (view !== "list") {
    for (const key of ["scale", "from", "span", "group"] as const) {
      const value = sp[key];
      if (value) params.set(key, value);
    }
  }
  const qs = params.toString();
  return qs ? `/dispatch?${qs}` : "/dispatch";
}

function ViewTabs({ view, searchParams }: { view: View; searchParams: SearchParams }) {
  const base =
    "inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors";
  const tabs = [
    { key: "board", label: "Board", href: viewHref("board", searchParams), Icon: CalendarDays },
    { key: "list", label: "List", href: viewHref("list", searchParams), Icon: List },
    {
      key: "resources",
      label: "Resources",
      href: viewHref("resources", searchParams),
      Icon: Users,
    },
    { key: "forecast", label: "Forecast", href: "/dispatch/forecast", Icon: TrendingUp },
  ] as const;

  return (
    <div className="inline-flex rounded-md border border-ink-300 bg-white p-0.5 shadow-sm">
      {tabs.map(({ key, label, href, Icon }) => (
        <Link
          key={key}
          href={href}
          className={clsx(
            base,
            view === key ? "bg-ink-900 text-white" : "text-ink-600 hover:bg-ink-50"
          )}
        >
          <Icon className="h-4 w-4" /> {label}
        </Link>
      ))}
    </div>
  );
}

async function JobList({ searchParams }: { searchParams: SearchParams }) {
  const q = searchParams.q?.trim() ?? "";
  const status = (JOB_STATUSES as readonly string[]).includes(searchParams.status ?? "")
    ? searchParams.status
    : undefined;

  const jobs = await prisma.job.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { number: { contains: q } },
              { title: { contains: q } },
              { customer: { name: { contains: q } } },
              { well: { name: { contains: q } } },
            ],
          }
        : {}),
    },
    include: {
      customer: { select: { name: true } },
      well: { select: { name: true } },
      _count: { select: { assignments: true, equipment: true, phases: true } },
    },
    orderBy: [{ createdAt: "desc" }],
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="Search number, title, customer, well…" />
        <StatusFilter statuses={JOB_STATUSES} />
        <p className="ml-auto text-sm text-ink-400">
          {jobs.length} job{jobs.length === 1 ? "" : "s"}
        </p>
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          title="No jobs found"
          hint={
            q || status
              ? "Try a different search term or clear the status filter."
              : "Create your first job to start scheduling crews and equipment."
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Number</th>
                <th>Title</th>
                <th>Customer</th>
                <th>Well</th>
                <th>Service type</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Scheduled</th>
                <th className="text-right">Phases</th>
                <th className="text-right">Crew</th>
                <th className="text-right">Equipment</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td>
                    <Link
                      href={`/dispatch/${job.id}`}
                      className="font-medium text-brand-600 hover:underline"
                    >
                      {job.number}
                    </Link>
                  </td>
                  <td className="max-w-[16rem] truncate" title={job.title}>
                    {job.title}
                  </td>
                  <td>{job.customer.name}</td>
                  <td>{job.well?.name ?? "—"}</td>
                  <td>{job.serviceType}</td>
                  <td>
                    <StatusBadge status={job.status} />
                  </td>
                  <td>
                    <StatusBadge status={job.priority} />
                  </td>
                  <td className="whitespace-nowrap text-ink-500">
                    {fmtDate(job.scheduledStart)} → {fmtDate(job.scheduledEnd)}
                  </td>
                  <td className="text-right">{job._count.phases}</td>
                  <td className="text-right">{job._count.assignments}</td>
                  <td className="text-right">{job._count.equipment}</td>
                  <td className="text-right">
                    <Link
                      href={`/dispatch/${job.id}`}
                      className="text-sm font-medium text-brand-600 hover:underline"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
