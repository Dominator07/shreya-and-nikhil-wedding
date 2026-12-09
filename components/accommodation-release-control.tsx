"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const SETTING_KEY = "accommodation_details_visible";

export function AccommodationReleaseControl() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) { setReady(true); setMessage("Connect Supabase to manage accommodation visibility."); return; }
    let active = true;
    void supabase.from("wedding_settings").select("bool_value").eq("key", SETTING_KEY).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      setReady(true);
      if (error || !data) setMessage("Run the accommodation release migration in Supabase to enable this control.");
      else setVisible(data.bool_value === true);
    });
    return () => { active = false; };
  }, [supabase]);

  async function toggle() {
    if (!supabase || !ready) return;
    const next = !visible;
    if (next && !window.confirm("Publish room and villa details to guests now? Guests will be able to search other guests’ stays too.")) return;
    setSaving(true);
    setMessage("");
    const { error } = await supabase.from("wedding_settings")
      .update({ bool_value: next, updated_at: new Date().toISOString() })
      .eq("key", SETTING_KEY);
    setSaving(false);
    if (error) { setMessage("Couldn’t change accommodation visibility. Please check admin access and try again."); return; }
    setVisible(next);
    setMessage(next ? "Room and villa details are now visible to guests." : "Room and villa details are hidden from guests.");
  }

  return <section className="admin-card accommodation-release-control">
    <div className="admin-section-heading"><div><p className="eyebrow">Guest Guide · accommodation</p><h2>Room & villa details</h2></div><span className={`release-status${visible ? " is-visible" : ""}`}>{visible ? "Visible to guests" : "Hidden from guests"}</span></div>
    <p className="admin-muted">Room numbers, villa assignments and guest search stay hidden until you release them. The Guest Guide updates automatically when this switch changes.</p>
    <button className="admin-secondary" type="button" onClick={() => void toggle()} disabled={!supabase || !ready || saving || Boolean(message.startsWith("Run the accommodation"))}>
      {saving ? <LoaderCircle size={16} className="spin"/> : visible ? <EyeOff size={16}/> : <Eye size={16}/>}
      {visible ? "Hide accommodation details" : "Publish accommodation details"}
    </button>
    {message && <p className="admin-status" role="status">{message}</p>}
  </section>;
}
