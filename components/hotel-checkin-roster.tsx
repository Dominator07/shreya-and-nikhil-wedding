"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Camera, Check, Pencil, Search, Undo2, Upload, X } from "lucide-react";
import { guestSideLabels, type GuestSide } from "@/lib/guest-side";
import { accommodationDisplay, accommodationLabels, type AccommodationType, type StoredAccommodationType } from "@/lib/accommodation";

type Person = {
  person_id: string; guest_name: string; whatsapp: string | null;
  property_type: StoredAccommodationType | null; property_name: string | null;
  room_number: string | null; room_key: string | null; checked_in_at: string | null; id_uploaded: boolean | null; guest_side?: GuestSide | null;
};

export function HotelCheckinRoster({ client, revision }: { client: SupabaseClient; revision: number }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<Person | null>(null);
  const [uploadingFor, setUploadingFor] = useState<Person | null>(null);
  const [type, setType] = useState<AccommodationType | "">("");
  const [room, setRoom] = useState("");

  const load = useCallback(async () => {
    const rows: Person[] = [];
    for (let start = 0; ; start += 500) {
      const { data, error } = await client.rpc("hotel_checkin_roster", { p_query: "" })
        .order("person_id").range(start, start + 499);
      if (error) {
        setNotice("Couldn’t load the guest list. Please sign in again or check hotel access.");
        setLoading(false); return;
      }
      const page = (data ?? []) as Person[];
      rows.push(...page.map(p => ({ ...p, id_uploaded: null,
        room_key: p.property_type && (p.room_number || (p.property_type === "villa" && p.property_name))
          ? `${p.property_type}:${(p.room_number || p.property_name || "").trim().toLowerCase()}` : null
      })));
      if (page.length < 500) break;
    }
    const uploaded = new Set<string>();
    let indexed = true;
    for (let start = 0; ; start += 500) {
      const { data, error } = await client.rpc("hotel_document_index").order("id").range(start, start + 499);
      if (error) { indexed = false; uploaded.clear(); break; }
      const page = (data ?? []) as { guest_id: string | null }[];
      page.forEach(doc => { if (doc.guest_id) uploaded.add(doc.guest_id); });
      if (page.length < 500) break;
    }
    let documentsAvailable = true;
    if (!indexed) {
    // The review list identifies names with files; resolve each candidate to a
    // roster ID before marking it uploaded, including duplicate names.
    const names = new Set<string>();
    for (let start = 0; ; start += 500) {
      const { data, error } = await client.rpc("hotel_id_review_list").order("id").range(start, start + 499);
      if (error) { documentsAvailable = false; break; }
      const page = (data ?? []) as { guest_name: string }[];
      page.forEach(doc => names.add(doc.guest_name.trim().toLowerCase()));
      if (page.length < 500) break;
    }
    const candidates = [...new Set(rows.filter(p => names.has(p.guest_name.trim().toLowerCase())).map(p => p.guest_name))];
    const uniqueNames = new Map<string, string[]>();
    for (const person of rows) {
      const key = person.guest_name.trim().toLowerCase();
      uniqueNames.set(key, [...(uniqueNames.get(key) ?? []), person.person_id]);
    }
    if (documentsAvailable) {
      for (let i = 0; i < candidates.length; i += 8) {
        const results = await Promise.all(candidates.slice(i, i + 8).map(name =>
          client.rpc("hotel_search_guest_documents", { p_query: name })));
        for (const result of results) {
          if (result.error) { documentsAvailable = false; continue; }
          for (const doc of (result.data ?? []) as { guest_id: string; guest_name: string; documents: unknown[]; property_name: string | null }[]) {
            if (!doc.documents?.length) continue;
            if (doc.property_name !== "Unverified submission") uploaded.add(doc.guest_id);
            else {
              const matches = uniqueNames.get(doc.guest_name.trim().toLowerCase()) ?? [];
              if (matches.length === 1) uploaded.add(matches[0]);
            }
          }
        }
      }
    }
    }
    const sides = new Map<string, GuestSide | null>();
    for (let start = 0; ; start += 500) {
      const { data, error } = await client.rpc("hotel_guest_sides").order("person_id").range(start, start + 499);
      if (error) break; // The column is available after migration 015.
      const page = (data ?? []) as { person_id: string; guest_side: GuestSide | null }[];
      page.forEach(row => sides.set(row.person_id, row.guest_side));
      if (page.length < 500) break;
    }
    setPeople(rows.map(p => ({ ...p, guest_side: sides.get(p.person_id) ?? null,
      id_uploaded: documentsAvailable ? uploaded.has(p.person_id) : null })));
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load, revision]);

  const groups = useMemo(() => {
    const grouped = new Map<string, Person[]>();
    for (const p of people) {
      const key = p.room_key ?? `unallocated:${p.person_id}`;
      grouped.set(key, [...(grouped.get(key) ?? []), p]);
    }
    const term = query.trim().toLowerCase();
    return [...grouped.values()].filter(group => !term || group.some(p =>
      [p.guest_name, p.room_number, p.property_name, p.whatsapp].some(v => v?.toLowerCase().includes(term))))
      .sort((a, b) => Number(a.every(p => Boolean(p.checked_in_at))) -
        Number(b.every(p => Boolean(p.checked_in_at))) ||
        (a[0].room_key ?? "~").localeCompare(b[0].room_key ?? "~", undefined, { numeric: true }));
  }, [people, query]);

  async function setGroupCheckin(group: Person[], checked: boolean) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    let failed = false;
    for (const person of group) {
      if (Boolean(person.checked_in_at) === checked) continue;
      const { error } = await client.rpc("hotel_set_checkin", {
        p_person_id: person.person_id, p_checked_in: checked, p_whole_room: false
      });
      if (error) { failed = true; break; }
    }
    setBusy(false);
    setNotice(failed ? "Some check-in changes could not be saved. The list has been refreshed." :
      checked ? "Check-in recorded." : "Check-in undone.");
    await load();
  }

  async function uploadId(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!uploadingFor || busy) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const selected = formData.get("document");
    const file = selected instanceof File && selected.size ? selected : formData.get("camera");
    const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
    if (!(file instanceof File) || !file.size || !extensions[file.type] || file.size > 5 * 1024 * 1024) {
      setNotice("Choose a JPG, PNG, WebP or PDF up to 5 MB."); return;
    }
    setBusy(true); setNotice("");
    try {
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (authError || !user) { setNotice("Please sign in again to upload."); return; }
      const path = `${user.id}/${crypto.randomUUID()}.${extensions[file.type]}`;
      const stored = await client.storage.from("guest-id-proofs").upload(path, file, { contentType: file.type, upsert: false });
      if (stored.error) { setNotice("Couldn’t upload the document."); return; }
      const registered = await client.rpc("hotel_register_guest_document", { p_guest_id: uploadingFor.person_id, p_path: path });
      if (registered.error) {
        await client.storage.from("guest-id-proofs").remove([path]);
        setNotice("Couldn’t register the document. Please try again."); return;
      }
      setUploadingFor(null); setNotice("ID uploaded."); await load();
    } catch {
      setNotice("Couldn’t complete the upload. Check the connection and try again.");
    } finally { setBusy(false); }
  }

  function editRoom(person: Person) {
    setEditing(person); setType(person.property_type && person.property_type !== "main_hotel" ? person.property_type : "");
    setRoom(person.room_number ?? (person.property_type === "villa" ? person.property_name ?? "" : ""));
    setNotice("");
  }

  async function saveRoom() {
    if (!editing || !type || busy) return;
    setBusy(true);
    const { error } = await client.rpc("hotel_set_room", { p_person_id: editing.person_id,
      p_type: type, p_property: accommodationLabels[type], p_room: room.trim() });
    setBusy(false);
    if (error) { setNotice("Couldn’t save the allocation. Please try again."); return; }
    setEditing(null); setNotice("Room allocation saved."); await load();
  }

  return <section className="hotel-roster" aria-labelledby="hotel-roster-title">
    <h2 id="hotel-roster-title">Master List</h2>
    <p>Guests sharing a room are grouped together. Mark the room as checked in when the keys are released.</p>
    <label className="field hotel-search"><span>Find a guest or room</span><div><Search size={18}/>
      <input type="search" value={query} placeholder="Name, room, villa or WhatsApp" onChange={e => setQuery(e.target.value)}/>
    </div></label>
    {notice && <p className="form-status" role="status">{notice}</p>}
    {uploadingFor && <form className="hotel-room-editor" onSubmit={uploadId}>
      <h3>Upload ID · {uploadingFor.guest_name}</h3>
      <label className="admin-field">Image or PDF (up to 5 MB)<input type="file" name="document" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"/></label>
      <label className="admin-field hotel-camera-field"><span><Camera size={15}/> Or take a photo</span><input type="file" name="camera" accept="image/*" capture="environment"/></label>
      <div className="hotel-roster-actions"><button type="submit" disabled={busy}><Upload size={15}/> Upload ID</button>
        <button type="button" disabled={busy} onClick={() => setUploadingFor(null)}><X size={15}/> Cancel</button></div>
    </form>}
    {editing && <form className="hotel-room-editor" onSubmit={e => { e.preventDefault(); void saveRoom(); }}>
      <h3>Update stay · {editing.guest_name}</h3>
      <label className="admin-field">Accommodation<select required value={type} onChange={e => setType(e.target.value as typeof type)}>
        <option value="" disabled>Select accommodation</option>
        <option value="villa">Villa</option><option value="sky_room">Sky Room</option><option value="condo_room">Condo Room</option>
      </select></label>
      <label className="admin-field">{type === "villa" ? "Villa number" : "Room number"}<input value={room} maxLength={type === "villa" ? 120 : 20} required onChange={e => setRoom(e.target.value)}/></label>
      <div className="hotel-roster-actions"><button disabled={busy} type="submit">Save allocation</button>
        <button type="button" onClick={() => setEditing(null)}>Cancel</button></div>
    </form>}
    {loading ? <p role="status">Loading guest list…</p> : <>
      <p>{groups.reduce((n, g) => n + g.length, 0)} guests · {groups.length} room groups</p>
      <div className="hotel-table-scroll"><table className="hotel-data-table hotel-master-table">
        <colgroup><col className="col-room"/><col className="col-name"/><col className="col-phone"/><col className="col-side"/><col className="col-id"/><col className="col-status"/><col className="col-actions"/></colgroup>
        <thead><tr><th scope="col">Room / Villa</th><th scope="col">Guest Name</th><th scope="col">WhatsApp</th><th scope="col">Guest Side</th><th scope="col">ID Status</th><th scope="col">Room status</th><th scope="col">Actions</th></tr></thead>
        <tbody>{groups.map(group => {
          const first = group[0], complete = group.every(p => Boolean(p.checked_in_at));
          const status = complete ? "Checked in" : "Not checked in";
          return <Fragment key={first.room_key ?? first.person_id}>{group.map((p, index) =>
            <tr key={p.person_id} className={`${index === 0 ? "group-start" : ""} ${complete ? "is-checked-in" : ""}`}>
              {index === 0 && <th scope="rowgroup" rowSpan={group.length} className="room-cell">{accommodationDisplay(first.property_type, first.property_name, first.room_number)}</th>}
              <td><strong>{p.guest_name}</strong></td><td>{p.whatsapp || "—"}</td><td>{p.guest_side ? guestSideLabels[p.guest_side] : "—"}</td>
              <td><span className={p.id_uploaded ? "hotel-id-present" : "hotel-id-missing"}>{p.id_uploaded === null ? "Unavailable" : p.id_uploaded ? "Uploaded" : "Pending"}</span>
                <button className="table-inline-action" type="button" disabled={busy} onClick={() => { setUploadingFor(p); setEditing(null); setNotice(""); }}>
                  <Upload size={14}/> Upload ID
                </button></td>
              {index === 0 && <td rowSpan={group.length}><span className="hotel-room-status">{status}</span>
                <button className="table-inline-action" type="button" disabled={busy} onClick={() => void setGroupCheckin(group, !complete)}>
                  {complete ? <Undo2 size={14}/> : <Check size={14}/>} {complete ? "Undo check-in" : "Check in room"}
                </button></td>}
              <td><button className="table-inline-action" type="button" onClick={() => editRoom(p)}><Pencil size={14}/> Edit room</button></td>
            </tr>)}</Fragment>;
        })}</tbody>
      </table></div>
      {!groups.length && <p>{query ? "No matching guests." : "No guests in the master list yet."}</p>}
    </>}
  </section>;
}
