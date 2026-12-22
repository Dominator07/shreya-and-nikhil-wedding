export type AccommodationType = "villa" | "sky_room" | "condo_room";
export type StoredAccommodationType = AccommodationType | "main_hotel";

export const accommodationLabels: Record<StoredAccommodationType, string> = {
  villa: "Villa", sky_room: "Sky Room", condo_room: "Condo Room",
  main_hotel: "Room type pending",
};

export function accommodationDisplay(type: StoredAccommodationType | null, name: string | null, number: string | null) {
  if (!type) return "Not allocated";
  if (type === "main_hotel") return number ? `Room ${number} · Type pending` : "Room type pending";
  if (type === "villa") {
    const villa = number || name || "";
    return /^villa\b|\bvilla$/i.test(villa) ? villa : villa ? `Villa ${villa}` : "Villa";
  }
  return `${accommodationLabels[type]}${number ? ` · Room ${number}` : ""}`;
}
