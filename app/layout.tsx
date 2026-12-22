import type { Metadata } from "next";
import { GuestAccessGate } from "@/components/guest-access-gate";
import { SiteFrame } from "@/components/site-frame";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shreya & Nikhil | A Celebration in Nashik",
  description: "Join Shreya and Nikhil for two days of love, laughter and celebration in Nashik, India — 2–3 February 2027.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth"><body><GuestAccessGate><SiteFrame>{children}</SiteFrame></GuestAccessGate></body></html>;
}
