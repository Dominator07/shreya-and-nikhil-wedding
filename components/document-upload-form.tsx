"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FileUp, LoaderCircle, Plus, X } from "lucide-react";
import { readVerifiedGuest } from "@/lib/guest-session";
import { createGuestUploadClient } from "@/lib/supabase/guest-upload";
import { RsvpIdField, uploadPrearrivalDocument } from "@/components/guest-id-upload";

type Receipt = { id: string; guest_name: string; created_at: string };
const RECEIPTS_KEY = "wedding-prearrival-receipts";

function localReceipts(): Receipt[] {
  try { return JSON.parse(window.localStorage.getItem(RECEIPTS_KEY) || "[]") as Receipt[]; }
  catch { return []; }
}

function DocumentRow({ initialName, another, onRemove, onUploaded }: {
  initialName: { first: string; last: string }; another: boolean; onRemove: () => void; onUploaded: (receipt: Receipt) => void;
}) {
  const [first, setFirst] = useState(initialName.first);
  const [last, setLast] = useState(initialName.last);
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !first.trim() || busy) return;
    setBusy(true); setStatus(null);
    try {
      const id = await uploadPrearrivalDocument(file, first, last);
      onUploaded({ id: String(id ?? crypto.randomUUID()), guest_name: [first.trim(), last.trim()].filter(Boolean).join(" "), created_at: new Date().toISOString() });
      setStatus({ ok: true, message: `Document sent to the hotel for ${[first.trim(), last.trim()].filter(Boolean).join(" ")}.` });
      setFile(null); setVersion((value) => value + 1);
    } catch (error) {
      setStatus({ ok: false, message: error instanceof Error ? error.message : "Upload failed. Please try again." });
    } finally { setBusy(false); }
  }

  return <form className="rsvp-party-person" onSubmit={submit} inert={busy}>
    <div className="rsvp-party-heading"><strong>{another ? "Additional guest" : "Your details"}</strong>
      {another && <button type="button" onClick={onRemove} aria-label="Remove guest form"><X size={15}/> Remove</button>}
    </div>
    <div className="rsvp-party-names">
      <label className="field"><span>First name</span><input required maxLength={80} value={first} onChange={(e) => { setFirst(e.target.value); setStatus(null); }} autoComplete="off"/></label>
      <label className="field"><span>Last name</span><input maxLength={80} value={last} onChange={(e) => { setLast(e.target.value); setStatus(null); }} autoComplete="off"/></label>
    </div>
    <RsvpIdField name="check-in" version={version} onChange={(value) => { setFile(value); setStatus(null); }}/>
    <button className="submit-rsvp" type="submit" disabled={!file || !first.trim() || busy}>
      {busy ? <><LoaderCircle size={16} className="spin"/> Uploading…</> : <><FileUp size={16}/> Upload document</>}
    </button>
    {status && <p className={`form-status ${status.ok ? "success" : ""}`} role="status">{status.message}</p>}
  </form>;
}

export function DocumentUploadForm() {
  const [initialName, setInitialName] = useState({ first: "", last: "" });
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState([0]);
  const [nextId, setNextId] = useState(1);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [historyNote, setHistoryNote] = useState("");
  useEffect(() => {
    const guest = readVerifiedGuest();
    if (guest) setInitialName({ first: guest.first_name, last: guest.last_name });
    setReady(true);
    setReceipts(localReceipts());
    const client = createGuestUploadClient();
    if (!client) return;
    let active = true;
    void client.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const result = await client.rpc("my_prearrival_document_history");
      if (!active) return;
      if (result.error) {
        setHistoryNote("Showing upload receipts saved on this browser.");
      } else {
        setReceipts((result.data ?? []) as Receipt[]);
      }
    });
    return () => { active = false; };
  }, []);

  function remember(receipt: Receipt) {
    setReceipts(current => {
      const next = [receipt, ...current.filter(item => item.id !== receipt.id)];
      try { window.localStorage.setItem(RECEIPTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  return <div className="rsvp-form-wrap">
    {ready && <div className="rsvp-form document-upload-rows">
      <p className="field-hint">Enter the name for each document. Only upload documents you have permission to share. The hotel will review them before check-in.</p>
      {rows.map((id) => <DocumentRow key={id} initialName={id === 0 ? initialName : { first: "", last: "" }} another={id !== 0}
        onUploaded={remember} onRemove={() => setRows((current) => current.filter((row) => row !== id))}/>)}
      {receipts.length > 0 && <section className="upload-receipts" aria-label="Previous uploads">
        <h3>Documents already uploaded</h3>
        <p>Uploads from this browser’s guest session are listed here.</p>
        <ul>{receipts.map(receipt => <li key={receipt.id}><strong>{receipt.guest_name}</strong> · Uploaded {new Date(receipt.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</li>)}</ul>
        {historyNote && <small>{historyNote}</small>}
      </section>}
      <button type="button" className="rsvp-add-guest" onClick={() => { setRows((current) => [...current, nextId]); setNextId((value) => value + 1); }}><Plus size={16}/> Add another guest</button>
    </div>}
  </div>;
}
