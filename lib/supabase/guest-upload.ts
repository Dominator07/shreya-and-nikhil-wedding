import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

// Keep anonymous upload sessions separate from organiser/hotel sign-ins.
export function createGuestUploadClient() {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  client = url && key ? createClient(url, key, {
    auth: { storageKey: "wedding-guest-id-upload", detectSessionInUrl: false },
  }) : null;
  return client;
}
