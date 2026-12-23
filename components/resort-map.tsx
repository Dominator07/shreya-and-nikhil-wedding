"use client";

import Image from "next/image";
import { siteAsset } from "@/lib/site-path";
import { Minus, Plus, RotateCcw, MapPin, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { readVerifiedGuest } from "@/lib/guest-session";
import { resortVillaLocation } from "@/lib/resort-villa-locations";
import { accommodationDisplay, type StoredAccommodationType } from "@/lib/accommodation";

type MapPlace = { id: string; event: string; venue: string; mapLabel: string; x: number; y: number; personal?: boolean };
type GuestStay = { property_type: StoredAccommodationType; property_name: string; room_number: string | null };

const venues: MapPlace[] = [
  { id: "forest", event: "Haldi", venue: "Forest Tent Lawn", mapLabel: "Tent Forest 201–207", x: 74.7, y: 63 },
  { id: "amphitheatre", event: "Sangeet", venue: "Amphitheatre", mapLabel: "Amphitheatre", x: 5.2, y: 70.3 },
  { id: "turf", event: "Wedding", venue: "Turf Lawn", mapLabel: "The Turf", x: 20.2, y: 75.4 },
  { id: "deck", event: "Celebratory Dinner", venue: "The Deck", mapLabel: "The Deck", x: 5.4, y: 63.1 },
];

export function ResortMap({ includeGuestStay = false }: { includeGuestStay?: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<MapPlace | null>(null);
  const [guestStay, setGuestStay] = useState<GuestStay | null>(null);
  const mapFrame = useRef<HTMLDivElement>(null);
  const mapArtwork = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!includeGuestStay) return;
    const guest = readVerifiedGuest();
    const supabase = createSupabaseBrowserClient();
    if (!guest || !supabase) return;
    const client = supabase;
    const verifiedGuest = guest;
    let active = true;
    async function loadPrivateStay() {
      const { data: setting, error: settingError } = await client.from("wedding_settings")
        .select("bool_value").eq("key", "accommodation_details_visible").maybeSingle();
      if (!active) return;
      if (settingError || setting?.bool_value !== true) {
        setGuestStay(null);
        setSelected((current) => current?.personal ? null : current);
        return;
      }
      const { data, error } = await client.rpc("get_guest_accommodation", {
        p_first_name: verifiedGuest.first_name,
        p_last_name: verifiedGuest.last_name,
      });
      if (!active || error || !Array.isArray(data)) return;
      const stay = data[0] as GuestStay | undefined;
      setGuestStay(stay?.property_type && stay?.property_name ? stay : null);
    }
    void loadPrivateStay();
    const channel = client.channel("guest-map-accommodation-release")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "wedding_settings", filter: "key=eq.accommodation_details_visible" }, () => { void loadPrivateStay(); })
      .subscribe();
    return () => { active = false; void client.removeChannel(channel); };
  }, [includeGuestStay]);

  const stayLocation = guestStay?.property_type === "villa"
    ? resortVillaLocation(guestStay.room_number || guestStay.property_name)
    : guestStay?.property_type === "sky_room" ? { x: 19, y: 63 }
    : guestStay?.property_type === "condo_room" ? { x: 32, y: 63 } : null;
  const personalPlace: MapPlace | null = guestStay && stayLocation ? {
    id: "personal-stay",
    event: "Your stay",
    venue: accommodationDisplay(guestStay.property_type, guestStay.property_name, guestStay.room_number),
    mapLabel: accommodationDisplay(guestStay.property_type, guestStay.property_name, guestStay.room_number),
    x: stayLocation.x,
    y: stayLocation.y,
    personal: true,
  } : null;
  const mapPlaces = personalPlace ? [...venues, personalPlace] : venues;

  function selectVenue(venue: MapPlace, moveMap: boolean) {
    const clearing = selected?.id === venue.id;
    setSelected(clearing ? null : venue);
    if (clearing || !moveMap) return;
    const frame = mapFrame.current;
    const artwork = mapArtwork.current;
    if (!frame || !artwork) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    frame.scrollTo({
      left: (artwork.offsetWidth * venue.x / 100) - frame.clientWidth / 2,
      top: (artwork.offsetHeight * venue.y / 100) - frame.clientHeight / 2,
      behavior: reduceMotion ? "instant" : "smooth",
    });
  }

  return <section className="resort-map-section" aria-labelledby="resort-map-title">
    <div className="map-section-heading"><div><p className="eyebrow">Find your way around</p><h2 id="resort-map-title">Grape County resort map</h2></div><a href={siteAsset("/maps/grape-county-resort-map.pdf")} target="_blank" rel="noreferrer">Open original PDF <MapPin size={16}/></a></div>
    <p className="map-section-copy">Choose a venue to find its marker, then zoom and pan around the resort grounds.</p>
    <div className="map-toolbar" aria-label="Map controls">
      <div className="map-venue-list">{mapPlaces.map((venue) => <button className={venue.personal ? "personal-map-tag" : undefined} key={venue.id} type="button" onClick={() => selectVenue(venue, true)} aria-pressed={selected?.id === venue.id}><MapPin size={15}/><span><strong>{venue.event}</strong><small>{venue.venue}</small></span></button>)}</div>
      <div className="map-zoom-controls"><button type="button" onClick={() => setZoom((value) => Math.max(1, value - 0.25))} aria-label="Zoom out" disabled={zoom <= 1}><Minus size={17}/></button><span>{Math.round(zoom * 100)}%</span><button type="button" onClick={() => setZoom((value) => Math.min(2.5, value + 0.25))} aria-label="Zoom in" disabled={zoom >= 2.5}><Plus size={17}/></button><button type="button" onClick={() => { setZoom(1); setSelected(null); }} aria-label="Reset map"><RotateCcw size={16}/></button></div>
    </div>
    {guestStay && !stayLocation && <p className="map-section-copy" role="status">Your stay is {accommodationDisplay(guestStay.property_type, guestStay.property_name, guestStay.room_number)}. Its position has not yet been identified on this map.</p>}
    <div className={`map-status${selected ? " map-status-selected" : ""}`} aria-live="polite">
      {selected ? <><MapPin size={20} aria-hidden="true"/><div><strong>{selected.event}</strong><span>{selected.venue}</span></div>
        <button type="button" onClick={() => setSelected(null)}><X size={15}/> Clear</button></> :
        <span>Select a function above or tap a map pin to highlight its venue.</span>}
    </div>
    <div ref={mapFrame} className="resort-map-frame" aria-label="Scrollable resort map. Use the venue buttons to identify event locations.">
      <div ref={mapArtwork} className="map-artwork" style={{ width: `${zoom * 100}%` }}>
        <Image src={siteAsset("/maps/grape-county-resort-map.png")} alt="Illustrated Grape County map with roads, cottages, facilities, The Deck, The Turf, Amphitheatre and Tent Forest 201–207" width={2400} height={1697} sizes="(max-width: 1100px) 100vw, 1100px" />
        <span className="map-name-patch" aria-hidden="true">The Deck</span>
        {mapPlaces.map((venue) => <button className={`map-marker${venue.personal ? " personal-map-marker" : ""}${selected?.id === venue.id ? " selected" : ""}${venue.x < 15 ? " label-edge-left" : venue.x > 85 ? " label-edge-right" : ""}`} key={venue.id} type="button" style={{ left: `${venue.x}%`, top: `${venue.y}%` }} onClick={() => setSelected((current) => current?.id === venue.id ? null : venue)} aria-label={selected?.id === venue.id ? `Clear ${venue.event} selection` : `Select ${venue.event} at ${venue.venue}`} aria-pressed={selected?.id === venue.id}><i className="map-marker-dot" aria-hidden="true"/>{selected?.id === venue.id && <><i className="map-marker-leader" aria-hidden="true"/><span className="map-marker-label"><strong>{venue.event}</strong><small>{venue.venue}</small></span></>}</button>)}
      </div>
    </div>
  </section>;
}
