"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import { Download, LoaderCircle, LogOut, Send, Sparkles, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AmenityManager } from "@/components/amenity-manager";
import { AccommodationReleaseControl } from "@/components/accommodation-release-control";
import { StoryInstagramVisibilityControl } from "@/components/story-instagram-visibility-control";

const ADMIN_EMAIL = "mgyanchandani@gmail.com";
type RSVP = { id: string; display_name: string; master_whatsapp_number: string | null; rsvp_whatsapp_number: string | null; rsvp_attending: boolean | null; rsvp_guest_names: string[]; rsvp_submitted_at: string | null };
type Post = { id: string; display_name: string; relationship: string; message: string; message_kind: string; created_at: string };
type Update = { id: string; message: string; created_at: string };

function localTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function AdminDashboard() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [rsvps, setRsvps] = useState<RSVP[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [updates, setUpdates] = useState<Update[]>([]);
  const [updateDraft, setUpdateDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  const loadDashboard = useCallback(async () => {
    if (!supabase || !session) return;
    setBusy(true);
    setMessage("");
    const [rsvpResult, postResult, updateResult] = await Promise.all([
      supabase.from("guest_list").select("id, display_name, master_whatsapp_number, rsvp_whatsapp_number, rsvp_attending, rsvp_guest_names, rsvp_submitted_at").order("display_name", { ascending: true }),
      supabase.from("chat_messages").select("id, display_name, relationship, message, message_kind, created_at").order("created_at", { ascending: false }).limit(200),
      supabase.from("live_updates").select("id, message, created_at").order("created_at", { ascending: false }),
    ]);
    setBusy(false);
    if (rsvpResult.error || postResult.error || updateResult.error) {
      setAccessDenied(true);
      setMessage("Your account is signed in, but does not have admin access. Ask the project owner to confirm the admin email and run the admin access migration in Supabase.");
      return;
    }
    setAccessDenied(false);
    setRsvps((rsvpResult.data ?? []) as RSVP[]);
    setPosts((postResult.data ?? []) as Post[]);
    setUpdates((updateResult.data ?? []) as Update[]);
  }, [supabase, session]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (cleanedEmail !== ADMIN_EMAIL) {
      setMessage("That email address isn’t on the organiser access list.");
      return;
    }
    if (!supabase) {
      setMessage("Supabase isn’t connected to this page. Check the Supabase URL and publishable key in the local environment.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanedEmail,
      options: { emailRedirectTo: `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/admin/` },
    });
    setBusy(false);
    if (error) setMessage("We couldn’t send the sign-in link. Check the Supabase Auth URL configuration and try again.");
    else setMagicLinkSent(true);
  }

  async function publishUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || updateDraft.trim().length < 2) return;
    setBusy(true);
    const { error } = await supabase.from("live_updates").insert({ message: updateDraft.trim() });
    setBusy(false);
    if (error) setMessage("Couldn’t publish the update. Confirm admin access is enabled in Supabase.");
    else { setUpdateDraft(""); setMessage("Update posted for guests."); await loadDashboard(); }
  }

  async function featurePledge(post: Post) {
    if (!supabase || post.message_kind !== "pledge") return;
    const featuredMessage = `Check this out — ${post.display_name} has pledged: “${post.message}”`;
    setBusy(true);
    const { error } = await supabase.from("live_updates").insert({ message: featuredMessage });
    setBusy(false);
    if (error) setMessage("Couldn’t feature that pledge. Confirm admin access is enabled in Supabase.");
    else { setMessage("Pledge featured on the guest Updates page."); await loadDashboard(); }
  }

  async function deleteRow(table: "chat_messages" | "live_updates", id: string) {
    if (!supabase) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) setMessage("Couldn’t remove that item. Confirm admin access is enabled in Supabase.");
    else await loadDashboard();
  }

  async function clearUpdates() {
    if (!supabase || !window.confirm("Reset the guest Updates page? This permanently deletes its direct notes and removes featured amenity cards from Updates. Amenities will remain on the Guest Guide.")) return;
    setBusy(true);
    const amenityResult = await supabase.from("guest_amenities")
      .update({ show_in_updates: false, updated_at: new Date().toISOString() }).eq("show_in_updates", true);
    const updatesResult = await supabase.from("live_updates").delete().gte("created_at", "1970-01-01T00:00:00.000Z");
    setBusy(false);
    if (amenityResult.error || updatesResult.error) {
      setMessage("The Updates page may only be partly cleared. Refresh and try again after confirming admin access.");
    } else {
      await loadDashboard();
      setMessage("The guest Updates page is clear. Amenities remain in the Guest Guide.");
    }
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setAccessDenied(false);
    setMessage("");
  }

  function downloadCsv() {
    const rows = [["Guest", "WhatsApp", "Attending", "Guest names", "Submitted"], ...rsvps.map((r) => [r.display_name, r.rsvp_whatsapp_number ?? r.master_whatsapp_number ?? "", r.rsvp_attending === null ? "No reply" : r.rsvp_attending ? "Yes" : "No", r.rsvp_guest_names.join("; "), r.rsvp_submitted_at ? localTime(r.rsvp_submitted_at) : ""])];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "shreya-nikhil-rsvps.csv"; link.click(); URL.revokeObjectURL(url);
  }

  if (!session) return <section className="admin-card admin-signin">
    <span className="admin-mark">✳</span><h2>Organiser sign in</h2>
    {magicLinkSent ? <p className="admin-muted">A sign-in link is on its way to <strong>{email}</strong>. Open it on this device to access the dashboard.</p> : <form onSubmit={requestLink}>
      <label className="admin-field">Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email" /></label>
      <button className="admin-button" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17}/> : <Send size={16}/>} Email me a sign-in link</button>
    </form>}
    {message && <p className="admin-status" role="status">{message}</p>}
    <p className="admin-muted">Only the organiser email can sign in. Guest RSVPs and controls are also protected by Supabase database rules.</p>
  </section>;

  return <div className="admin-dashboard">
    <div className="admin-toolbar"><p>Signed in as <strong>{session.user.email}</strong></p><button className="admin-secondary" onClick={signOut}><LogOut size={15}/> Sign out</button></div>
    {message && <p className="admin-status" role="status">{message}</p>}
    {accessDenied ? <section className="admin-card"><h2>Admin access isn’t enabled yet</h2><p className="admin-muted">The login worked, but Supabase blocked the admin queries. Run the latest SQL migration in your project, then refresh this page.</p></section> : <>
      <section className="admin-card"><div className="admin-section-heading"><div><p className="eyebrow">Updates page · direct note</p><h2>A note from us</h2></div><button className="admin-secondary admin-danger-action" type="button" onClick={() => void clearUpdates()} disabled={busy}><Trash2 size={15}/> Reset guest Updates</button></div><form className="admin-update-form" onSubmit={publishUpdate}><textarea value={updateDraft} onChange={(e) => setUpdateDraft(e.target.value)} maxLength={2000} placeholder="Share a timing change or useful note…" required/><button className="admin-button" type="submit" disabled={busy || updateDraft.trim().length < 2}><Send size={16}/> Publish update</button></form><div className="admin-list">{updates.map((item) => <article className="admin-list-row" key={item.id}><div><time>{localTime(item.created_at)}</time><p>{item.message}</p></div><button className="admin-icon-button" aria-label="Delete update" onClick={() => void deleteRow("live_updates", item.id)}><Trash2 size={16}/></button></article>)}{!updates.length && <p className="admin-muted">No live updates have been posted.</p>}</div></section>
      <AmenityManager />
      <AccommodationReleaseControl />
      <StoryInstagramVisibilityControl />
      <section className="admin-card"><div className="admin-section-heading"><div><p className="eyebrow">Guest conversation</p><h2>Pledges & chat <small>{posts.length} recent posts</small></h2><p className="admin-muted">Feature a thoughtful or funny pledge in Updates for everyone to see.</p></div></div><div className="admin-list">{posts.map((post) => <article className="admin-list-row" key={post.id}><div><strong>{post.display_name}</strong><span className="admin-post-meta">{post.relationship} · {post.message_kind} · {localTime(post.created_at)}</span><p>{post.message}</p></div><div className="admin-row-actions">{post.message_kind === "pledge" && <button className="admin-secondary admin-feature-pledge" type="button" disabled={busy} onClick={() => void featurePledge(post)}><Sparkles size={14}/> Feature in Updates</button>}<button className="admin-icon-button" aria-label={`Delete post by ${post.display_name}`} onClick={() => void deleteRow("chat_messages", post.id)}><Trash2 size={16}/></button></div></article>)}{!posts.length && <p className="admin-muted">No guest posts yet.</p>}</div></section>
      <section className="admin-card"><div className="admin-section-heading"><div><p className="eyebrow">Guest responses</p><h2>Guest list & RSVPs <small>{rsvps.filter((r) => r.rsvp_attending !== null).length} replies · {rsvps.filter((r) => r.rsvp_attending === true).length} attending · {rsvps.filter((r) => r.rsvp_attending === null).length} awaiting</small></h2></div><button className="admin-secondary" onClick={downloadCsv} disabled={!rsvps.length}><Download size={15}/> Download CSV</button></div>
        {busy && !rsvps.length ? <p className="admin-muted">Loading guest list…</p> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Guest</th><th>WhatsApp</th><th>Attending</th><th>Guests</th><th>Submitted</th></tr></thead><tbody>{rsvps.map((rsvp) => <tr key={rsvp.id}><td>{rsvp.display_name}</td><td>{(rsvp.rsvp_whatsapp_number ?? rsvp.master_whatsapp_number) ? <a href={`https://wa.me/${(rsvp.rsvp_whatsapp_number ?? rsvp.master_whatsapp_number)!.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">{rsvp.rsvp_whatsapp_number ?? rsvp.master_whatsapp_number}</a> : "—"}</td><td>{rsvp.rsvp_attending === null ? "Awaiting reply" : rsvp.rsvp_attending ? "Yes" : "No"}</td><td>{rsvp.rsvp_guest_names.length ? rsvp.rsvp_guest_names.join(", ") : "—"}</td><td>{rsvp.rsvp_submitted_at ? localTime(rsvp.rsvp_submitted_at) : "—"}</td></tr>)}</tbody></table>{!rsvps.length && <p className="admin-muted">The guest list is empty.</p>}</div>}
      </section>
    </>}
  </div>;
}
