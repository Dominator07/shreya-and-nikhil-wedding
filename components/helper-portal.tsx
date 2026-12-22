"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Camera, Upload, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { uploadHelperDocument } from "@/components/guest-id-upload";
import { accommodationDisplay, type StoredAccommodationType } from "@/lib/accommodation";

type Guest = {
  guest_id: string; guest_name: string; property_type: StoredAccommodationType | null;
  property_name: string | null; room_number: string | null; id_uploaded: boolean;
};
const TOKEN_KEY = "wedding-helper-link";

export function HelperPortal() {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Guest | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const incoming = new URLSearchParams(window.location.hash.slice(1)).get("key");
    try {
      if (incoming) {
        sessionStorage.setItem(TOKEN_KEY, incoming);
        window.history.replaceState(null, "", window.location.pathname);
      }
      setToken(incoming || sessionStorage.getItem(TOKEN_KEY) || "");
    } catch { setToken(incoming || ""); }
    setReady(true);
  }, []);

  const load = useCallback(async () => {
    if (!client || !token) return;
    const rows: Guest[] = [];
    for (let start = 0; ; start += 500) {
      const { data, error } = await client.rpc("helper_guest_roster", { p_token: token })
        .order("guest_id").range(start, start + 499);
      if (error) {
        setGuests([]); setNotice("This helper link is invalid or has been revoked. Ask the organiser for a new link."); return;
      }
      const page = (data ?? []) as Guest[];
      rows.push(...page);
      if (page.length < 500) break;
    }
    setGuests(rows);
  }, [client, token]);

  useEffect(() => { if (ready && token) void load(); }, [ready, token, load]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const form = new FormData(event.currentTarget);
    const picked = form.get("document");
    const file = picked instanceof File && picked.size ? picked : form.get("camera");
    if (!(file instanceof File) || !file.size) { setNotice("Choose a file or take a photo first."); return; }
    setBusy(true); setNotice("");
    try {
      await uploadHelperDocument(file, token, selected.guest_id);
      setNotice("ID uploaded for " + selected.guest_name + ".");
      setSelected(null);
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t upload the ID.");
    } finally { setBusy(false); }
  }

  const term = query.trim().toLowerCase();
  const filtered = guests.filter(g => [g.guest_name, g.room_number, g.property_name].some(v => v?.toLowerCase().includes(term)));
  return <section className="hotel-portal-content helper-portal">
    <p className="eyebrow">Shreya & Nikhil · Grape County</p>
    <h1>Check-in helper</h1>
    <p>Find a guest and confirm their allocation. Upload an ID with the guest’s permission.</p>
    {!ready ? <p role="status">Checking link…</p> : !token ? <p role="alert">Open the private helper link shared by the organiser.</p> : <>
      {notice && <p role="status" className="form-status">{notice}</p>}
      <label className="field"><span>Search guest or room</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, room or villa"/></label>
      {selected && <form className="hotel-room-editor" onSubmit={upload}>
        <h2>Upload ID · {selected.guest_name}</h2>
        <label className="admin-field">Image or PDF (up to 5 MB)<input name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"/></label>
        <label className="admin-field"><span><Camera size={16}/> Or take a photo</span><input name="camera" type="file" accept="image/*" capture="environment"/></label>
        <div className="hotel-roster-actions"><button disabled={busy} type="submit"><Upload size={15}/> Upload ID</button>
          <button disabled={busy} type="button" onClick={() => setSelected(null)}><X size={15}/> Cancel</button></div>
      </form>}
      <div className="hotel-table-scroll"><table className="hotel-data-table">
        <thead><tr><th>Room / Villa</th><th>Guest</th><th>ID status</th><th>Action</th></tr></thead>
        <tbody>{filtered.map(g => <tr key={g.guest_id}>
          <td>{accommodationDisplay(g.property_type, g.property_name, g.room_number)}</td><td><strong>{g.guest_name}</strong></td>
          <td><span className={g.id_uploaded ? "hotel-id-present" : "hotel-id-missing"}>{g.id_uploaded ? "Uploaded" : "Pending"}</span></td>
          <td>{!g.id_uploaded && <button className="table-inline-action" onClick={() => setSelected(g)}><Upload size={15}/> Upload ID</button>}</td>
        </tr>)}</tbody>
      </table></div>
      {term && !filtered.length && <p>No matching guests.</p>}
    </>}
  </section>;
}
