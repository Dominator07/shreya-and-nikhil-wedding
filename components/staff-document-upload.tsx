"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Camera, Upload } from "lucide-react";
import { GuestNameInput, splitGuestName } from "@/components/guest-name-input";
import { IdCamera } from "@/components/id-camera";
import { uploadPrearrivalDocument } from "@/components/guest-id-upload";

type Match = { person_id: string; guest_name: string; room_number: string | null; property_name: string | null };

export function StaffDocumentUpload({ client, initialName = "", onDone, onCancel }: {
  client: SupabaseClient; initialName?: string; onDone: () => void; onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [file, setFile] = useState<File | null>(null);
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [selected, setSelected] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !file || busy) return;
    setBusy(true); setNotice("");
    try {
      const { data, error } = await client.rpc("hotel_checkin_roster", { p_query: name.trim() });
      if (error) throw new Error("Couldn’t check the guest list.");
      const exact = ((data ?? []) as Match[]).filter(g => g.guest_name.trim().toLowerCase().replace(/\s+/g, " ") === name.trim().toLowerCase().replace(/\s+/g, " "));
      if (exact.length > 1 && !exact.some(g => g.person_id === selected)) {
        setMatches(exact); setNotice("More than one guest has this name. Select the correct room."); return;
      }
      const guest = exact.find(g => g.person_id === selected) ?? exact[0];
      if (!guest) {
        const { first, last } = splitGuestName(name);
        await uploadPrearrivalDocument(file, first, last);
        setNotice("New name submitted for review. Link it to the master list in ID Search when confirmed.");
      } else {
        const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
        const ext = types[file.type];
        if (!ext || !file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPG, PNG, WebP or PDF up to 5 MB.");
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError || !user) throw new Error("Please sign in again.");
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const stored = await client.storage.from("guest-id-proofs").upload(path, file, { contentType: file.type, upsert: false });
        if (stored.error) throw new Error("Couldn’t upload the document.");
        const registered = await client.rpc("hotel_register_guest_document", { p_guest_id: guest.person_id, p_path: path });
        if (registered.error) {
          await client.storage.from("guest-id-proofs").remove([path]);
          throw new Error("Couldn’t register the document.");
        }
        setNotice("ID uploaded for " + guest.guest_name + ".");
      }
      setFile(null); setMatches([]); setSelected(""); onDone();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn’t upload the ID.");
    } finally { setBusy(false); }
  }

  return <form className="hotel-room-editor" onSubmit={save}>
    <h3>Upload guest ID</h3>
    <GuestNameInput value={name} disabled={busy} onChange={value => { setName(value); setMatches([]); setSelected(""); setNotice(""); }}/>
    {matches.length > 1 && <label className="admin-field">Matching guest<select required value={selected} onChange={e => setSelected(e.target.value)}>
      <option value="">Choose the correct guest</option>{matches.map(g => <option key={g.person_id} value={g.person_id}>{g.guest_name} · {g.room_number || g.property_name || "No allocation"}</option>)}
    </select></label>}
    <label className="admin-field">Image or PDF (up to 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" disabled={busy}
      onChange={e => setFile(e.target.files?.[0] ?? null)}/></label>
    <div className="hotel-roster-actions">
      <button type="button" disabled={busy} onClick={() => setCamera(true)}><Camera size={15}/> Take photo</button>
      <button type="submit" disabled={busy || !name.trim() || !file}><Upload size={15}/> Upload ID</button>
      {onCancel && <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>}
    </div>
    {file && <p>Selected: {file.name}</p>}
    {notice && <p role="status">{notice}</p>}
    {camera && <IdCamera onClose={() => setCamera(false)} onCapture={photo => { setFile(photo); setCamera(false); }}/>}
  </form>;
}
