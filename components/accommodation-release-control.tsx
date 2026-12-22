"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function AccommodationReleaseControl({ kind }: { kind: "own" | "search" }) {
  const key = kind === "own" ? "accommodation_details_visible" : "guest_accommodation_search_visible";
  const title = kind === "own" ? "Your allocation" : "Find another guest";
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) { setMessage("Connect Supabase to manage visibility."); return; }
    let active = true;
    void supabase.from("wedding_settings").select("key, bool_value")
      .in("key", ["accommodation_details_visible", "guest_accommodation_search_visible"]).then(({ data, error }) => {
      if (!active) return;
      if (error || !data?.some(row => row.key === "guest_accommodation_search_visible")) {
        setMessage("Apply migration 014 to enable separate accommodation controls."); return;
      }
      setVisible(data.some(row => row.key === key && row.bool_value === true)); setReady(true);
    });
    return () => { active = false; };
  }, [supabase, key]);

  async function toggle() {
    if (!supabase || !ready) return;
    const next = !visible;
    if (next && kind === "search" && !window.confirm("Allow guests to search other guests’ room and villa allocations?")) return;
    setSaving(true); setMessage("");
    const { error } = await supabase.from("wedding_settings").update({ bool_value: next, updated_at: new Date().toISOString() }).eq("key", key);
    setSaving(false);
    if (error) { setMessage("Couldn’t change visibility. Please try again."); return; }
    setVisible(next); setMessage(next ? "Now visible to guests." : "Now hidden from guests.");
  }

  return <section className="admin-card accommodation-release-control">
    <div className="admin-section-heading"><div><p className="eyebrow">Guest Guide · accommodation</p><h2>{title}</h2></div>
      <span className={`release-status${visible ? " is-visible" : ""}`}>{visible ? "Visible to guests" : "Hidden from guests"}</span></div>
    <p className="admin-muted">{kind === "own" ? "Show each invited guest their own room or villa." : "Allow guests to look up other guests’ room or villa allocations."}</p>
    <button className="admin-secondary" type="button" disabled={!ready || saving} onClick={() => void toggle()}>
      {saving ? <LoaderCircle size={16} className="spin"/> : visible ? <EyeOff size={16}/> : <Eye size={16}/>}
      {visible ? "Hide" : "Show"} {title.toLowerCase()}
    </button>
    {message && <p className="admin-status" role="status">{message}</p>}
  </section>;
}
