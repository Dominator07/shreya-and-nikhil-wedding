"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { splitGuestName } from "@/components/guest-name-input";

export function HotelAddGuest({ client, initialName = "", onCreated, onCancel, submitLabel = "Add guest" }: {
  client: SupabaseClient; initialName?: string; onCreated: (id: string) => void; onCancel: () => void; submitLabel?: string;
}) {
  const initial = splitGuestName(initialName);
  const [first, setFirst] = useState(initial.first);
  const [last, setLast] = useState(initial.last);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!first.trim() || busy) return;
    setBusy(true); setNotice("");
    const { data, error } = await client.rpc("hotel_add_guest", {
      p_first: first.trim(), p_last: last.trim(), p_phone: phone.trim() || null
    });
    setBusy(false);
    if (error || !data) {
      setNotice(error?.code === "23505" ? "This guest is already on the master list." :
        "Couldn’t add the guest. Check the details and try again.");
      return;
    }
    onCreated(String(data));
  }

  return <form className="hotel-room-editor" onSubmit={save}>
    <h3>Add missing guest</h3>
    <label className="admin-field">First name<input required maxLength={80} value={first} onChange={e => setFirst(e.target.value)}/></label>
    <label className="admin-field">Last name<input maxLength={80} value={last} onChange={e => setLast(e.target.value)}/></label>
    <label className="admin-field">WhatsApp number<input type="tel" maxLength={24} value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91"/></label>
    <div className="hotel-roster-actions">
      <button type="submit" disabled={busy || !first.trim()}>{busy ? "Adding…" : submitLabel}</button>
      <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
    {notice && <p role="status">{notice}</p>}
  </form>;
}
