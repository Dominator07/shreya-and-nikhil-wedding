"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { portalEmail, PORTAL_IDENTITIES } from "@/lib/portal-auth";

export function PortalSignIn({ client, portal }: { client: SupabaseClient | null; portal: "admin" | "hotel" }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = portalEmail(username, portal);
    if (!client) { setError("Supabase is not connected."); return; }
    if (!email) { setError("Incorrect username or password."); return; }
    setBusy(true); setError("");
    try {
      const { error: signInError } = await client.auth.signInWithPassword({ email, password });
      if (signInError) setError("Incorrect login details, or the portal account has not been set up yet.");
      else setPassword("");
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally { setBusy(false); }
  }
  return <section className="admin-card admin-signin">
    <span className="admin-mark">✳</span><h2>{portal === "admin" ? "Organiser sign in" : "Hotel staff sign in"}</h2>
    <form onSubmit={signIn}>
      <label className="admin-field">{portal === "admin" ? "Email address" : "Username"}<input type={portal === "admin" ? "email" : "text"} autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
        placeholder={PORTAL_IDENTITIES[portal].username} required/></label>
      <label className="admin-field">Password<input type="password" autoComplete="current-password" value={password}
        onChange={(e) => setPassword(e.target.value)} required/></label>
      <button className="admin-button" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
    {error && <p className="admin-status" role="alert">{error}</p>}
  </section>;
}
