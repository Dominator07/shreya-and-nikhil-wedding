export const VERIFIED_GUEST_KEY = "nikhil-shreya-verified-guest";
export const CHAT_NAME_KEY = "nikhil-shreya-chat-display-name";

export type VerifiedGuest = {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string;
};

export function readVerifiedGuest(): VerifiedGuest | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(VERIFIED_GUEST_KEY);
    if (!value) return null;
    const guest = JSON.parse(value) as Partial<VerifiedGuest>;
    if (!guest.id || !guest.first_name || typeof guest.last_name !== "string" || !guest.display_name) return null;
    return guest as VerifiedGuest;
  } catch {
    return null;
  }
}
