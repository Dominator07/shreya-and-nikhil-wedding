"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Download, Search, Trash2 } from "lucide-react";
import { HotelAddGuest } from "@/components/hotel-add-guest";

type DocumentRecord = { id: string; object_path: string; display_filename: string };
type Entry = DocumentRecord & { guest_id: string | null; guest_name: string; room_number: string | null; created_at: string };
type Guest = { person_id: string; guest_name: string; room_number: string | null };

export function HotelDocumentIndex({ client, revision, busy, onDownload, onRemove, onChanged }: {
  client: SupabaseClient; revision: number; busy: boolean;
  onDownload: (doc: DocumentRecord) => Promise<void>; onRemove: (doc: DocumentRecord) => Promise<void>;
  onChanged: () => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [legacy, setLegacy] = useState(false);
  const [notice, setNotice] = useState("");
  const [linking, setLinking] = useState<Entry | null>(null);
  const [guestQuery, setGuestQuery] = useState("");
  const [matches, setMatches] = useState<Guest[]>([]);
  const [selected, setSelected] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const all: Entry[] = [];
    let fallback = false;
    for (let start = 0; ; start += 500) {
      const result = fallback
        ? await client.rpc("hotel_id_review_list").order("id").range(start, start + 499)
        : await client.rpc("hotel_document_index").order("id").range(start, start + 499);
      if (result.error && !fallback && (result.error.code === "PGRST202" || result.error.code === "42883")) {
        fallback = true; start = -500; continue;
      }
      if (result.error) { setNotice("Couldn’t load IDs. Please sign in again or check hotel access."); setLoading(false); return; }
      const page = (result.data ?? []) as Entry[];
      all.push(...page);
      if (page.length < 500) break;
    }
    setLegacy(fallback);
    setEntries(all); setLoading(false);
  }, [client]);
  useEffect(() => { void load(); }, [load, revision]);

  useEffect(() => {
    setMatches([]); setSelected("");
    if (!linking || guestQuery.trim().length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void client.rpc("hotel_checkin_roster", { p_query: guestQuery.trim() }).limit(50).then(({ data, error }) => {
        if (!active) return;
        if (error) { setNotice("Couldn’t find the guest."); return; }
        setMatches((data ?? []) as Guest[]);
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, linking, guestQuery]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return entries.filter(e => !term || [e.guest_name, e.room_number, e.display_filename]
      .some(v => v?.toLowerCase().includes(term)));
  }, [entries, query]);

  const olderLinkedDocuments = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const entry of entries) {
      if (!entry.guest_id) continue;
      groups.set(entry.guest_id, [...(groups.get(entry.guest_id) ?? []), entry]);
    }
    return [...groups.values()].flatMap(group => group.sort((a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id)).slice(1));
  }, [entries]);

  async function keepLatest() {
    if (saving || !olderLinkedDocuments.length || !window.confirm(
      `Permanently delete ${olderLinkedDocuments.length} older ID file(s) for linked guests? The newest file for each guest will be kept. Unlinked submissions are excluded.`
    )) return;
    setSaving(true); setNotice("");
    let removed = 0;
    for (const doc of olderLinkedDocuments) {
      const file = await client.storage.from("guest-id-proofs").remove([doc.object_path]);
      if (file.error) break;
      const record = await client.rpc("hotel_remove_guest_document_record", { p_id: doc.id });
      if (record.error) break;
      removed++;
    }
    setSaving(false);
    setNotice(removed === olderLinkedDocuments.length
      ? "Older linked IDs removed. The latest file was kept for each guest."
      : `Removed ${removed} older ID(s). Cleanup stopped; refresh and check hotel access before retrying.`);
    onChanged();
    await load();
  }

  async function link(guestId = selected) {
    if (!linking || !guestId || saving) return;
    setSaving(true);
    const { error } = await client.rpc("hotel_link_unverified_document", { p_document_id: linking.id, p_guest_id: guestId });
    setSaving(false);
    if (error) { setNotice("Couldn’t link the document."); return; }
    setNotice("Document linked to the selected guest."); setLinking(null); setAddingGuest(false); setGuestQuery(""); onChanged();
  }

  return <section className="hotel-id-index">
    <label className="field hotel-search"><span>Search IDs by name or room</span><div><Search size={18}/>
      <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Guest name or room number"/>
    </div></label>
    {legacy && <p className="form-status">Showing stored IDs using the existing document service. Linking unverified submissions requires the latest hotel migration.</p>}
    {!legacy && olderLinkedDocuments.length > 0 && <button type="button" className="hotel-upload-trigger"
      disabled={busy || saving} onClick={() => void keepLatest()}>
      <Trash2 size={15}/> Keep latest per linked guest · remove {olderLinkedDocuments.length} older
    </button>}
    {notice && <p role="status" className="form-status">{notice}</p>}
    {linking && <section className="hotel-room-editor">
      <h3>Link submission · {linking.guest_name}</h3>
      <p>Review the document and select the matching master-list guest.</p>
      <label className="admin-field">Find master-list guest<input type="search" value={guestQuery} onChange={e => setGuestQuery(e.target.value)} placeholder="Enter name or room"/></label>
      <label className="admin-field">Guest<select value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Select guest</option>{matches.map(p => <option key={p.person_id} value={p.person_id}>{p.guest_name} · {p.room_number || "No room"}</option>)}
      </select></label>
      <div className="hotel-roster-actions"><button disabled={!selected || saving} onClick={() => void link()}>Link document</button>
        <button onClick={() => setAddingGuest(!addingGuest)}>{addingGuest ? "Close form" : "Guest missing? Add guest"}</button>
        <button onClick={() => { setLinking(null); setAddingGuest(false); setGuestQuery(""); }}>Cancel</button></div>
      {addingGuest && <HotelAddGuest client={client} initialName={linking.guest_name} submitLabel="Add guest and link ID"
        onCancel={() => setAddingGuest(false)} onCreated={id => { setAddingGuest(false); void link(id); }}/>}
    </section>}
    {loading ? <p role="status">Loading IDs…</p> : <>
      <p>{filtered.length} documents</p>
      {filtered.length > 0 && <div className="hotel-table-scroll"><table className="hotel-data-table hotel-document-table">
        <colgroup><col className="col-name"/><col className="col-room"/><col className="col-file"/><col className="col-date"/><col className="col-actions"/></colgroup>
        <thead><tr><th scope="col">Guest</th><th scope="col">Room / Villa</th><th scope="col">Document</th><th scope="col">Uploaded</th><th scope="col">Actions</th></tr></thead>
        <tbody>{filtered.map(doc => <tr key={doc.id}>
          <td><strong>{doc.guest_name || "Unnamed submission"}</strong></td>
          <td>{doc.room_number || (legacy ? "—" : doc.guest_id ? "Not allocated" : "Unlinked")}</td>
          <td className="file-cell">{doc.display_filename}</td>
          <td>{doc.created_at ? new Date(doc.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
          <td><div className="hotel-roster-actions">
            <button disabled={busy} onClick={() => void onDownload(doc)}><Download size={15}/> Download</button>
            <button disabled={busy} onClick={() => void onRemove(doc)}><Trash2 size={15}/> Delete</button>
            {!legacy && !doc.guest_id && <button onClick={() => { setLinking(doc); setGuestQuery(doc.guest_name); }}>Link to guest</button>}
          </div></td>
        </tr>)}</tbody>
      </table></div>}
      {!filtered.length && <p>{query ? "No matching IDs." : "No documents uploaded yet."}</p>}
    </>}
  </section>;
}
