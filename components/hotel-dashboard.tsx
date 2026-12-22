"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { Camera, Download, LogOut, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { downloadHotelArchive } from "@/lib/hotel-bulk-download";
import { HotelDocumentIndex } from "@/components/hotel-document-index";
import { HotelCheckinRoster } from "@/components/hotel-checkin-roster";
import { PortalSignIn } from "@/components/portal-sign-in";

type DocumentRecord = { id: string; object_path: string; display_filename: string };
type HotelGuest = { guest_id: string; guest_name: string; room_number: string | null; property_name: string | null; documents: DocumentRecord[] };

export function HotelDashboard({ tab = "master" }: { tab?: "master" | "ids" }) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadQuery, setUploadQuery] = useState("");
  const [uploadGuests, setUploadGuests] = useState<HotelGuest[]>([]);
  const [selectedGuest, setSelectedGuest] = useState("");
  const [findingGuest, setFindingGuest] = useState(false);
  const [bulkProgress, setBulkProgress] = useState("");

  useEffect(() => {
    if (!client) { setLoading(false); return; }
    let active = true;
    void client.auth.getSession().then(({ data }) => { if (active) { setSession(data.session); setLoading(false); } });
    const { data } = client.auth.onAuthStateChange((_event, next) => { setSession(next); setLoading(false); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [client]);

  useEffect(() => {
    setAllowed(false);
    if (!client || !session) return;
    let active = true;
    void client.rpc("can_review_guest_ids").then(({ data, error }) => {
      if (!active) return;
      if (error || data !== true) { setMessage("This account does not have hotel dashboard access."); return; }
      setMessage("");
      setAllowed(true);
    });
    return () => { active = false; };
  }, [client, session]);

  useEffect(() => {
    setUploadGuests([]);
    setSelectedGuest("");
    if (!client || !allowed || !uploadOpen || !uploadQuery.trim()) {
      setFindingGuest(false);
      return;
    }
    let active = true;
    setFindingGuest(true);
    const timer = window.setTimeout(() => {
      void client.rpc("hotel_search_guest_documents", { p_query: uploadQuery.trim() }).then(({ data, error }) => {
        if (!active) return;
        setFindingGuest(false);
        if (error) { setMessage("Couldn’t find guests. Please try again."); return; }
        setUploadGuests(((data ?? []) as HotelGuest[]).filter((guest) => guest.property_name !== "Unverified submission"));
      });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [client, allowed, uploadOpen, uploadQuery]);

  async function download(doc: DocumentRecord) {
    if (!client) return;
    const { data, error } = await client.storage.from("guest-id-proofs").createSignedUrl(doc.object_path, 60, { download: doc.display_filename });
    if (error || !data) { setMessage("Couldn’t download this document."); return; }
    const link = document.createElement("a");
    link.href = data.signedUrl;
    link.download = doc.display_filename;
    link.click();
  }

  async function downloadAll() {
    if (!client || !allowed || busy || bulkProgress) return;
    setBusy(true);
    setMessage("");
    try {
      const archive = await downloadHotelArchive(client, setBulkProgress);
      if (!archive) { setMessage("There are no ID documents to download yet."); return; }
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = `hotel-check-in-documents-${new Date().toISOString().slice(0, 10)}.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage("Your ZIP is ready. Check your browser downloads.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t prepare the ZIP. Please try again.");
    } finally {
      setBusy(false);
      setBulkProgress("");
    }
  }

  async function remove(doc: DocumentRecord) {
    if (!client || !window.confirm("Permanently delete this ID document? This cannot be undone.")) return;
    setBusy(true);
    const removed = await client.storage.from("guest-id-proofs").remove([doc.object_path]);
    if (removed.error) { setBusy(false); setMessage("Couldn’t delete the file. Please try again."); return; }
    const record = await client.rpc("hotel_remove_guest_document_record", { p_id: doc.id });
    setBusy(false);
    setMessage(record.error ? "The file was removed, but its record needs cleanup. Please retry." : "Document deleted.");
    setRevision((value) => value + 1);
  }

  async function upload(event: FormEvent<HTMLFormElement>, guestId: string) {
    event.preventDefault();
    if (!client || !session) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const selected = formData.get("document");
    const file = selected instanceof File && selected.size ? selected : formData.get("camera");
    if (!(file instanceof File) || !file.size) { setMessage("Choose a document first."); return; }
    const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
    const extension = types[file.type];
    if (!extension || file.size > 5 * 1024 * 1024) { setMessage("Choose a JPG, PNG, WebP or PDF up to 5 MB."); return; }
    setBusy(true);
    const path = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
    const result = await client.storage.from("guest-id-proofs").upload(path, file, { contentType: file.type, upsert: false });
    if (result.error) { setBusy(false); setMessage("Couldn’t upload the document."); return; }
    const registered = await client.rpc("hotel_register_guest_document", { p_guest_id: guestId, p_path: path });
    if (registered.error) {
      await client.storage.from("guest-id-proofs").remove([path]);
      setBusy(false); setMessage("Couldn’t register the document."); return;
    }
    form.reset();
    setBusy(false);
    setMessage("Document uploaded.");
    setRevision((value) => value + 1);
    setUploadOpen(false);
    setUploadQuery("");
    setSelectedGuest("");
  }

  if (loading) return <p role="status">Checking sign-in…</p>;
  if (!client) return <p>Connect Supabase to use the hotel dashboard.</p>;
  return <section className="hotel-dashboard">
    <header className="hotel-portal-header">
      <div className="hotel-portal-bar"><strong>Shreya & Nikhil · Hotel Portal</strong>
        {session && <button type="button" className="hotel-signout" disabled={Boolean(bulkProgress)} onClick={() => { void client.auth.signOut(); setMessage(""); }}><LogOut size={16}/> Sign out</button>}
      </div>
      {allowed && <nav className="hotel-tabs" aria-label="Hotel portal sections">
        <Link href="/hotel/masterlist/" className={tab === "master" ? "active" : ""} aria-current={tab === "master" ? "page" : undefined}>Master List</Link>
        <Link href="/hotel/id/" className={tab === "ids" ? "active" : ""} aria-current={tab === "ids" ? "page" : undefined}>ID Search</Link>
      </nav>}
    </header>
    <div className="hotel-portal-content">
    {!session ? <PortalSignIn client={client} portal="hotel"/> : <>
      {!allowed && <p>Checking hotel access, or sign out to use the hotel staff account.</p>}
      {allowed && <>
        {tab === "master" ? <HotelCheckinRoster client={client} revision={revision}/> : <>
        <h2>ID Search</h2>
        <div className="hotel-dashboard-actions">
        <button type="button" className="hotel-upload-trigger" disabled={busy} onClick={() => { setUploadOpen(!uploadOpen); setUploadQuery(""); setMessage(""); }}>
          <Upload size={16}/> {uploadOpen ? "Close upload" : "Upload document"}
        </button>
        <button type="button" className="hotel-upload-trigger" disabled={busy} onClick={() => void downloadAll()}>
          <Download size={16}/> {bulkProgress || "Download all as ZIP"}
        </button>
        </div>
        <p className="hotel-archive-note">The ZIP includes every ID document and a guest/room manifest, regardless of the current search. It contains sensitive information. Store it securely.</p>
        {uploadOpen && <section className="hotel-new-upload">
          <h3>Upload for a guest</h3>
          <label className="field"><span>Find guest by name or room number</span>
            <input type="search" value={uploadQuery} onChange={(event) => setUploadQuery(event.target.value)} placeholder="Enter a name or room number"/>
          </label>
          {findingGuest ? <p role="status">Finding guests…</p> : uploadQuery.trim() && uploadGuests.length === 0 ? <p>No matching guests.</p> : null}
          {uploadGuests.length > 0 && <label className="field"><span>Select guest</span>
            <select value={selectedGuest} onChange={(event) => setSelectedGuest(event.target.value)}>
              <option value="">Choose a guest</option>
              {uploadGuests.map((guest) => <option key={guest.guest_id} value={guest.guest_id}>
                {guest.guest_name}{guest.room_number ? ` · Room ${guest.room_number}` : guest.property_name ? ` · ${guest.property_name}` : ""}
              </option>)}
            </select>
          </label>}
          {selectedGuest && <form className="hotel-upload-form" onSubmit={(event) => void upload(event, selectedGuest)}>
            <label>Choose ID image or PDF <input name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"/></label>
            <label><Camera size={15}/> Or take a photo <input name="camera" type="file" accept="image/*" capture="environment"/></label>
            <button type="submit" disabled={busy}><Upload size={15}/> Upload file</button>
          </form>}
        </section>}
        <HotelDocumentIndex client={client} revision={revision} busy={busy} onDownload={download} onRemove={remove}
          onChanged={() => setRevision(value => value + 1)} />
        </>}
      </>}
    </>}
    {message && <p className="form-status" role="status">{message}</p>}
    </div>
  </section>;
}
