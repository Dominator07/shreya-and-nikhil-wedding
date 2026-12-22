"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { WeddingFilm } from "@/components/wedding-film";
import { CoupleMonogram } from "@/components/couple-monogram";

export function SiteFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHotel = /^\/hotel(?:\/|$)/.test(pathname ?? "");
  const isAdmin = /^\/admin(?:\/|$)/.test(pathname ?? "");
  if (pathname?.replace(/\/$/, "") === "/helper") return <div className="hotel-shell"><main>{children}</main></div>;
  if (isAdmin) return <div className="hotel-shell admin-shell"><main>{children}</main></div>;
  if (isHotel) return <div className="hotel-shell"><main>{children}</main></div>;

  return <div className="site-shell">
    <SiteHeader/><main>{children}</main><WeddingFilm/>
    <footer className="site-footer"><span className="footer-brand"><CoupleMonogram className="couple-monogram"/><span>Shreya <i>&</i> Nikhil</span></span><small>With love, in Nashik · 2-3 Feb, 2027</small><span className="footer-flower">✳</span></footer>
  </div>;
}
