"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoaderCircle, MapPin, Search } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { readVerifiedGuest } from "@/lib/guest-session";
import { accommodationDisplay, accommodationLabels, type StoredAccommodationType } from "@/lib/accommodation";

type GuestStay = {
  guest_id: string;
  display_name: string;
  property_type: StoredAccommodationType;
  property_name: string;
  room_number: string | null;
};

function StayDetails({ stay }: { stay: GuestStay }) {
  if (stay.property_type === "villa") {
    return <div className="stay-details stay-details-villa">
      <p><MapPin size={16}/><span><strong>{accommodationDisplay(stay.property_type, stay.property_name, stay.room_number)}</strong></span></p>
    </div>;
  }

  return <div className="stay-details">
    <p><MapPin size={16}/><span><small>Location</small><strong>{accommodationLabels[stay.property_type]}</strong></span></p>
    <p className="stay-room-number"><span><small>Room number</small><strong>{stay.room_number}</strong></span></p>
  </div>;
}

export function GuestAccommodation() {
  const [ownStay, setOwnStay] = useState<GuestStay | null>(null);
  const [ownLoading, setOwnLoading] = useState(true);
  const [ownStatus, setOwnStatus] = useState("");
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<GuestStay[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchStatus, setSearchStatus] = useState("");

  useEffect(() => {
    const guest = readVerifiedGuest();
    if (!guest) {
      setOwnStatus("Verify your invitation to see your stay details.");
      setOwnLoading(false);
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setOwnStatus("Your accommodation details will be shared here closer to the celebration.");
      setOwnLoading(false);
      return;
    }

    let active = true;
    const loadStay = async () => {
      const { data: settings, error: settingError } = await supabase.from("wedding_settings")
        .select("key, bool_value").in("key", ["accommodation_details_visible", "guest_accommodation_search_visible"]);
      if (!active) return;
      const visible = !settingError && Boolean(settings?.some(s => s.key === "accommodation_details_visible" && s.bool_value === true));
      const search = !settingError && Boolean(settings?.some(s => s.key === "guest_accommodation_search_visible" && s.bool_value === true));
      setDetailsVisible(visible);
      setSearchVisible(search);
      if (!search) { setMatches([]); setSearchStatus(""); }
      if (!visible) {
        setOwnStay(null);
        setMatches([]);
        setOwnStatus("Your accommodation details will be shared here closer to the celebration.");
        setOwnLoading(false);
        return;
      }
      const { data, error } = await supabase.rpc("get_guest_accommodation", {
        p_first_name: guest.first_name,
        p_last_name: guest.last_name,
      });
      if (!active) return;
      const result = !error && Array.isArray(data) ? data[0] as GuestStay | undefined : undefined;
      setOwnStay(result ?? null);
      setOwnStatus(error ? "Your stay details are being updated. Please check back shortly." : result ? "" : "Your stay details will be shared closer to the celebration.");
      setOwnLoading(false);
    };
    void loadStay();
    const channel = supabase.channel("accommodation-release-setting")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "wedding_settings", filter: undefined }, () => {
        setOwnLoading(true);
        void loadStay();
      })
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, []);

  async function findGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!searchVisible) {
      setSearchStatus("Guest accommodation details will be shared closer to the celebration.");
      return;
    }
    const cleanedQuery = query.trim().replace(/\s+/g, " ");
    setMatches([]);
    setSearchStatus("");
    if (cleanedQuery.length < 2) {
      setSearchStatus("Enter at least two letters to look up a guest.");
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setSearchStatus("Guest stay search is not connected yet.");
      return;
    }

    setSearching(true);
    const { data, error } = await supabase.rpc("search_guest_accommodations", { p_query: cleanedQuery });
    setSearching(false);
    if (error) {
      setSearchStatus("We couldn’t look up stays right now. Please try again shortly.");
      return;
    }
    const stays = Array.isArray(data) ? data as GuestStay[] : [];
    setMatches(stays);
    setSearchStatus(stays.length ? "" : "No guest with an assigned stay matched that name.");
  }

  return <section className="guest-accommodation" aria-label="Guest accommodation">
      <article className="accommodation-own-card" aria-live="polite">
        <p className="accommodation-card-label">Your stay</p>
        {ownLoading && <p className="accommodation-status"><LoaderCircle size={17} className="spin"/> Looking up your stay…</p>}
        {!ownLoading && detailsVisible && ownStay && <><h3>{ownStay.display_name}</h3><StayDetails stay={ownStay}/></>}
        {!ownLoading && (!detailsVisible || !ownStay) && ownStatus && <p className="accommodation-status">{ownStatus}</p>}
      </article>
      <div className="accommodation-search-panel">
        <p className="accommodation-card-label" id="guest-accommodation-title">Find another guest</p>
        {searchVisible ? <>
          <p className="accommodation-search-note">Search by first or last name to find an assigned room or villa.</p>
          <form className="accommodation-search-form" onSubmit={findGuest}>
            <label className="sr-only" htmlFor="guest-stay-search">Guest name</label>
            <input id="guest-stay-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type a guest name" maxLength={80}/>
            <button type="submit" disabled={searching}>{searching ? <LoaderCircle size={17} className="spin"/> : <Search size={17}/>}<span>{searching ? "Searching" : "Search"}</span></button>
          </form>
          {matches.length > 0 && <ul className="guest-stay-results" aria-label="Guest stay search results">{matches.map((stay) => <li key={stay.guest_id}><h3>{stay.display_name}</h3><StayDetails stay={stay}/></li>)}</ul>}
        </> : <p className="accommodation-status">Guest accommodation details will be shared closer to the celebration.</p>}
        {searchStatus && <p className="accommodation-status" role="status">{searchStatus}</p>}
      </div>
  </section>;
}
