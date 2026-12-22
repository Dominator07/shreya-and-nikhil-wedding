import type { SupabaseClient } from "@supabase/supabase-js";

type HotelProof = {
  id: string;
  guest_name: string;
  room_number: string | null;
  object_path: string;
  display_filename: string;
  created_at: string;
};

function safeFilename(name: string) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "_") || "document";
}

function csvCell(value: string) {
  // Prevent spreadsheet applications interpreting guest-provided names as formulas.
  const safe = /^[=+@\-\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Fetch all authorised documents, including those outside the current search. */
export async function downloadHotelArchive(
  client: SupabaseClient,
  progress: (label: string) => void,
): Promise<Blob | null> {
  const proofs: HotelProof[] = [];
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    progress("Finding documents…");
    const { data, error } = await client.rpc("hotel_id_review_list").order("id").range(start, start + pageSize - 1);
    if (error) throw new Error("Couldn’t retrieve the document list. Please sign in again.");
    const page = (data ?? []) as HotelProof[];
    proofs.push(...page);
    if (page.length < pageSize) break;
  }
  if (!proofs.length) return null;

  const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
  const chunks: ArrayBuffer[] = [];
  let zipError: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) { zipError = error; return; }
    chunks.push(chunk.slice().buffer as ArrayBuffer);
  });
  const used = new Set<string>(["manifest.csv"]);
  const manifest = [["File", "Guest", "Room", "Uploaded"]];

  for (let index = 0; index < proofs.length; index++) {
    const proof = proofs[index];
    progress(`Downloading ${index + 1} of ${proofs.length}…`);
    const { data, error } = await client.storage.from("guest-id-proofs").download(proof.object_path);
    if (error || !data) throw new Error("A document couldn’t be downloaded. No incomplete ZIP was saved. Please retry.");
    const base = safeFilename(proof.display_filename);
    let filename = base;
    let suffix = 2;
    const dot = base.lastIndexOf(".");
    while (used.has(filename.toLowerCase())) {
      filename = dot > 0 ? `${base.slice(0, dot)}-${suffix++}${base.slice(dot)}` : `${base}-${suffix++}`;
    }
    used.add(filename.toLowerCase());
    const entry = new ZipPassThrough(filename);
    zip.add(entry);
    entry.push(new Uint8Array(await data.arrayBuffer()), true);
    if (zipError) throw zipError;
    manifest.push([filename, proof.guest_name, proof.room_number ?? "", proof.created_at]);
  }
  const manifestEntry = new ZipPassThrough("manifest.csv");
  zip.add(manifestEntry);
  manifestEntry.push(strToU8(manifest.map((row) => row.map(csvCell).join(",")).join("\r\n")), true);
  zip.end();
  if (zipError) throw zipError;
  return new Blob(chunks, { type: "application/zip" });
}
