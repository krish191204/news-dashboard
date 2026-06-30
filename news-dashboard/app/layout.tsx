import "./globals.css";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata = {
  title: "News Dashboard",
  description:
    "Daily news briefing, aggregated in real-time from credible sources.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-briefing-bg text-white antialiased">
        <nav className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <Link
            href="/"
            className="text-xl font-bold text-white hover:text-briefing-accent"
          >
            📰 News Dashboard
          </Link>
          <div className="flex gap-6">
            <Link href="/" className="hover:text-briefing-accent">
              Home
            </Link>
            <Link href="/daily-briefing" className="hover:text-briefing-accent">
              Daily Briefing
            </Link>
          </div>
        </nav>
        <main className="min-h-[calc(100vh-64px)]">{children}</main>
      </body>
    </html>
  );
}