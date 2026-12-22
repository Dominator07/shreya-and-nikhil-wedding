"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Download, Pencil, Save, Upload, X } from "lucide-react";
import { readGuestRoster, type PreviewRow } from "@/lib/guest-roster-import";
import { guestSideLabels, type GuestSide } from "@/lib/guest-side";
import { accommodationLabels, type StoredAccommodationType } from "@/lib/accommodation";

function categoryLabel(type?: string | null) {
  return type && type in accommodationLabels ? accommodationLabels[type as StoredAccommodationType] : "Not allocated";
}

type MasterGuest = {
  id: string; first_name: string; last_name: string; master_whatsapp_number: string | null; guest_side?: GuestSide | null;
  guest_accommodations: { property_type: string; property_name: string; room_number: string | null } | null;
};

export function GuestMasterManager({ client, onImported }: { client: SupabaseClient; onImported: () => void }) {
  const [guests, setGuests] = useState<MasterGuest[]>([]);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [filename, setFilename] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [previewLimit, setPreviewLimit] = useState(25);
  const [sideReady, setSideReady] = useState(false);
  const [editing, setEditing] = useState<MasterGuest | null>(null);
  const [editDraft, setEditDraft] = useState({ first: "", last: "", phone: "", type: "", room: "", side: "" });

  const load = useCallback(async () => {
    const all: MasterGuest[] = [];
    let hasSide = true;
    for (let start = 0; ; start += 500) {
      const columns = "id, first_name, last_name, master_whatsapp_number, guest_accommodations(property_type, property_name, room_number)";
      let result = await client.from("guest_list").select(hasSide ? columns + ", guest_side" : columns)
        .order("first_name").order("last_name").order("id").range(start, start + 499);
      if (result.error && hasSide && (result.error.code === "42703" || result.error.code === "PGRST204")) {
        hasSide = false; start = -500; continue;
      }
      const { data, error } = result;
      if (error) { setStatus("Couldn’t load the master list. Check that the guest migrations have been applied."); return; }
      const page = (data ?? []) as unknown as MasterGuest[];
      all.push(...page);
      if (page.length < 500) break;
    }
    setSideReady(hasSide);
    setGuests(all);
  }, [client]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  function editGuest(guest: MasterGuest) {
    setEditing(guest); setStatus("");
    setEditDraft({ first: guest.first_name, last: guest.last_name, phone: guest.master_whatsapp_number ?? "",
      type: guest.guest_accommodations?.property_type ?? "", side: guest.guest_side ?? "", room: guest.guest_accommodations?.room_number ??
        (guest.guest_accommodations?.property_type === "villa" ? guest.guest_accommodations.property_name : "") });
  }

  async function saveGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const property = editDraft.type === editing.guest_accommodations?.property_type
      ? editing.guest_accommodations.property_name
      : editDraft.type === "villa" ? "Villa" : editDraft.type === "sky_room" ? "Sky Room"
      : editDraft.type === "condo_room" ? "Condo Room" : editDraft.type === "main_hotel" ? "Room type pending" : "";
    setBusy(true); setStatus("");
    try {
      const { error } = await client.rpc(sideReady ? "admin_update_master_guest_v3" : "admin_update_master_guest", {
        ...(sideReady ? { p_side: editDraft.side || null } : {}),
        p_id: editing.id, p_first: editDraft.first.trim(), p_last: editDraft.last.trim(),
        p_phone: editDraft.phone.trim() || null, p_type: editDraft.type || null,
        p_property: editDraft.type ? property : null, p_room: editDraft.type ? editDraft.room.trim() : null
      });
      if (error) {
        const onlyRoomChanged = editDraft.first.trim() === editing.first_name && editDraft.last.trim() === editing.last_name
          && editDraft.phone.trim() === (editing.master_whatsapp_number ?? "") && Boolean(editDraft.type && editDraft.room.trim());
        if (error.code === "PGRST202" && onlyRoomChanged) {
          const saved = await client.rpc("hotel_set_room", { p_person_id: editing.id, p_type: editDraft.type,
            p_property: property, p_room: editDraft.room.trim() });
          if (!saved.error) {
            setEditing(null); setStatus("Room saved to the shared master list."); await load(); onImported(); return;
          }
        }
        setStatus(error.code === "PGRST202" ? "Apply the individual master-edit migration in Supabase first." :
          "Couldn’t save this guest. Check the details and make sure the name is unique.");
        return;
      }
      setEditing(null); setStatus("Guest details saved to the shared master list."); await load(); onImported();
    } finally { setBusy(false); }
  }

  async function chooseFile(file?: File) {
    setPreview([]); setFilename(file?.name ?? ""); setStatus(""); setPreviewLimit(25);
    if (!file) return;
    setBusy(true);
    try { setPreview(await readGuestRoster(file)); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Couldn’t read that file."); }
    finally { setBusy(false); }
  }

  async function importRows() {
    if (!preview.length || preview.some((row) => row.errors.length)) return;
    if (!window.confirm("Import these guests? Matching first and last names will have their master contact and accommodation updated where provided. Existing RSVPs and check-ins will be kept.")) return;
    setBusy(true); setStatus("");
    try {
      const useSide = preview.some(row => "guest_side" in row.data);
      const { data, error } = await client.rpc(useSide ? "import_wedding_guest_roster_v3" : "import_wedding_guest_roster_v2", { p_rows: preview.map((row) => row.data) });
      if (error) {
        setStatus(error.message.includes("function") || error.code === "PGRST202"
          ? "Apply the master-list import migration in Supabase before importing."
          : "Import failed. No changes were saved. Check the file and your admin access.");
        return;
      }
      const result = data as { inserted: number; updated: number; additions: number };
      setPreview([]); setFilename("");
      setStatus(`Import complete. ${result.inserted} added, ${result.updated} matched, ${result.additions} RSVP additions reviewed. Existing replies were preserved.`);
      await load(); onImported();
    } catch { setStatus("Couldn’t confirm the import. Refresh the master list before retrying."); }
    finally { setBusy(false); }
  }

  async function downloadMaster() {
    setBusy(true); setStatus("");
    try {
      type ExportRow = MasterGuest & { display_name: string; rsvp_whatsapp_number: string | null; rsvp_attending: boolean | null; rsvp_guest_names: string[]; rsvp_submitted_at: string | null; rsvp_source_parent_id: string | null };
      const rows: ExportRow[] = [];
      for (let start = 0; ; start += 500) {
        const { data, error } = await client.from("guest_list").select(
          "id, first_name, last_name, display_name, master_whatsapp_number, rsvp_whatsapp_number, rsvp_attending, rsvp_guest_names, rsvp_submitted_at, rsvp_source_parent_id, guest_accommodations(property_type, property_name, room_number)" + (sideReady ? ", guest_side" : "")
        ).order("id").range(start, start + 499);
        if (error) throw error;
        const page = (data ?? []) as unknown as ExportRow[];
        rows.push(...page);
        if (page.length < 500) break;
      }
      type Addition = { member_id: string; full_name: string; property_type: string | null; property_name: string | null; room_number: string | null };
      const additions: Addition[] = [];
      for (let start = 0; ; start += 500) {
        const { data, error } = await client.rpc("admin_export_rsvp_additions").order("member_id").range(start, start + 499);
        if (error) throw error;
        const page = (data ?? []) as Addition[];
        additions.push(...page);
        if (page.length < 500) break;
      }
      const stay = (type?: string | null, name?: string | null, number?: string | null) => [
        type === "sky_room" ? "Sky Room" : type === "condo_room" ? "Condo Room" : type === "villa" ? "Villa" : type === "main_hotel" ? "Room type pending" : "",
        type === "villa" ? number || name || "" : ""
      ];
      const cells = [["Guest Name", "WhatsApp Number", "Guest Side", "Accommodation Type", "Room Number", "Villa Number", "RSVP Member ID"],
        ...rows.map((g) => {
          const [type, villa] = stay(g.guest_accommodations?.property_type, g.guest_accommodations?.property_name, g.guest_accommodations?.room_number);
          return [g.display_name.trim(), (g.rsvp_source_parent_id ? null : g.rsvp_whatsapp_number) || g.master_whatsapp_number || "",
            g.guest_side ? guestSideLabels[g.guest_side] : "", type, type === "Villa" ? "" : g.guest_accommodations?.room_number || "", villa, ""];
        }),
        ...additions.map((g) => {
          const [type, villa] = stay(g.property_type, g.property_name, g.room_number);
          return [g.full_name, "", "", type, type === "Villa" ? "" : g.room_number || "", villa, g.member_id];
        })];
      // Neutralise spreadsheet formulas, including leading + on phone numbers.
      const csv = cells.map((row) => row.map((cell) => {
        const safe = /^[\s]*[=+@-]/.test(cell) ? "'" + cell : cell;
        return '"' + safe.replaceAll('"', '""') + '"';
      }).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url;
      link.download = `shreya-nikhil-master-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus("Latest master list downloaded.");
    } catch { setStatus("Couldn’t download the latest master list. Please try again."); }
    finally { setBusy(false); }
  }

  function template() {
    const blob = new Blob(["Guest Name,WhatsApp Number,Guest Side,Accommodation Type,Room Number,Villa Number\r\nExample Guest,,Bride,Sky Room,1601,\r\nExample VillaGuest,,Groom,Villa,,303\r\nExample CondoGuest,,Artist,Condo Room,201,\r\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "guest-master-template.csv"; link.click();
    URL.revokeObjectURL(url);
  }

  const matching = guests.filter((g) => [g.first_name, g.last_name, `${g.first_name} ${g.last_name}`, g.master_whatsapp_number,
    g.guest_accommodations?.property_name, g.guest_accommodations?.room_number]
    .concat(g.guest_side ?? null)
    .some((v) => v?.toLowerCase().includes(query.trim().toLowerCase())));
  const invalid = preview.some((row) => row.errors.length > 0);
  const existingNames = new Set(guests.map((g) => `${g.first_name}\u0000${g.last_name}`.toLowerCase()));
  function matchLabel(row: PreviewRow) {
    if (row.data.member_id) return "RSVP addition";
    return existingNames.has(`${row.data.first_name}\u0000${row.data.last_name}`.toLowerCase()) ? "Update existing" : "Add guest";
  }

  return <section className="admin-card guest-master-manager">
    <div className="admin-section-heading"><div><p className="eyebrow">Shared guest records</p><h2>Guest master list <small>{guests.length} guests</small></h2></div>
      <div className="admin-row-actions"><button className="admin-secondary" type="button" onClick={() => void downloadMaster()} disabled={busy}><Download size={15}/> Download latest master list</button>
      <button className="admin-secondary" type="button" onClick={template}>CSV template</button></div></div>
    <p className="admin-muted">Upload one Excel (.xlsx) or CSV file for invitation access, Guest Guide stays and hotel check-in. Matching names are updated. Guests missing from the file are kept.</p>
    <p className="admin-muted">Use Villa, Sky Room or Condo Room as the accommodation type. Enter the Villa Number for villas and the Room Number for rooms. Review the preview before importing. Keep RSVP Member ID values unchanged in downloaded files.</p>
    <label className="admin-field">Choose master list
      <input key={filename ? "selected" : "empty"} type="file" accept=".xlsx,.csv" disabled={busy}
        onChange={(event) => void chooseFile(event.target.files?.[0])}/>
    </label>
    {filename && <p className="admin-muted">{filename} · {preview.length} rows ready for review</p>}
    {preview.length > 0 && <>
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Row</th><th>Name to use</th><th>WhatsApp</th><th>Guest Side</th><th>Stay</th><th>Room</th><th>Validation</th></tr></thead>
        <tbody>{preview.slice(0, previewLimit).map((row) => <tr key={row.line}><td>{row.line}</td><td>{row.name}</td>
          <td>{row.data.whatsapp || "—"}</td><td>{row.data.guest_side ? guestSideLabels[row.data.guest_side] : "—"}</td><td>{categoryLabel(row.data.property_type)}</td><td>{row.data.room_number || "—"}</td>
          <td>{row.errors.join("; ") || matchLabel(row)}</td></tr>)}</tbody></table></div>
      {preview.length > previewLimit && <button className="admin-secondary" type="button" onClick={() => setPreviewLimit((n) => n + 50)}>Show more preview</button>}
      <div className="admin-share-actions"><button className="admin-button" type="button" disabled={busy || invalid} onClick={() => void importRows()}>
        <Upload size={16}/> {busy ? "Importing…" : "Import master list"}</button>
        <button className="admin-secondary" type="button" disabled={busy} onClick={() => { setPreview([]); setFilename(""); setStatus(""); }}>Cancel</button></div>
      {invalid && <p className="admin-status">Correct the marked rows in your file and choose it again. No records have been changed.</p>}
    </>}
    {status && <p className="admin-status" role="status">{status}</p>}
    <h3>Current master list</h3>
    <label className="admin-field">Search guests<input type="search" value={query} placeholder="Name, WhatsApp, villa or room"
      onChange={(event) => { setQuery(event.target.value); setLimit(50); }}/></label>
    {editing && <form className="admin-guest-editor" onSubmit={saveGuest}>
      <h3>Edit · {editing.first_name} {editing.last_name}</h3>
      <label className="admin-field">First name<input required maxLength={80} value={editDraft.first} onChange={e => setEditDraft({ ...editDraft, first: e.target.value })}/></label>
      <label className="admin-field">Last name<input maxLength={80} value={editDraft.last} onChange={e => setEditDraft({ ...editDraft, last: e.target.value })}/></label>
      <label className="admin-field">WhatsApp<input type="tel" maxLength={24} value={editDraft.phone} onChange={e => setEditDraft({ ...editDraft, phone: e.target.value })}/></label>
      <label className="admin-field">Guest Side<select value={editDraft.side} disabled={!sideReady} onChange={e => setEditDraft({ ...editDraft, side: e.target.value })}>
        <option value="">Not assigned</option>{Object.entries(guestSideLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label className="admin-field">Accommodation<select value={editDraft.type} onChange={e => setEditDraft({ ...editDraft, type: e.target.value })}>
        <option value="">Not allocated</option><option value="villa">Villa</option><option value="sky_room">Sky Room</option>
        <option value="condo_room">Condo Room</option>{editDraft.type === "main_hotel" && <option value="main_hotel">Room type pending</option>}
      </select></label>
      {editDraft.type && <label className="admin-field">{editDraft.type === "villa" ? "Villa number" : "Room number"}
        <input required maxLength={editDraft.type === "villa" ? 120 : 20} value={editDraft.room} onChange={e => setEditDraft({ ...editDraft, room: e.target.value })}/></label>}
      <div className="admin-row-actions"><button className="admin-button" type="submit" disabled={busy}><Save size={15}/> Save guest</button>
        <button className="admin-secondary" type="button" onClick={() => setEditing(null)}><X size={15}/> Cancel</button></div>
    </form>}
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Guest</th><th>WhatsApp</th><th>Guest Side</th><th>Accommodation</th><th>Room</th><th>Actions</th></tr></thead>
      <tbody>{matching.slice(0, limit).map((g) => <tr key={g.id}><td>{[g.first_name, g.last_name].filter(Boolean).join(" ")}</td>
        <td>{g.master_whatsapp_number || "—"}</td><td>{g.guest_side ? guestSideLabels[g.guest_side] : "—"}</td><td>{categoryLabel(g.guest_accommodations?.property_type)}</td>
        <td>{g.guest_accommodations?.room_number || "—"}</td><td><button className="admin-secondary" type="button" disabled={busy} onClick={() => editGuest(g)}><Pencil size={14}/> Edit</button></td></tr>)}</tbody></table></div>
    {!matching.length && <p className="admin-muted">No matching guests.</p>}
    {matching.length > limit && <button className="admin-secondary" type="button" onClick={() => setLimit((n) => n + 50)}>Show more guests</button>}
  </section>;
}
