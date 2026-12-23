import type { SupabaseClient } from "@supabase/supabase-js";

// Storage files must be removed through the Storage API, not SQL.
// Failed removals stay queued for the next upload or hotel portal refresh.
export async function cleanupSupersededIds(client: SupabaseClient, hotel = false) {
  try {
    const { data, error } = await client.rpc(hotel ? "hotel_pending_id_cleanup" : "my_pending_id_cleanup");
    if (error || !Array.isArray(data)) return;
    const paths = data.filter((path): path is string => typeof path === "string");
    for (let start = 0; start < paths.length; start += 100) {
      const batch = paths.slice(start, start + 100);
      const removed = await client.storage.from("guest-id-proofs").remove(batch);
      if (!removed.error) {
        await client.rpc(hotel ? "hotel_confirm_id_cleanup" : "confirm_my_id_cleanup", { p_paths: batch });
      }
    }
  } catch {
    // Leave the queue intact for the next automatic attempt.
  }
}
