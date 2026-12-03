import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Ghost } from "./ghost";
import "./globals.css";

export const metadata: Metadata = {
  title: "GhostCheck",
  description:
    "Flags stand-ins, deepfakes and hidden AI helpers in remote interviews. A person always decides.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="fog" aria-hidden="true" />
        <header className="site-header">
          <Link href="/" className="brand">
            <Ghost size={30} className="brand-ghost" />
            <span>GhostCheck</span>
          </Link>
          <nav>
            <Link href="/check/new">New check</Link>
          </nav>
        </header>
        {children}
        <footer className="site-footer">
          GhostCheck flags moments for a person to review. It never rejects anyone.
        </footer>
      </body>
    </html>
  );
}
