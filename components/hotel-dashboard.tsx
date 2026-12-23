"use client";

import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { Download, LogOut, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { downloadHotelArchive } from "@/lib/hotel-bulk-download";
import { StaffDocumentUpload } from "@/components/staff-document-upload";
import { HotelDocumentIndex } from "@/components/hotel-document-index";
import { HotelCheckinRoster } from "@/components/hotel-checkin-roster";
import { PortalSignIn } from "@/components/portal-sign-in";
import { cleanupSupersededIds } from "@/lib/supabase/id-cleanup";

type DocumentRecord = { id: string; object_path: string; display_filename: string };

export function HotelDashboard({ tab = "master" }: { tab?: "master" | "ids" }) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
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
    if (!client || !allowed) return;
    const clean = () => { void cleanupSupersededIds(client, true); };
    clean();
    const timer = window.setInterval(clean, 60_000);
    window.addEventListener("focus", clean);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", clean); };
  }, [client, allowed]);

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
        <button type="button" className="hotel-upload-trigger" disabled={busy} onClick={() => { setUploadOpen(!uploadOpen); setMessage(""); }}>
          <Upload size={16}/> {uploadOpen ? "Close upload" : "Upload document"}
        </button>
        <button type="button" className="hotel-upload-trigger" disabled={busy} onClick={() => void downloadAll()}>
          <Download size={16}/> {bulkProgress || "Download all as ZIP"}
        </button>
        </div>
        <p className="hotel-archive-note">The ZIP includes every ID document and a guest/room manifest, regardless of the current search. It contains sensitive information. Store it securely.</p>
        {uploadOpen && <StaffDocumentUpload client={client} onDone={() => {
          setUploadOpen(false); setRevision(value => value + 1); setMessage("ID saved.");
        }} onCancel={() => setUploadOpen(false)}/>}
        <HotelDocumentIndex client={client} revision={revision} busy={busy} onDownload={download} onRemove={remove}
          onChanged={() => setRevision(value => value + 1)} />
        </>}
      </>}
    </>}
    {message && <p className="form-status" role="status">{message}</p>}
    </div>
  </section>;
}
