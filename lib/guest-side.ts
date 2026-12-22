export type GuestSide = "bride" | "groom" | "artist";
export const guestSideLabels: Record<GuestSide, string> = { bride: "Bride", groom: "Groom", artist: "Artist" };
export function parseGuestSide(value: string): GuestSide | null {
  const normalized = value.trim().toLowerCase();
  return normalized === "bride" || normalized === "groom" || normalized === "artist" ? normalized : null;
}
