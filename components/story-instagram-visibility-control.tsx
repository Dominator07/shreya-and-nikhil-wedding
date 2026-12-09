"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const SETTING_KEY = "story_instagram_links_visible";

export function StoryInstagramVisibilityControl() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) { setReady(true); setMessage("Connect Supabase to manage this setting."); return; }
    let active = true;
    void supabase.from("wedding_settings").select("bool_value").eq("key", SETTING_KEY).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      setReady(true);
      if (error || !data) setMessage("Run the Instagram visibility migration in Supabase to enable this control.");
      else setVisible(data.bool_value === true);
    });
    return () => { active = false; };
  }, [supabase]);

  async function toggle() {
    if (!supabase || !ready) return;
    setSaving(true); setMessage("");
    const next = !visible;
    const { error } = await supabase.from("wedding_settings").update({ bool_value: next, updated_at: new Date().toISOString() }).eq("key", SETTING_KEY);
    setSaving(false);
    if (error) { setMessage("Couldn’t update Instagram link visibility. Please check admin access and try again."); return; }
    setVisible(next);
    setMessage(next ? "Instagram links are now visible on Our Story." : "Instagram links are hidden on Our Story.");
  }

  return <section className="admin-card">
    <div className="admin-section-heading"><div><p className="eyebrow">Our Story · social links</p><h2>Instagram profiles</h2></div><span className={`release-status${visible ? " is-visible" : ""}`}>{visible ? "Visible to guests" : "Hidden from guests"}</span></div>
    <p className="admin-muted">Choose whether the Instagram links appear beneath the note on Our Story.</p>
    <button className="admin-secondary" type="button" onClick={() => void toggle()} disabled={!supabase || !ready || saving || message.startsWith("Run the Instagram")}>{saving ? <LoaderCircle size={16} className="spin"/> : visible ? <EyeOff size={16}/> : <Eye size={16}/>} {visible ? "Hide Instagram links" : "Show Instagram links"}</button>
    {message && <p className="admin-status" role="status">{message}</p>}
  </section>;
}
