import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "H2Oil ERP",
    template: "%s · H2Oil ERP",
  },
  description:
    "Operations management for well testing and upstream well services: quotes, dispatch, field tickets, invoicing, equipment and reporting.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
