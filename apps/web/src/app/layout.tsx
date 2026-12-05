import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AWM/terminal — Autonomous Wealth Manager",
  description:
    "Hybrid multi-agent autonomous portfolio management platform for 50 isolated client accounts",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`dark ${jakarta.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen bg-[#050507] font-sans text-[#f4f4f6] antialiased">
        <Sidebar />
        <main className="mx-auto max-w-[1400px] px-5 py-7 sm:px-8">{children}</main>
      </body>
    </html>
  );
}
