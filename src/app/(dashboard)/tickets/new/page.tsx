import { PageHeader } from "@/components/page-header";
import { prisma } from "@/lib/db";
import { dateInputValue } from "@/lib/format";

import { OPEN_JOB_STATUSES } from "../shared";
import { NewTicketForm } from "./new-ticket-form";

export const metadata = { title: "New Field Ticket" };

export default async function NewTicketPage({
  searchParams,
}: {
  searchParams: { jobId?: string };
}) {
  const jobs = await prisma.job.findMany({
    where: { status: { in: OPEN_JOB_STATUSES } },
    orderBy: { number: "desc" },
    select: {
      id: true,
      number: true,
      title: true,
      customer: { select: { name: true } },
    },
  });

  const jobOptions = jobs.map((job) => ({
    id: job.id,
    number: job.number,
    title: job.title,
    customerName: job.customer.name,
  }));

  const preselectJobId = jobOptions.some((j) => j.id === searchParams.jobId)
    ? searchParams.jobId
    : undefined;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="New field ticket"
        subtitle="Daily work ticket — drafts are kept on this device while offline"
      />
      <NewTicketForm
        jobs={jobOptions}
        preselectJobId={preselectJobId}
        defaultDate={dateInputValue(new Date())}
      />
    </div>
  );
}
