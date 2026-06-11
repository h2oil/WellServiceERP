"use client";

import { WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

import { createTicket } from "../actions";

const DRAFT_KEY = "ticket-draft";

type JobOption = { id: string; number: string; title: string; customerName: string };

type DraftShape = Partial<{ jobId: string; ticketDate: string; workSummary: string }>;

export function NewTicketForm({
  jobs,
  preselectJobId,
  defaultDate,
}: {
  jobs: JobOption[];
  preselectJobId?: string;
  defaultDate: string;
}) {
  const [jobId, setJobId] = useState(preselectJobId ?? "");
  const [ticketDate, setTicketDate] = useState(defaultDate);
  const [workSummary, setWorkSummary] = useState("");
  const [online, setOnline] = useState(true);
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore any locally saved draft, then start tracking connectivity.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as DraftShape;
        if (!preselectJobId && draft.jobId) setJobId(draft.jobId);
        if (draft.ticketDate) setTicketDate(draft.ticketDate);
        if (draft.workSummary) setWorkSummary(draft.workSummary);
      }
    } catch {
      // Corrupted draft — start fresh.
      window.localStorage.removeItem(DRAFT_KEY);
    }
    setRestored(true);

    setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [preselectJobId]);

  // Persist field values on every change (once the stored draft is restored).
  useEffect(() => {
    if (!restored) return;
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ jobId, ticketDate, workSummary } satisfies DraftShape)
    );
  }, [restored, jobId, ticketDate, workSummary]);

  async function handleSubmit(formData: FormData) {
    setError(null);
    if (!jobId) {
      setError("Select a job.");
      return;
    }
    // Clear the local draft before the action redirects; restore it on failure.
    window.localStorage.removeItem(DRAFT_KEY);
    const result = await createTicket(formData);
    if (result && "error" in result) {
      setError(result.error);
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ jobId, ticketDate, workSummary } satisfies DraftShape)
      );
    }
  }

  return (
    <form action={handleSubmit} className="card space-y-4 p-4 sm:p-6">
      {!online && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            You are offline. Your entries are saved on this device and the form will
            re-enable automatically when the connection returns.
          </p>
        </div>
      )}

      <div>
        <label className="label" htmlFor="jobId">
          Job
        </label>
        <select
          id="jobId"
          name="jobId"
          className="input"
          required
          value={jobId}
          onChange={(e) => setJobId(e.target.value)}
        >
          <option value="">Select a job…</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.number} — {job.title} ({job.customerName})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="ticketDate">
          Ticket date
        </label>
        <input
          id="ticketDate"
          name="ticketDate"
          type="date"
          className="input"
          required
          value={ticketDate}
          onChange={(e) => setTicketDate(e.target.value)}
        />
      </div>

      <div>
        <label className="label" htmlFor="workSummary">
          Work summary
        </label>
        <textarea
          id="workSummary"
          name="workSummary"
          rows={5}
          className="input"
          placeholder="Work performed during the shift…"
          value={workSummary}
          onChange={(e) => setWorkSummary(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Link href="/tickets" className="btn-secondary">
          Cancel
        </Link>
        <SubmitButton online={online} />
      </div>
    </form>
  );
}

function SubmitButton({ online }: { online: boolean }) {
  const { pending } = useFormStatus();
  if (!online) {
    return (
      <button type="submit" disabled className="btn-primary">
        Saved locally — will submit when back online
      </button>
    );
  }
  return (
    <button type="submit" disabled={pending} className="btn-primary">
      {pending ? "Creating…" : "Create ticket"}
    </button>
  );
}
