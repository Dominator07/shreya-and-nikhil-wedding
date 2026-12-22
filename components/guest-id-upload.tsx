"use client";

import { createGuestUploadClient } from "@/lib/supabase/guest-upload";
import type { SupabaseClient } from "@supabase/supabase-js";

export function RsvpIdField({ name, onChange, version }: { name: string; onChange: (file: File | null) => void; version: number }) {
  return <label className="field rsvp-id-field"><span>ID for {name} <small>Optional</small></span>
    <input key={version} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" onChange={(event) => onChange(event.target.files?.[0] ?? null)}/>
    <small className="field-hint">Strongly recommended for smoother check-in. Aadhaar, PAN, driving licence or passport · JPG, PNG, WebP or PDF up to 5 MB.</small>
  </label>;
}

async function retryOldUploadCleanup(client: SupabaseClient) {
  try {
    const { data, error } = await client.rpc("my_pending_id_cleanup");
    if (error || !Array.isArray(data) || !data.length) return;
    const paths = data as string[];
    const removed = await client.storage.from("guest-id-proofs").remove(paths);
    if (!removed.error) await client.rpc("confirm_my_id_cleanup", { p_paths: paths });
  } catch {
    // The database keeps the cleanup queue for the next upload attempt.
  }
}

async function uploadDocument(file: File, register: (client: SupabaseClient, path: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
  const inferred: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };
  const contentType = file.type || inferred[file.name.split(".").pop()?.toLowerCase() ?? ""];
  const extension = types[contentType];
  if (!extension || !file.size || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPG, PNG, WebP or PDF up to 5 MB.");
  const client = createGuestUploadClient();
  if (!client) throw new Error("ID upload is not connected.");
  let { data: { session }, error } = await client.auth.getSession();
  if (error) throw new Error("Couldn’t start the ID upload session.");
  if (!session) {
    const result = await client.auth.signInAnonymously();
    if (result.error || !result.data.session) throw new Error("Couldn’t start the ID upload session.");
    session = result.data.session;
  }
  await retryOldUploadCleanup(client);
  const path = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
  const uploaded = await client.storage.from("guest-id-proofs").upload(path, file, { contentType, upsert: false });
  if (uploaded.error) throw new Error("Couldn’t upload the ID file.");
  const registered = await register(client, path);
  if (registered.error) {
    await client.storage.from("guest-id-proofs").remove([path]);
    if (registered.error.message.includes("An attending RSVP is required")) {
      throw new Error("The document service still requires an RSVP. The organisers need to apply the latest Supabase migration before uploads can be saved.");
    }
    if (registered.error.message.includes("Guest not found")) {
      throw new Error("This guest could not be found in the master list. Check their name and try again.");
    }
    throw new Error("Couldn’t register the ID file.");
  }
  await retryOldUploadCleanup(client);
  const data = registered.data;
  return data && typeof data === "object" && "id" in data ? data.id : data;
}

export function uploadPrearrivalDocument(file: File, first: string, last: string) {
  return uploadDocument(file, (client, path) => client.rpc("replace_my_prearrival_document", {
    p_first_name: first.trim(), p_last_name: last.trim(), p_path: path,
  }));
}

export function uploadHelperDocument(file: File, token: string, guestId: string) {
  return uploadDocument(file, (client, path) => client.rpc("replace_my_helper_document", {
    p_token: token, p_guest_id: guestId, p_path: path,
  }));
}
