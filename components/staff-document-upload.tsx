"use client";

import { useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Camera, FileUp, Upload } from "lucide-react";
import { GuestNameInput, splitGuestName } from "@/components/guest-name-input";
import { IdCamera } from "@/components/id-camera";
import { uploadPrearrivalDocument } from "@/components/guest-id-upload";
import { cleanupSupersededIds } from "@/lib/supabase/id-cleanup";

type Match = { person_id: string; guest_name: string; room_number: string | null; property_name: string | null };

export function StaffDocumentUpload({ client, initialName = "", onDone, onCancel }: {
  client: SupabaseClient; initialName?: string; onDone: () => void; onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [file, setFile] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [selected, setSelected] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function save(document: File, chosenId = "") {
    if (!name.trim() || busy) return;
    setBusy(true); setNotice(""); setMenu(false);
    try {
      const { data, error } = await client.rpc("hotel_checkin_roster", { p_query: name.trim() });
      if (error) throw new Error("Couldn’t check the guest list.");
      const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
      const exact = ((data ?? []) as Match[]).filter(g => normalize(g.guest_name) === normalize(name));
      if (exact.length > 1 && !exact.some(g => g.person_id === chosenId)) {
        setMatches(exact); setFile(document); setNotice("More than one guest has this name. Select the correct room."); return;
      }
      const guest = exact.find(g => g.person_id === chosenId) ?? exact[0];
      if (!guest) {
        const { first, last } = splitGuestName(name);
        await uploadPrearrivalDocument(document, first, last);
      } else {
        const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
        const ext = types[document.type];
        if (!ext || !document.size || document.size > 5 * 1024 * 1024) throw new Error("Choose a JPG, PNG, WebP or PDF up to 5 MB.");
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError || !user) throw new Error("Please sign in again.");
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const stored = await client.storage.from("guest-id-proofs").upload(path, document, { contentType: document.type, upsert: false });
        if (stored.error) throw new Error("Couldn’t upload the document.");
        const registered = await client.rpc("hotel_register_guest_document", { p_guest_id: guest.person_id, p_path: path });
        if (registered.error) {
          await client.storage.from("guest-id-proofs").remove([path]);
          throw new Error("Couldn’t register the document.");
        }
        await cleanupSupersededIds(client);
      }
      setFile(null); setMatches([]); setSelected(""); onDone();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t upload the ID.");
    } finally { setBusy(false); }
  }

  return <section className="hotel-room-editor">
    <h3>Upload guest ID</h3>
    <GuestNameInput value={name} disabled={busy} onChange={value => {
      setName(value); setMatches([]); setSelected(""); setFile(null); setNotice(""); setMenu(false);
    }}/>
    <input ref={fileInput} type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
      onChange={e => { const chosen = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (chosen) void save(chosen); }}/>
    {matches.length > 1 ? <>
      <label className="admin-field">Matching guest<select value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Choose the correct guest</option>{matches.map(g => <option key={g.person_id} value={g.person_id}>{g.guest_name} · {g.room_number || g.property_name || "No allocation"}</option>)}
      </select></label>
      <button type="button" disabled={!selected || !file || busy} onClick={() => { if (file) void save(file, selected); }}>Save ID</button>
    </> : <div className="hotel-roster-actions">
      <button type="button" disabled={busy || !name.trim()} aria-expanded={menu} onClick={() => setMenu(!menu)}><Upload size={15}/> {busy ? "Uploading…" : "Upload ID"}</button>
      {menu && <><button type="button" onClick={() => fileInput.current?.click()}><FileUp size={15}/> Choose file</button>
        <button type="button" onClick={() => { setMenu(false); setCamera(true); }}><Camera size={15}/> Take photo</button></>}
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {camera && <IdCamera onClose={() => setCamera(false)} onCapture={photo => { setCamera(false); void save(photo); }}/>}
  </section>;
}
