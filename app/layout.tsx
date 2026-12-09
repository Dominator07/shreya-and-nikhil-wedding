import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { WeddingFilm } from "@/components/wedding-film";
import { GuestAccessGate } from "@/components/guest-access-gate";
import { CoupleMonogram } from "@/components/couple-monogram";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shreya & Nikhil | A Celebration in Nashik",
  description: "Join Shreya and Nikhil for two days of love, laughter and celebration in Nashik, India — 2–3 February 2027.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><GuestAccessGate><div className="site-shell"><SiteHeader/><main>{children}</main><WeddingFilm/><footer className="site-footer"><span className="footer-brand"><CoupleMonogram className="couple-monogram"/><span>Shreya <i>&</i> Nikhil</span></span><small>With love, in Nashik · 2-3 Feb, 2027</small><span className="footer-flower">✳</span></footer></div></GuestAccessGate></body></html>;
}
