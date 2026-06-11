"use client";

import { Download } from "lucide-react";

type Cell = string | number | null | undefined;

function escapeCell(cell: Cell): string {
  const s = cell == null ? "" : String(cell);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Small reusable CSV download button for report tables. */
export function ExportCsvButton({
  filename,
  headers,
  rows,
  label = "Export CSV",
}: {
  filename: string;
  headers: string[];
  rows: Cell[][];
  label?: string;
}) {
  function handleExport() {
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\r\n");
    // BOM so Excel detects UTF-8 (currency symbols).
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <button type="button" className="btn-secondary" onClick={handleExport}>
      <Download className="h-4 w-4" />
      {label}
    </button>
  );
}
