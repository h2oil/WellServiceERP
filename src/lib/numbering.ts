import { prisma } from "@/lib/db";

type NumberedEntity = "quote" | "job" | "ticket" | "invoice";

const PREFIX: Record<NumberedEntity, string> = {
  quote: "QT",
  job: "JOB",
  ticket: "FT",
  invoice: "INV",
};

/** Sequential document numbers, e.g. QT-2026-0001, scoped per year. */
export async function nextNumber(entity: NumberedEntity): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `${PREFIX[entity]}-${year}-`;

  let last: { number: string } | null = null;
  if (entity === "quote") {
    last = await prisma.quote.findFirst({
      where: { number: { startsWith: prefix } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
  } else if (entity === "job") {
    last = await prisma.job.findFirst({
      where: { number: { startsWith: prefix } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
  } else if (entity === "ticket") {
    last = await prisma.ticket.findFirst({
      where: { number: { startsWith: prefix } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
  } else {
    last = await prisma.invoice.findFirst({
      where: { number: { startsWith: prefix } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
  }

  const lastSeq = last ? parseInt(last.number.slice(prefix.length), 10) : 0;
  const seq = (Number.isNaN(lastSeq) ? 0 : lastSeq) + 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}
