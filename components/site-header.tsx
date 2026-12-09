"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { readVerifiedGuest } from "@/lib/guest-session";
import { CoupleMonogram } from "@/components/couple-monogram";

const tabs = [
  ["Our Story", "/"],
  ["Events Schedule", "/events"],
  ["Updates", "/updates"],
  ["Pledges", "/chat"],
  ["What to Wear", "/what-to-wear"],
  ["Guest Guide", "/nashik"],
  ["RSVP", "/rsvp"],
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [unreadUpdates, setUnreadUpdates] = useState(0);

  useEffect(() => {
    const guest = readVerifiedGuest();
    if (!guest) {
      setUnreadUpdates(0);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const client = supabase;

    let active = true;
    const isOnUpdates = pathname?.replace(/\/$/, "") === "/updates";
    const readKey = `nikhil-shreya-updates-read:${guest.id}`;

    function markReadThrough(value: string) {
      const current = window.localStorage.getItem(readKey);
      if (!current || new Date(value).getTime() > new Date(current).getTime()) {
        window.localStorage.setItem(readKey, value);
      }
      setUnreadUpdates(0);
    }

    async function refreshUnread() {
      const lastRead = window.localStorage.getItem(readKey);
      let updatesQuery = client.from("live_updates").select("id", { count: "exact", head: true });
      let amenitiesQuery = client.from("guest_amenities").select("id", { count: "exact", head: true }).eq("is_active", true).eq("show_in_updates", true);
      if (lastRead) {
        updatesQuery = updatesQuery.gt("created_at", lastRead);
        amenitiesQuery = amenitiesQuery.gt("updated_at", lastRead);
      }
      const [updatesResult, amenitiesResult] = await Promise.all([updatesQuery, amenitiesQuery]);
      if (active && !updatesResult.error && !amenitiesResult.error) {
        setUnreadUpdates((updatesResult.count ?? 0) + (amenitiesResult.count ?? 0));
      }
    }

    async function markUpdatesRead() {
      const [updatesResult, amenitiesResult] = await Promise.all([
        client.from("live_updates").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        client.from("guest_amenities").select("updated_at").eq("is_active", true).eq("show_in_updates", true).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (!active) return;
      const latest = [updatesResult.data?.created_at, amenitiesResult.data?.updated_at].filter((value): value is string => Boolean(value)).sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
      markReadThrough(latest ?? new Date().toISOString());
    }

    if (isOnUpdates) void markUpdatesRead();
    else void refreshUnread();

    const channel = client.channel(`unread-updates-${guest.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "live_updates" }, (payload) => {
        if (isOnUpdates) {
          const update = payload.new as { created_at?: string } | null;
          if (update?.created_at) markReadThrough(update.created_at);
        } else {
          void refreshUnread();
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "guest_amenities" }, (payload) => {
        if (isOnUpdates) {
          const amenity = payload.new as { updated_at?: string; is_active?: boolean; show_in_updates?: boolean } | null;
          if (amenity?.updated_at && amenity.is_active && amenity.show_in_updates) markReadThrough(amenity.updated_at);
          else void refreshUnread();
        } else {
          void refreshUnread();
        }
      })
      .subscribe();

    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [pathname]);

  return <>
    <div className="announcement"><span>✳</span> Shreya & Nikhil <i>·</i> 2-3 Feb, 2027 · Nashik <span>✳</span></div>
    <header className="site-header">
      <Link className="monogram" href="/" aria-label="Shreya and Nikhil, home"><CoupleMonogram className="couple-monogram"/><span>Shreya <i>&</i> Nikhil</span></Link>
      <nav className="top-tabs" aria-label="Wedding pages">
        {tabs.map(([label, href]) => <Link key={href} href={href} className={pathname === href ? "tab-link active" : "tab-link"} aria-current={pathname === href ? "page" : undefined} aria-label={href === "/updates" && unreadUpdates > 0 ? `Updates, ${unreadUpdates} unread` : undefined}>
          {label}{href === "/updates" && unreadUpdates > 0 && <span className="updates-unread-badge" aria-hidden="true">{unreadUpdates > 99 ? "99+" : unreadUpdates}</span>}
        </Link>)}
      </nav>
      <span className="header-location">Nashik, India</span>
    </header>
  </>;
}
