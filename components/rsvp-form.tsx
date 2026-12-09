"use client";

import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, Check, LoaderCircle, PencilLine } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { readVerifiedGuest, type VerifiedGuest } from "@/lib/guest-session";

type SavedRsvp = { whatsapp_number: string | null; attending: boolean | null; guest_names: string[]; submitted_at: string | null };

export function RsvpForm() {
  const [guest, setGuest] = useState<VerifiedGuest | null>(null);
  const [savedRsvp, setSavedRsvp] = useState<SavedRsvp | null>(null);
  const [whatsapp, setWhatsapp] = useState("");
  const [attending, setAttending] = useState(true);
  const [guestNames, setGuestNames] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(true);
  const [status, setStatus] = useState<{ kind: "success" | "error" | "setup"; message: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const activeGuest = readVerifiedGuest();
    setGuest(activeGuest);
    if (!activeGuest) { setLoading(false); return; }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setLoading(false); return; }
    let active = true;
    void supabase.rpc("get_guest_rsvp", {
      p_first_name: activeGuest.first_name,
      p_last_name: activeGuest.last_name,
    }).then(({ data, error }) => {
      if (!active) return;
      const response = !error && Array.isArray(data) ? data[0] as SavedRsvp | undefined : undefined;
      if (response?.submitted_at && response.attending !== null) {
        setSavedRsvp({ ...response, whatsapp_number: response.whatsapp_number ?? "", attending: response.attending });
        setWhatsapp(response.whatsapp_number ?? "");
        setAttending(response.attending);
        setGuestNames(response.attending ? response.guest_names.filter((name) => name.toLocaleLowerCase() !== activeGuest.display_name.toLocaleLowerCase()).join("\n") : "");
        setEditing(false);
      } else if (response?.whatsapp_number) {
        setWhatsapp(response.whatsapp_number);
      } else if (error) {
        setStatus({ kind: "setup", message: "We couldn’t load a previous reply. You can still send or update it below." });
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const activeGuest = readVerifiedGuest();
    if (!activeGuest) {
      setGuest(null);
      setStatus({ kind: "error", message: "Please verify your invitation before sending an RSVP." });
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setStatus({ kind: "setup", message: "We couldn’t connect to the RSVP service just now. Please try again shortly." });
      return;
    }
    const others = guestNames.split("\n").map((name) => name.trim()).filter(Boolean);
    const names = attending ? [...new Set([activeGuest.display_name, ...others])] : [];
    if (others.some((name) => name.length < 2 || name.length > 120) || names.length > 10) {
      setStatus({ kind: "error", message: "Please enter up to 9 additional guest names, each between 2 and 120 characters." });
      return;
    }
    setSending(true);
    setStatus(null);
    const { data, error } = await supabase.rpc("submit_guest_rsvp", {
      p_first_name: activeGuest.first_name,
      p_last_name: activeGuest.last_name,
      p_whatsapp_number: whatsapp.trim(),
      p_attending: attending,
      p_guest_names: names,
    });
    setSending(false);
    if (error || data !== true) {
      setStatus({ kind: "error", message: "We couldn’t save that just now. Please check your WhatsApp number and try again." });
      return;
    }
    setSavedRsvp({ whatsapp_number: whatsapp.trim(), attending, guest_names: names, submitted_at: new Date().toISOString() });
    setEditing(false);
    setStatus({ kind: "success", message: "Your reply has been saved. You can edit it any time." });
  }

  const attendingLabel = savedRsvp?.attending ? "You are attending" : "Your reply is saved";

  return <div className="rsvp-form-wrap">
    {guest && <div className="rsvp-verified-name"><span>Replying as</span><strong>{guest.display_name}</strong></div>}
    {loading ? <p className="rsvp-loading" role="status"><LoaderCircle className="spin" size={17}/> Checking for your saved reply…</p> : savedRsvp && !editing ? <section className={`rsvp-saved-card ${savedRsvp.attending ? "attending" : "declined"}`} aria-live="polite">
      <span className="rsvp-saved-icon"><Check size={19}/></span><div><strong>{attendingLabel}</strong><p>{savedRsvp.attending ? `We’ve saved your RSVP${savedRsvp.guest_names.length > 1 ? ` for ${savedRsvp.guest_names.length} guests` : ""}.` : "We’ve saved that you can’t join us this time."}</p><small>WhatsApp · {savedRsvp.whatsapp_number}</small></div>
      <button type="button" onClick={() => { setEditing(true); setStatus(null); }}><PencilLine size={15}/> Edit RSVP</button>
    </section> : null}
    {(!loading && (!savedRsvp || editing)) && <form className="rsvp-form" onSubmit={submit}>
      <label className="field"><span>WhatsApp number</span><input name="whatsapp_number" type="tel" inputMode="tel" autoComplete="tel" required minLength={8} maxLength={24} pattern="\+?[0-9][0-9 ()-]{6,20}[0-9]" placeholder="+91 98765 43210" title="Include your country code so we can reach you on WhatsApp" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)}/></label>
      <fieldset className="attendance-field"><legend>Will you be joining us?</legend><div className="attendance-options"><label><input type="radio" name="attending" value="yes" checked={attending} onChange={() => setAttending(true)}/><span>Joyfully accepts</span></label><label><input type="radio" name="attending" value="no" checked={!attending} onChange={() => setAttending(false)}/><span>Regretfully declines</span></label></div></fieldset>
      {attending && <label className="field"><span>Others joining who may have missed their invitation</span><textarea name="guest_names" rows={3} maxLength={1000} placeholder="Names of additional guests" value={guestNames} onChange={(event) => setGuestNames(event.target.value)}/><small className="field-hint">Please press Enter after each name to add another guest. Include only someone who plans to attend and may not have received their own invitation.</small></label>}
      <button className="submit-rsvp" type="submit" disabled={sending || !guest}>{sending ? <>Saving your reply <LoaderCircle className="spin" size={16}/></> : <>{savedRsvp ? "Update RSVP" : "Send my reply"} <ArrowRight size={16}/></>}</button>
      {status && <p className={`form-status ${status.kind}`} role="status">{status.kind === "success" && <Check size={16}/>} {status.message}</p>}
    </form>}
    {status?.kind === "success" && savedRsvp && !editing && <p className="form-status success" role="status"><Check size={16}/> {status.message}</p>}
    <p className="privacy-note">We’ll use your WhatsApp number for wedding updates.</p>
  </div>;
}
