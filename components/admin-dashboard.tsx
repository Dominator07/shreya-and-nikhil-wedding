"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { LogOut, MessageCircle, Send, Sparkles, Trash2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { StaffDocumentUpload } from "@/components/staff-document-upload";
import { HelperLinkControl } from "@/components/helper-link-control";
import { AmenityManager } from "@/components/amenity-manager";
import { GuestMasterManager } from "@/components/guest-master-manager";
import { PortalSignIn } from "@/components/portal-sign-in";
import { AccommodationReleaseControl } from "@/components/accommodation-release-control";
import { StoryInstagramVisibilityControl } from "@/components/story-instagram-visibility-control";
import { prepareWhatsAppShare, whatsappShareUrl } from "@/lib/whatsapp-share";

type Post = { id: string; display_name: string; relationship: string; message: string; message_kind: string; created_at: string };
type Update = { id: string; message: string; created_at: string };

function localTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function AdminDashboard({ tab = "master" }: { tab?: "master" | "updates" }) {
  const [session, setSession] = useState<Session | null>(null);
  const [adminAllowed, setAdminAllowed] = useState<boolean | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [updates, setUpdates] = useState<Update[]>([]);
  const [updateDraft, setUpdateDraft] = useState("");
  const [shareText, setShareText] = useState("");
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

  useEffect(() => {
    setAdminAllowed(null);
    if (!supabase || !session) return;
    let active = true;
    void supabase.rpc("is_wedding_admin").then(({ data, error }) => {
      if (active) setAdminAllowed(!error && data === true);
    });
    return () => { active = false; };
  }, [supabase, session]);

  const loadDashboard = useCallback(async () => {
    if (!supabase || !session || !adminAllowed) return;
    setBusy(true);
    setMessage("");
    const [postResult, updateResult] = await Promise.all([
      supabase.from("chat_messages").select("id, display_name, relationship, message, message_kind, created_at").order("created_at", { ascending: false }).limit(200),
      supabase.from("live_updates").select("id, message, created_at").order("created_at", { ascending: false }),
    ]);
    setBusy(false);
    if (postResult.error || updateResult.error) {
      setAccessDenied(true);
      setMessage("Your account is signed in, but does not have admin access. Ask the project owner to confirm the admin email and run the admin access migration in Supabase.");
      return;
    }
    setAccessDenied(false);
    setPosts((postResult.data ?? []) as Post[]);
    setUpdates((updateResult.data ?? []) as Update[]);
  }, [supabase, session, adminAllowed]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  async function publishUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || updateDraft.trim().length < 2) return;
    const text = updateDraft.trim();
    const share = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "share" ? prepareWhatsAppShare() : null;
    setBusy(true);
    const { error } = await supabase.from("live_updates").insert({ message: text });
    setBusy(false);
    if (error) { share?.close(); setMessage("Couldn’t publish the update. Confirm admin access is enabled in Supabase."); }
    else {
      if (share) { setShareText(text); share.open(text); }
      setUpdateDraft(""); await loadDashboard(); setMessage("Update posted for guests.");
    }
  }

  async function featurePost(post: Post, shareOnWhatsApp = false) {
    if (!supabase) return;
    const featuredMessage = post.message_kind === "pledge"
      ? `Check this out — ${post.display_name} has pledged: “${post.message}”`
      : `A note from ${post.display_name}: “${post.message}”`;
    const share = shareOnWhatsApp ? prepareWhatsAppShare() : null;
    setBusy(true);
    const { error } = await supabase.from("live_updates").insert({ message: featuredMessage });
    setBusy(false);
    if (error) { share?.close(); setMessage("Couldn’t feature that post. Confirm admin access is enabled in Supabase."); }
    else {
      if (share) { setShareText(featuredMessage); share.open(featuredMessage); }
      await loadDashboard(); setMessage("Post featured on the guest Updates page.");
    }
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

  if (!session) return <div className="hotel-portal-content"><PortalSignIn client={supabase} portal="admin"/></div>;
  if (adminAllowed === null) return <p role="status">Checking organiser access…</p>;
  if (!adminAllowed) return <section className="admin-card"><p>This account does not have organiser access.</p>
    <button className="admin-secondary" onClick={signOut}>Sign out</button></section>;

  return <>
    <header className="hotel-portal-header">
      <div className="hotel-portal-bar"><strong>Shreya & Nikhil · Admin Portal</strong><button className="hotel-signout" onClick={signOut}><LogOut size={15}/> Sign out</button></div>
      <nav className="hotel-tabs" aria-label="Admin portal sections">
        <Link href="/admin/masterlist/" aria-current={tab === "master" ? "page" : undefined}>Master List</Link>
        <Link href="/admin/updates/" aria-current={tab === "updates" ? "page" : undefined}>Updates</Link>
      </nav>
    </header>
    <div className="hotel-portal-content"><div className="admin-dashboard">
    {message && <p className="admin-status" role="status">{message}</p>}
    {shareText && <p className="admin-status">Ready to share? <a href={whatsappShareUrl(shareText)} target="_blank" rel="noreferrer">Open WhatsApp with the published message</a> <button type="button" onClick={() => setShareText("")}>Dismiss</button></p>}
    {tab === "master" ? supabase && <><HelperLinkControl client={supabase}/><details className="admin-card"><summary>Upload guest ID</summary><StaffDocumentUpload client={supabase} onDone={() => setMessage("ID saved.")}/></details><GuestMasterManager client={supabase} onImported={() => void loadDashboard()} /></> : <>
    {accessDenied ? <section className="admin-card"><h2>Admin access isn’t enabled yet</h2><p className="admin-muted">The login worked, but Supabase blocked the admin queries. Run the latest SQL migration in your project, then refresh this page.</p></section> : <>
      <section className="admin-card"><div className="admin-section-heading"><div><p className="eyebrow">Updates page · direct note</p><h2>A note from us</h2></div><button className="admin-secondary admin-danger-action" type="button" onClick={() => void clearUpdates()} disabled={busy}><Trash2 size={15}/> Reset guest Updates</button></div><form className="admin-update-form" onSubmit={publishUpdate}><textarea value={updateDraft} onChange={(e) => setUpdateDraft(e.target.value)} maxLength={2000} placeholder="Share a timing change or useful note…" required/><div className="admin-share-actions"><button className="admin-button" type="submit" disabled={busy || updateDraft.trim().length < 2}><Send size={16}/> Publish update</button><button className="admin-secondary" type="submit" value="share" disabled={busy || updateDraft.trim().length < 2}><MessageCircle size={16}/> Publish & share</button></div></form><div className="admin-list">{updates.map((item) => <article className="admin-list-row" key={item.id}><div><time>{localTime(item.created_at)}</time><p>{item.message}</p></div><a className="admin-secondary" href={whatsappShareUrl(item.message)} target="_blank" rel="noreferrer"><MessageCircle size={15}/> Share</a><button className="admin-icon-button" aria-label="Delete update" onClick={() => void deleteRow("live_updates", item.id)}><Trash2 size={16}/></button></article>)}{!updates.length && <p className="admin-muted">No live updates have been posted.</p>}</div></section>
      <AmenityManager />
      <AccommodationReleaseControl kind="own" />
      <AccommodationReleaseControl kind="search" />
      <StoryInstagramVisibilityControl />
      <section className="admin-card"><div className="admin-section-heading"><div><p className="eyebrow">Guest conversation</p><h2>Pledges & chat <small>{posts.length} recent posts</small></h2><p className="admin-muted">Feature a pledge or chat in Updates, and optionally share it on WhatsApp.</p></div></div><div className="admin-list">{posts.map((post) => <article className="admin-list-row" key={post.id}><div><strong>{post.display_name}</strong><span className="admin-post-meta">{post.relationship} · {post.message_kind} · {localTime(post.created_at)}</span><p>{post.message}</p></div><div className="admin-row-actions"><button className="admin-secondary admin-feature-pledge" type="button" disabled={busy} onClick={() => void featurePost(post)}><Sparkles size={14}/> Feature in Updates</button><button className="admin-secondary" type="button" disabled={busy} onClick={() => void featurePost(post, true)}><MessageCircle size={14}/> Feature & share</button><button className="admin-icon-button" aria-label={`Delete post by ${post.display_name}`} onClick={() => void deleteRow("chat_messages", post.id)}><Trash2 size={16}/></button></div></article>)}{!posts.length && <p className="admin-muted">No guest posts yet.</p>}</div></section>

    </>}</>}
    </div></div>
  </>;
}
