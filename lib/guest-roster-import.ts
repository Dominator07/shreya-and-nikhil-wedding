import { parseGuestSide, type GuestSide } from "./guest-side.ts";
import type { StoredAccommodationType } from "./accommodation";
export type GuestImportRow = {
  guest_side?: GuestSide | null;
  member_id?: string;
  source_name?: string;
  first_name: string;
  last_name: string;
  whatsapp: string | null;
  property_type: StoredAccommodationType | null;
  property_name: string | null;
  room_number: string | null;
};
export type PreviewRow = { line: number; name: string; data: GuestImportRow; errors: string[] };

function csvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const text = input.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === ",") { row.push(cell); cell = ""; }
    else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("The CSV has an unclosed quotation mark.");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const key = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const cellText = (value: unknown) => value == null ? "" : String(value).trim();
const aliases = {
  side: ["guestside", "side", "weddingside"],
  member: ["rsvpmemberid"],
  name: ["guestname", "guestfullname", "fullname", "name", "guest"],
  first: ["firstname", "first"],
  last: ["lastname", "surname", "last"],
  phone: ["whatsappnumber", "whatsappno", "whatsapp", "mobilenumber", "mobileno", "mobile", "phonenumber", "phoneno", "phone", "contactnumber"],
  type: ["accommodationtype", "accommodation", "accomodationtype", "accomodation", "propertytype", "stay"],
  property: ["villanumber", "villano", "villaname", "propertyname", "location", "accommodationname"],
  room: ["roomnumber", "roomno", "room", "roomnum"],
};

export async function readGuestRoster(file: File): Promise<PreviewRow[]> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Please use a file under 10 MB.");
  let rows: unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    rows = await readSheet(file);
  } else if (/\.csv$/i.test(file.name)) rows = csvRows(await file.text());
  else throw new Error("Choose an .xlsx or .csv file.");
  const headerIndex = rows.findIndex((row) => row.some((cell) => aliases.name.includes(key(cell)) || aliases.first.includes(key(cell))));
  if (headerIndex < 0) throw new Error("Couldn’t find a Guest Name or First Name header.");
  const headers = rows[headerIndex].map(key);
  const column = (names: string[]) => headers.findIndex((header) => names.includes(header));
  const cols = Object.fromEntries(Object.entries(aliases).map(([k, v]) => [k, column(v)])) as Record<keyof typeof aliases, number>;
  if (cols.type < 0 || cols.room < 0 || cols.phone < 0) throw new Error("Include WhatsApp Number, Accommodation Type and Room Number columns.");
  const seen = new Map<string, PreviewRow>();
  const result: PreviewRow[] = [];
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some((value) => cellText(value))) continue;
    if (result.length >= 5000) throw new Error("Please import no more than 5,000 guests at a time.");
    const get = (col: keyof typeof aliases) => cols[col] < 0 ? "" : cellText(row[cols[col]]);
    const name = get("name") || [get("first"), get("last")].filter(Boolean).join(" ");
    const parts = name.split(/\s+/).filter(Boolean);
    const first = get("first") || parts[0] || "";
    const last = get("last") || (parts.length > 1 ? parts[parts.length - 1] : "");
    const errors: string[] = [];
    if (!first || first.length > 80 || last.length > 80 || /\s/.test(first) || /\s/.test(last)) errors.push("Use a single first and last name");
    const phone = get("phone").replace(/^'(?=\+?\d)/, "");
    if (phone && (!/^[+0-9() -]+$/.test(phone) || !/^[0-9]{7,18}$/.test(phone.replace(/\D/g, "")) || phone.length > 24)) errors.push("Invalid WhatsApp number");
    const type = get("type"), property = get("property"), room = get("room");
    const hotel = /^(room type pending|(main\s*)?(hotel(\s*(premise|premises))?|premise|premises))$/i.test(type);
    const sky = /^sky\s*room$/i.test(type), condo = /^condo\s*room$/i.test(type);
    const villa = !hotel && !sky && !condo && (/villa/i.test(type) || Boolean(property));
    const villaName = property || type.replace(/^villa\s*(?:(?:number|no\.?)\s*)?[:–#-]?\s*/i, "");
    const number = villa ? room || villaName : room;
    if ((hotel || sky || condo) && !room) errors.push("Room number is missing");
    if (villa && (!number || /^villa$/i.test(number))) errors.push("Enter the villa number");
    if (type && !hotel && !sky && !condo && !villa) errors.push("Use Villa, Sky Room or Condo Room");
    if (!type && (room || property)) errors.push("Accommodation type is missing");
    if (number.length > (villa ? 120 : 20)) errors.push("Accommodation details are too long");
    const sideText = get("side"), side = parseGuestSide(sideText);
    if (sideText && !side) errors.push("Guest Side must be Bride, Groom or Artist");
    const memberId = get("member");
    if (memberId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(memberId)) errors.push("Invalid RSVP member ID");
    const data: GuestImportRow = { ...(cols.side >= 0 ? { guest_side: side } : {}), ...(memberId ? { member_id: memberId, source_name: name } : {}), first_name: first, last_name: last, whatsapp: phone || null,
      property_type: hotel ? "main_hotel" : sky ? "sky_room" : condo ? "condo_room" : villa ? "villa" : null,
      property_name: hotel ? "Room type pending" : sky ? "Sky Room" : condo ? "Condo Room" : villa ? "Villa" : null,
      room_number: hotel || sky || condo || villa ? number : null };
    const item = { line: i + 1, name: [first, last].filter(Boolean).join(" "), data, errors };
    const id = memberId ? "member:" + memberId.toLowerCase() : (first + "\u0000" + last).toLowerCase();
    const previous = seen.get(id);
    if (previous) { previous.errors.push("Duplicate name in file"); errors.push("Duplicate name in file"); }
    else seen.set(id, item);
    result.push(item);
  }
  if (!result.length) throw new Error("The file has no guest rows.");
  return result;
}
