"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export function HelperLinkControl({ client }: { client: SupabaseClient }) {
  const [link, setLink] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function change(revoke: boolean) {
    if (busy || !window.confirm(revoke
      ? "Revoke the helper link? Existing helpers will lose access."
      : "Create a new helper link? Any previous link will stop working.")) return;
    setBusy(true); setNotice("");
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    const { error } = await client.rpc("set_wedding_helper_token", { p_token: revoke ? null : token });
    setBusy(false);
    if (error) { setNotice("Couldn’t change helper access. Check that the latest migration is applied."); return; }
    setLink(revoke ? "" : window.location.origin + "/helper/#key=" + token);
    setNotice(revoke ? "Helper access revoked." : "Helper link created. Share it only with your check-in helper.");
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setNotice("Helper link copied."); }
    catch { setNotice("Select and copy the link below."); }
  }

  return <section className="admin-card">
    <p className="eyebrow">Check-in access</p><h2>Helper link</h2>
    <p>Anyone with this private link can see guest names and allocations and upload IDs. They cannot view documents, edit rooms or check guests in. Keep the link within your team.</p>
    <div className="admin-share-actions">
      <button type="button" className="admin-button" disabled={busy} onClick={() => void change(false)}>Create / replace link</button>
      <button type="button" className="admin-secondary" disabled={busy} onClick={() => void change(true)}>Revoke link</button>
    </div>
    {link && <div className="admin-field"><label>Private helper link<input readOnly value={link} onFocus={e => e.target.select()}/></label>
      <button type="button" className="admin-secondary" onClick={() => void copy()}>Copy link</button></div>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
