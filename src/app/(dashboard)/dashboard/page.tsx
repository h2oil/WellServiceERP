import { PageHeader } from "@/components/page-header";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Operations overview" />
      <p className="text-sm text-ink-500">Dashboard widgets coming online…</p>
    </>
  );
}
