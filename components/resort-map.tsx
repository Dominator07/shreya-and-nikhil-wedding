"use client";

import Image from "next/image";
import { siteAsset } from "@/lib/site-path";
import { Minus, Plus, RotateCcw, MapPin, X } from "lucide-react";
import { useState } from "react";

const venues = [
  { id: "forest", event: "Haldi", venue: "Forest Tent Lawn", mapLabel: "Tent Forest 201–207", x: 74.7, y: 63 },
  { id: "amphitheatre", event: "Sangeet", venue: "Amphitheatre", mapLabel: "Amphitheatre", x: 5.2, y: 70.3 },
  { id: "turf", event: "Wedding", venue: "Turf Lawn", mapLabel: "The Turf", x: 20.2, y: 75.4 },
  { id: "deck", event: "Celebratory Dinner", venue: "The Deck", mapLabel: "The Deck", x: 5.4, y: 63.1 },
];

export function ResortMap() {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<(typeof venues)[number] | null>(null);

  return <section className="resort-map-section" aria-labelledby="resort-map-title">
    <div className="map-section-heading"><div><p className="eyebrow">Find your way around</p><h2 id="resort-map-title">Grape County resort map</h2></div><a href={siteAsset("/maps/grape-county-resort-map.pdf")} target="_blank" rel="noreferrer">Open original PDF <MapPin size={16}/></a></div>
    <p className="map-section-copy">Choose a venue to find its marker, then zoom and pan around the resort grounds.</p>
    <div className="map-toolbar" aria-label="Map controls">
      <div className="map-venue-list">{venues.map((venue) => <button key={venue.id} type="button" onClick={() => setSelected((current) => current?.id === venue.id ? null : venue)} aria-pressed={selected?.id === venue.id}><MapPin size={15}/><span><strong>{venue.event}</strong><small>{venue.venue}</small></span></button>)}</div>
      <div className="map-zoom-controls"><button type="button" onClick={() => setZoom((value) => Math.max(1, value - 0.25))} aria-label="Zoom out" disabled={zoom <= 1}><Minus size={17}/></button><span>{Math.round(zoom * 100)}%</span><button type="button" onClick={() => setZoom((value) => Math.min(2.5, value + 0.25))} aria-label="Zoom in" disabled={zoom >= 2.5}><Plus size={17}/></button><button type="button" onClick={() => { setZoom(1); setSelected(null); }} aria-label="Reset map"><RotateCcw size={16}/></button></div>
    </div>
    <div className="resort-map-frame" aria-label="Scrollable resort map. Use the venue buttons to identify event locations.">
      <div className="map-artwork" style={{ width: `${zoom * 100}%` }}>
        <Image src={siteAsset("/maps/grape-county-resort-map.png")} alt="Illustrated Grape County map with roads, cottages, facilities, The Deck, The Turf, Amphitheatre and Tent Forest 201–207" width={2400} height={1697} sizes="(max-width: 1100px) 100vw, 1100px" />
        <span className="map-name-patch" aria-hidden="true">The Deck</span>
        {venues.map((venue) => <button className={`map-marker${selected?.id === venue.id ? " selected" : ""}${venue.x > 50 ? " label-left" : ""}`} key={venue.id} type="button" style={{ left: `${venue.x}%`, top: `${venue.y}%` }} onClick={() => setSelected((current) => current?.id === venue.id ? null : venue)} aria-label={selected?.id === venue.id ? `Clear ${venue.event} selection` : `Select ${venue.event} at ${venue.venue}`} aria-pressed={selected?.id === venue.id}><MapPin size={19}/>{selected?.id === venue.id && <span>{venue.event} · {venue.venue}</span>}</button>)}
      </div>
    </div>
    <div className="map-status" aria-live="polite">{selected ? <><strong>{selected.event} · {selected.venue}</strong><span>Highlighted on the resort map as “{selected.mapLabel}”.</span><button type="button" onClick={() => setSelected(null)}><X size={15}/> Clear selection</button></> : <span>Select a function above or tap a map pin to highlight its venue.</span>}</div>
  </section>;
}
