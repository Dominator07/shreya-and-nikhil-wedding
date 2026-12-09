import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock3, MapPin } from "lucide-react";
import { CountdownAndUpdates } from "@/components/countdown-and-updates";
import { PageHeading } from "@/components/page-heading";
import { siteAsset } from "@/lib/site-path";

export const metadata: Metadata = { title: "Events Schedule | Shreya & Nikhil" };

const events = [
  { day: "Tuesday · 2 February", time: "11:00 am", name: "Haldi", venue: "Forest Tent Lawn", note: "A sunlit morning of turmeric, flowers, family blessings and fun outdoor games.", attire: "Festive Indian attire is lovely for the morning. If you’d like a colour cue, shades of yellow feel especially at home at a Haldi. Lightweight fabrics are comfortable on the lawn.", palette: ["#E6B41E", "#F3D263", "#F5E6A5", "#C99525"], photos: [{ name: "Kurta with Trousers", index: 0 }, { name: "Sherwani", index: 1 }, { name: "Lehenga", index: 2 }, { name: "Embroidered Suit", index: 3 }] },
  { day: "Tuesday · 2 February", time: "6:30 pm", name: "Sangeet", venue: "Amphitheatre", note: "An evening of music, dancing and a little shimmer.", attire: "A dressy Indian or Indo-western outfit is perfect for an evening of music and dancing. A little shimmer or festive detailing is always welcome.", palette: ["#D7C5AE", "#A96F70", "#762F43", "#67755F", "#203C45"], photos: [{ name: "Indo-Western Set", index: 0 }, { name: "Kurta Set", index: 2 }, { name: "Lehenga", index: 1 }, { name: "Saree", index: 3 }] },
  { day: "Wednesday · 3 February", time: "8:00 am", name: "Wedding ceremony, lunch & reception", venue: "Turf Lawn", note: "Join us beneath the mandap for the ceremony, followed by wedding lunch and reception on the lawn. Mangalashtak muhurat: 12:15 pm.", attire: "Traditional Maharashtrian attire for the ceremony. Choose something comfortable for the mandap and lawn.", palette: ["#EEE4D1", "#9BA88A", "#C83E68", "#E77B32", "#183D60"], photos: [{ name: "Kurta Set with Stole", index: 0, path: "/images/wedding-look-1-kurta.jpg" }, { name: "Sherwani", index: 3 }, { name: "Traditional Saree", index: 1 }, { name: "Lehenga", index: 2 }] },
  { day: "Wednesday · 3 February", time: "7:30 pm", name: "Celebratory Dinner", venue: "The Deck", note: "An evening to welcome the newlyweds and enjoy a relaxed dinner together.", attire: "An elevated casual look for dinner together. Keep it relaxed, polished and comfortable for an evening outdoors.", palette: ["#E6D9C1", "#D79A9D", "#1E3049", "#B88C59"], photos: [{ name: "Tailored Suit", index: 0 }, { name: "Smart Casuals", index: 3 }, { name: "Evening Gown", index: 1 }, { name: "Embellished Saree", index: 2, path: "/images/dinner-look-3-saree.jpg" }] },
];

const eventImageFolders = ["haldi", "sangeet", "wedding", "dinner"];
const outfitAspectRatios = [
  [400 / 1024, 350 / 1024, 370 / 1024, 416 / 1024],
  [380 / 1024, 380 / 1024, 375 / 1024, 401 / 1024],
  [774 / 2032, 380 / 1024, 370 / 1024, 396 / 1024],
  [380 / 1024, 380 / 1024, 759 / 2072, 401 / 1024],
];

export default function EventsPage() {
  return <div className="page-wrap inner-page combined-schedule-page">
    <PageHeading kicker="The moments we’ll remember" title={<>The celebrations<br/><em>at a glance.</em></>} subtitle="Two days together at Grape County, filled with family, music and celebration."/>
    <div className="event-live-stack"><CountdownAndUpdates /></div>
    <div className="schedule-intro"><span>✳</span><p>2-3 Feb, 2027, Nashik</p><span>✳</span></div>
    <div className="event-table" role="table" aria-label="Wedding events schedule and outfit inspiration">
      <div className="event-table-head" role="row"><div role="columnheader">Event Details</div><div role="columnheader"><span>Outfit Inspiration</span><p className="event-table-note">If you know us, you know we’re just happy you’re coming. Wear whatever feels like you. And if you love a good excuse to plan an outfit, we’ve put together a little inspiration below.</p></div></div>
      <div className="celebration-attire-list" role="rowgroup">
      {events.map((event, index) => <article className="celebration-attire-row" role="row" key={event.name}>
        <section className="celebration-event-copy" role="cell" aria-label={`${event.name} details`}>
          <div className="schedule-number">0{index + 1}</div>
          <p className="event-date">{event.day}</p><h2>{event.name}</h2>
          <div className="schedule-details"><span><Clock3 size={17}/>{event.time}</span><span><MapPin size={17}/>{event.venue}</span></div>
          <p className="event-note">{event.note}</p>
        </section>
        <section className="celebration-attire-copy" role="cell" aria-label={`${event.name} outfit inspiration`}>
          <div className="celebration-attire-heading"><div className="lookbook-swatches" role="img" aria-label={`${event.name} outfit palette`}>{event.palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</div></div>
          <p className="celebration-attire-description">{event.attire}</p>
          <div className="celebration-outfit-grid">{event.photos.map((outfit) => <figure key={outfit.name}><div className="celebration-outfit-photo" style={{ aspectRatio: String(outfitAspectRatios[index][outfit.index]) }}><Image src={siteAsset(outfit.path ?? `/images/${eventImageFolders[index]}-look-${outfit.index + 1}.webp`)} alt={`${event.name} outfit inspiration: ${outfit.name}`} fill sizes="(max-width: 650px) 46vw, (max-width: 900px) 38vw, 18vw" /></div><figcaption>{outfit.name}</figcaption></figure>)}</div>
        </section>
      </article>)}
      </div>
    </div>
    <div className="schedule-foot"><CalendarDays size={17}/><span>For any changes to timings during the celebrations, please refer to <Link href="/updates">Updates</Link>.</span></div>
  </div>;
}
