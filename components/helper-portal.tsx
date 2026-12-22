"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, FileUp } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { IdCamera } from "@/components/id-camera";
import { GuestNameInput, splitGuestName } from "@/components/guest-name-input";
import { uploadHelperDocument, uploadPrearrivalDocument } from "@/components/guest-id-upload";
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
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [cameraGuest, setCameraGuest] = useState<Guest | "public" | null>(null);
  const [name, setName] = useState("");
  const { first, last } = splitGuestName(name);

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

  async function upload(guest: Guest, file: File | undefined) {
    if (!file || uploadingId) return;
    setUploadingId(guest.guest_id); setNotice("");
    try {
      await uploadHelperDocument(file, token, guest.guest_id);
      setGuests(current => current.map(row => row.guest_id === guest.guest_id ? { ...row, id_uploaded: true } : row));
      setNotice("ID uploaded for " + guest.guest_name + ".");
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t upload the ID.");
    } finally { setUploadingId(null); }
  }

  async function uploadPublic(file: File) {
    if (!first.trim() || uploadingId) return;
    setUploadingId("public"); setNotice("");
    try {
      await uploadPrearrivalDocument(file, first, last);
      setNotice("ID saved for " + [first.trim(), last.trim()].filter(Boolean).join(" ") + ". You can replace it here if needed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t upload the ID.");
    } finally { setUploadingId(null); }
  }

  const term = query.trim().toLowerCase();
  const filtered = guests.filter(g => [g.guest_name, g.room_number, g.property_name].some(v => v?.toLowerCase().includes(term)));
  return <section className="hotel-portal-content helper-portal">
    <p className="eyebrow">Shreya & Nikhil · Grape County</p>
    <h1>Check-in helper</h1>
    <p>Find a guest and confirm their allocation. Upload an ID with the guest’s permission.</p>
    {cameraGuest && <IdCamera onClose={() => setCameraGuest(null)} onCapture={file => {
      const guest = cameraGuest; setCameraGuest(null);
      if (guest === "public") void uploadPublic(file); else void upload(guest, file);
    }}/>}
    {!ready ? <p role="status">Checking…</p> : !token ? <>
      {notice && <p role="status" className="form-status">{notice}</p>}
      <section className="hotel-room-editor">
        <h2>Submit an ID</h2>
        <p>Enter the guest’s name as it appears on their invitation. Uploading again with the same name in this browser replaces your earlier submission.</p>
        <GuestNameInput value={name} onChange={setName} disabled={Boolean(uploadingId)}/>
        <div className="hotel-roster-actions">
          <button type="button" disabled={!first.trim() || Boolean(uploadingId)} onClick={() => setCameraGuest("public")}><Camera size={15}/> Take photo</button>
          <label className="table-inline-action helper-file-action"><FileUp size={15}/> Choose file
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" disabled={!first.trim() || Boolean(uploadingId)}
              onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (file) void uploadPublic(file); }}/>
          </label>
        </div>
        {uploadingId && <p role="status">Uploading…</p>}
      </section>
    </> : <>
      {notice && <p role="status" className="form-status">{notice}</p>}
      <label className="field"><span>Search guest or room</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, room or villa"/></label>
      <div className="hotel-table-scroll"><table className="hotel-data-table">
        <thead><tr><th>Room / Villa</th><th>Guest</th><th>ID status</th><th>Action</th></tr></thead>
        <tbody>{filtered.map(g => <tr key={g.guest_id}>
          <td>{accommodationDisplay(g.property_type, g.property_name, g.room_number)}</td><td><strong>{g.guest_name}</strong></td>
          <td><span className={g.id_uploaded ? "hotel-id-present" : "hotel-id-missing"}>{g.id_uploaded ? "Uploaded" : "Pending"}</span></td>
          <td>{uploadingId === g.guest_id ? <span role="status">Uploading…</span> : <div className="helper-row-actions">
            <button type="button" className="table-inline-action" disabled={Boolean(uploadingId)} onClick={() => setCameraGuest(g)}>
              <Camera size={15}/> {g.id_uploaded ? "Retake photo" : "Take photo"}
            </button>
            <label className="table-inline-action helper-file-action">
              <FileUp size={15}/> {g.id_uploaded ? "Replace file" : "Choose file"}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" disabled={Boolean(uploadingId)}
                aria-label={`Choose ID file for ${g.guest_name}`}
                onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; void upload(g, file); }}/>
            </label>
          </div>}</td>
        </tr>)}</tbody>
      </table></div>
      {term && !filtered.length && <p>No matching guests.</p>}
    </>}
  </section>;
}
