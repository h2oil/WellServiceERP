import clsx from "clsx";

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "default" | "positive" | "warning" | "negative";
}) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">{label}</p>
      <p
        className={clsx("mt-1.5 text-2xl font-bold", {
          "text-ink-900": tone === "default",
          "text-emerald-600": tone === "positive",
          "text-amber-600": tone === "warning",
          "text-brand-600": tone === "negative",
        })}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </div>
  );
}
