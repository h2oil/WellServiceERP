"use client";

import { Printer } from "lucide-react";

/** Triggers the browser print dialog; hidden on the printed page itself. */
export function PrintButton() {
  return (
    <button
      type="button"
      className="btn-primary no-print"
      onClick={() => window.print()}
    >
      <Printer className="h-4 w-4" />
      Print / save PDF
    </button>
  );
}
