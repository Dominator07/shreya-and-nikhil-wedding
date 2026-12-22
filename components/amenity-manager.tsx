"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, MessageCircle, PencilLine, Plus, Save, Trash2, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatTiming } from "@/lib/format-timing";
import { prepareWhatsAppShare, whatsappShareUrl } from "@/lib/whatsapp-share";

type Amenity = { id: string; name: string; location: string; timing: string; note: string | null; is_active: boolean; show_in_updates: boolean; sort_order: number; updated_at: string };
type Draft = { name: string; location: string; timing: string; note: string; is_active: boolean; show_in_updates: boolean; sort_order: number };
const emptyDraft: Draft = { name: "", location: "", timing: "", note: "", is_active: true, show_in_updates: false, sort_order: 100 };

export function AmenityManager() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [shareText, setShareText] = useState("");

  function amenityMessage(item: { name: string; location: string; timing: string; note: string | null }) {
    return [item.note?.trim(), item.name.trim(), `${item.location.trim()} · ${formatTiming(item.timing)}`].filter(Boolean).join("\n");
  }

  const loadAmenities = useCallback(async () => {
    if (!supabase) { setLoading(false); setNotice("Supabase isn’t connected to this build."); return; }
    const { data, error } = await supabase.from("guest_amenities")
      .select("id, name, location, timing, note, is_active, show_in_updates, sort_order, updated_at")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    setLoading(false);
    if (error) { setNotice("Couldn’t load amenities. Run the Guest Guide amenities migration in Supabase, then refresh."); return; }
    setAmenities((data ?? []) as Amenity[]);
  }, [supabase]);

  useEffect(() => {
    void loadAmenities();
    if (!supabase) return;
    const channel = supabase.channel("admin-amenities")
      .on("postgres_changes", { event: "*", schema: "public", table: "guest_amenities" }, () => void loadAmenities())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [loadAmenities, supabase]);

  function edit(item: Amenity) {
    setEditingId(item.id);
    setDraft({ name: item.name, location: item.location, timing: item.timing, note: item.note ?? "", is_active: item.is_active, show_in_updates: item.show_in_updates, sort_order: item.sort_order });
    setNotice("");
  }

  function cancelEdit() { setEditingId(null); setDraft(emptyDraft); setNotice(""); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    const shareRequested = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "share";
    const share = shareRequested ? prepareWhatsAppShare() : null;
    setSaving(true); setNotice("");
    const payload = { ...draft, ...(shareRequested ? { is_active: true, show_in_updates: true } : {}), name: draft.name.trim(), location: draft.location.trim(), timing: formatTiming(draft.timing), note: draft.note.trim() || null, updated_at: new Date().toISOString() };
    const result = editingId
      ? await supabase.from("guest_amenities").update(payload).eq("id", editingId)
      : await supabase.from("guest_amenities").insert(payload);
    setSaving(false);
    if (result.error) { share?.close(); setNotice("Couldn’t save this amenity. Confirm admin access is enabled in Supabase."); return; }
    if (share) {
      const text = amenityMessage(payload);
      setShareText(text);
      share.open(text);
    }
    cancelEdit();
    setNotice(editingId ? "Amenity updated." : "Amenity added to the Guest Guide.");
    await loadAmenities();
  }

  async function remove(item: Amenity) {
    if (!supabase || !window.confirm(`Remove “${item.name}” from the Guest Guide?`)) return;
    const { error } = await supabase.from("guest_amenities").delete().eq("id", item.id);
    if (error) { setNotice("Couldn’t remove this amenity. Confirm admin access is enabled in Supabase."); return; }
    if (editingId === item.id) cancelEdit();
    setNotice("Amenity removed from the Guest Guide and Updates.");
    await loadAmenities();
  }

  return <section className="admin-card amenity-manager" aria-labelledby="amenity-manager-title">
    <div className="admin-section-heading"><div><p className="eyebrow">Guest Guide · live details</p><h2 id="amenity-manager-title">Facilities & amenities</h2></div></div>
    <p className="admin-muted amenity-manager-intro">Add each facility as its own item. Active items appear in the Guest Guide; turn on “Feature on Updates” to also show that item in the Updates tab. Edit a timing here and both pages refresh automatically.</p>
    <form className="amenity-form" onSubmit={save}>
      <label className="admin-field">Amenity name<input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Laundry" maxLength={100} required/></label>
      <label className="admin-field">Location<input value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} placeholder="Outside Bellevue Palace" maxLength={180} required/></label>
      <label className="admin-field">Timing<input value={draft.timing} onChange={(e) => setDraft({ ...draft, timing: e.target.value })} placeholder="1 am - 3 am" maxLength={180} required/><small className="field-format-hint">We’ll display it consistently, for example, 1:00 am - 3:00 am.</small></label>
      <label className="admin-field amenity-note-field">Remark <small>Optional. A short statement shown above the amenity in the Guest Guide, and on Updates when featured.</small><textarea value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} maxLength={500} placeholder="Hot Maggi and tea will be served after Sangeet."/></label>
      <div className="amenity-form-options"><label><input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}/> Show in Guest Guide</label><label><input type="checkbox" checked={draft.show_in_updates} onChange={(e) => setDraft({ ...draft, show_in_updates: e.target.checked })}/> Feature on Updates</label></div>
      <div className="amenity-form-actions"><button className="admin-button" type="submit" disabled={saving || !draft.name.trim() || !draft.location.trim() || !draft.timing.trim()}>{saving ? <LoaderCircle className="spin" size={16}/> : editingId ? <Save size={16}/> : <Plus size={16}/>} {editingId ? "Save changes" : "Add amenity"}</button><button className="admin-secondary" type="submit" value="share" disabled={saving || !draft.name.trim() || !draft.location.trim() || !draft.timing.trim()}><MessageCircle size={15}/> Save to Updates & share</button>{editingId && <button className="admin-secondary" type="button" onClick={cancelEdit}><X size={15}/> Cancel</button>}</div>
    </form>
    {notice && <p className="admin-status amenity-manager-status" role="status">{notice}</p>}
    {shareText && <p className="admin-status"><a href={whatsappShareUrl(shareText)} target="_blank" rel="noreferrer">Open WhatsApp with the saved amenity</a> <button type="button" onClick={() => setShareText("")}>Dismiss</button></p>}
    <div className="admin-list amenity-admin-list">{loading ? <p className="admin-muted"><LoaderCircle className="spin" size={15}/> Loading amenities…</p> : amenities.map((item) => <article className="admin-list-row" key={item.id}><div><strong>{item.name}</strong><span className="admin-post-meta">{item.location} · {item.timing} · {item.is_active ? "On Guest Guide" : "Hidden"}{item.show_in_updates ? " · Featured on Updates" : ""}</span>{item.note && <p>{item.note}</p>}</div><div className="admin-row-actions">{item.is_active && item.show_in_updates && <a className="admin-secondary" href={whatsappShareUrl(amenityMessage(item))} target="_blank" rel="noreferrer"><MessageCircle size={15}/> Share</a>}<button className="admin-icon-button" aria-label={`Edit ${item.name}`} onClick={() => edit(item)}><PencilLine size={15}/></button><button className="admin-icon-button" aria-label={`Remove ${item.name}`} onClick={() => void remove(item)}><Trash2 size={15}/></button></div></article>)}{!loading && amenities.length === 0 && <p className="admin-muted">No amenities added yet.</p>}</div>
  </section>;
}
