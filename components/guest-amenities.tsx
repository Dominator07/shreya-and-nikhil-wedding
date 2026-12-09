"use client";

import { useEffect, useState } from "react";
import { Clock3, Coffee, MapPin, Sparkles, Utensils, Waves } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatTiming } from "@/lib/format-timing";

type Amenity = { id: string; name: string; location: string; timing: string; note: string | null; sort_order: number };

function AmenityIcon({ name }: { name: string }) {
  const normalized = name.toLocaleLowerCase();
  if (normalized.includes("pool")) return <Waves size={19} aria-hidden="true"/>;
  if (normalized.includes("tea")) return <Coffee size={19} aria-hidden="true"/>;
  if (normalized.includes("meal") || normalized.includes("breakfast") || normalized.includes("lunch") || normalized.includes("snack")) return <Utensils size={19} aria-hidden="true"/>;
  if (normalized.includes("makeup")) return <Sparkles size={19} aria-hidden="true"/>;
  return <Clock3 size={19} aria-hidden="true"/>;
}

export function GuestAmenities() {
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "setup" | "error">("loading");

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) { setStatus("setup"); return; }
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from("guest_amenities")
        .select("id, name, location, timing, note, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });
      if (!active) return;
      if (error) { setStatus("error"); return; }
      setAmenities((data ?? []) as Amenity[]);
      setStatus("ready");
    };
    void load();
    const channel = supabase.channel("guest-guide-amenities")
      .on("postgres_changes", { event: "*", schema: "public", table: "guest_amenities" }, () => void load())
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, []);

  return <section className="guest-amenities" aria-labelledby="amenities-title">
    <header className="guest-amenities-heading"><div><p className="eyebrow">For your comfort between celebrations</p><h2 id="amenities-title">A few useful<br/><em>little things.</em></h2></div><p>Helpful details for making yourself at home between celebrations.</p></header>
    {status === "loading" && <p className="amenities-status">Loading guest facilities…</p>}
    {status === "setup" && <p className="amenities-status">Helpful guest details will be available here.</p>}
    {status === "error" && <p className="amenities-status">We couldn’t load the guest facilities just now. Please check again shortly.</p>}
    {status === "ready" && amenities.length === 0 && <p className="amenities-status">Details about the celebrations and your time at Grape County will be shared here closer to the event.</p>}
    {amenities.length > 0 && <div className="amenity-grid">{amenities.map((amenity) => <article className="amenity-card" key={amenity.id}>
      <span className="amenity-icon"><AmenityIcon name={amenity.name}/></span>
      <div>{amenity.note && <p className="amenity-note">{amenity.note}</p>}<h3>{amenity.name}</h3><p className="amenity-detail"><MapPin size={14}/>{amenity.location}</p><p className="amenity-detail"><Clock3 size={14}/>{formatTiming(amenity.timing)}</p></div>
    </article>)}</div>}
  </section>;
}
