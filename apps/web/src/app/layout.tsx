import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

export const metadata: Metadata = {
  title: "Autonomous Wealth Manager — Institutional Dashboard",
  description:
    "Hybrid multi-agent autonomous portfolio management platform for 50 client accounts",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen bg-[#060911] text-slate-100 antialiased">
        <Sidebar />
        <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-10">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </body>
    </html>
  );
}
