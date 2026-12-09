"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatTiming } from "@/lib/format-timing";

type LiveUpdate = { id: string; message: string; created_at: string };
type FeaturedAmenity = { id: string; name: string; location: string; timing: string; note: string | null; updated_at: string };

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function LiveUpdates() {
  const [updates, setUpdates] = useState<LiveUpdate[]>([]);
  const [amenities, setAmenities] = useState<FeaturedAmenity[]>([]);
  const [connection, setConnection] = useState<"loading" | "ready" | "setup" | "error">("loading");

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setConnection("setup");
      return;
    }

    let active = true;
    const loadUpdates = async () => {
      const [updatesResult, amenitiesResult] = await Promise.all([
        supabase.from("live_updates").select("id, message, created_at").order("created_at", { ascending: false }).limit(25),
        supabase.from("guest_amenities").select("id, name, location, timing, note, updated_at").eq("is_active", true).eq("show_in_updates", true).order("sort_order", { ascending: true }),
      ]);
      if (!active) return;
      if (updatesResult.error || amenitiesResult.error) {
        setConnection("error");
        return;
      }
      setUpdates((updatesResult.data ?? []) as LiveUpdate[]);
      setAmenities((amenitiesResult.data ?? []) as FeaturedAmenity[]);
      setConnection("ready");
    };

    void loadUpdates();
    const channel = supabase
      .channel("wedding-live-updates-and-amenities")
      .on("postgres_changes", { event: "*", schema: "public", table: "live_updates" }, () => void loadUpdates())
      .on("postgres_changes", { event: "*", schema: "public", table: "guest_amenities" }, () => void loadUpdates())
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  return <section className="updates-panel" aria-live="polite" aria-labelledby="updates-title">
    <div className="updates-heading"><span className="updates-live-dot"/><p className="eyebrow">Our celebration, as it unfolds</p><h2 id="updates-title">A note from us.</h2></div>
    {connection === "loading" && <p className="updates-empty">Checking for the latest update…</p>}
    {connection === "setup" && <p className="updates-empty">Live updates will appear here once the wedding update feed is connected.</p>}
    {connection === "error" && <p className="updates-empty">We couldn’t load updates just now. Please refresh this page in a little while.</p>}
    {connection === "ready" && updates.length === 0 && amenities.length === 0 && <p className="updates-empty">Find the latest notes and helpful updates here closer to the celebrations.</p>}
    {amenities.length > 0 && <div className="featured-amenities"><p className="eyebrow">Helpful notes from the Guest Guide</p>{amenities.map((amenity) => <article className="featured-amenity" key={amenity.id}><div>{amenity.note && <p className="featured-amenity-remark">{amenity.note}</p>}<h3>{amenity.name}</h3><p>{amenity.location} <span>·</span> {formatTiming(amenity.timing)}</p></div><Link href="/nashik">Guest Guide</Link></article>)}</div>}
    {updates.length > 0 && <ol className="updates-list">{updates.map((update) => <li className="update-item" key={update.id}>
      <time dateTime={update.created_at}>{timeLabel(update.created_at)}</time>
      <p>{update.message}</p>
    </li>)}</ol>}
    <p className="updates-foot">This page refreshes new notes automatically while it stays open.</p>
  </section>;
}
