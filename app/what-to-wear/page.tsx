import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { siteAsset } from "@/lib/site-path";

export const metadata: Metadata = { title: "What to Wear | Shreya & Nikhil" };

const looks = [
  {
    number: "01", event: "Haldi", context: "A bright outdoor celebration with fun and games",
    palette: ["#E6B41E", "#F3D263", "#F5E6A5", "#C99525"],
    copy: "Festive Indian attire is lovely for this outdoor morning celebration. If you’d like a colour cue, shades of yellow feel especially at home at a Haldi. Lightweight fabrics are a comfortable choice for the lawn.",
    outfits: [
      { name: "Kurta with Trousers", group: "men", index: 0 },
      { name: "Sherwani", group: "men", index: 1 },
      { name: "Lehenga", group: "women", index: 2 },
      { name: "Embroidered Suit", group: "women", index: 3 },
    ],
  },
  {
    number: "02", event: "Sangeet", context: "An evening of music and sparkle",
    palette: ["#D7C5AE", "#A96F70", "#762F43", "#67755F", "#203C45"],
    copy: "A dressy Indian or Indo-western outfit is perfect for an evening of music and dancing. A little shimmer or festive detailing is always welcome.",
    outfits: [
      { name: "Indo-Western Set", group: "men", index: 0 },
      { name: "Lehenga", group: "women", index: 1 },
      { name: "Kurta Set", group: "men", index: 2 },
      { name: "Saree", group: "women", index: 3 },
    ],
  },
  {
    number: "03", event: "Wedding", context: "A morning of ceremonies and rituals",
    palette: ["#EEE4D1", "#9BA88A", "#C83E68", "#E77B32", "#183D60"],
    copy: "Traditional Maharashtrian attire for the ceremony. Choose something comfortable for the mandap and lawn.",
    outfits: [
      { name: "Kurta Set with Stole", group: "men", index: 0 },
      { name: "Traditional Saree", group: "women", index: 1 },
      { name: "Lehenga", group: "women", index: 2 },
      { name: "Sherwani", group: "men", index: 3 },
    ],
  },
  {
    number: "04", event: "Celebratory Dinner", context: "An evening to celebrate the newlyweds",
    palette: ["#E6D9C1", "#D79A9D", "#1E3049", "#B88C59"],
    copy: "An elevated casual look for dinner together. Keep it relaxed, polished and comfortable for an evening outdoors.",
    outfits: [
      { name: "Tailored Suit", group: "men", index: 0 },
      { name: "Evening Gown", group: "women", index: 1 },
      { name: "Embellished Saree", group: "women", index: 2 },
      { name: "Smart Casuals", group: "men", index: 3 },
    ],
  },
];

export default function WhatToWearPage() {
  return <div className="page-wrap inner-page attire-page lookbook-page">
    <div className="lookbook-header"><div><p className="lookbook-kicker">What to wear</p><h1>Indian wedding outfit inspirations for our guests</h1></div><p className="lookbook-meta">Shreya & Nikhil<br/>February 2027 · Nashik</p></div>
    <p className="lookbook-intro">If you know us, you know we're just happy that you are coming. Wear whatever feels like you. And if you love a good excuse to plan an outfit, we've put together a little inspiration below.</p>
    <div className="lookbook-sections">
      {looks.map((look) => <article className="lookbook-row" key={look.number}>
        <div className="lookbook-details">
          <div className="lookbook-event"><span>{look.number}</span><div><p>{look.context}</p><h2>{look.event}</h2></div></div>
          <div className="lookbook-swatches" role="img" aria-label={`${look.event} outfit palette`}>{look.palette.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</div>
          <p className="lookbook-copy">{look.copy}</p>
        </div>
        <div className="outfit-grid" aria-label={`${look.event} outfit inspiration`}>
          {(["men", "women"] as const).flatMap((group) => look.outfits.filter((outfit) => outfit.group === group)).map((outfit) => <figure className="outfit-card" key={outfit.name}>
            <div className="outfit-photo"><Image src={siteAsset(look.number === "03" && outfit.index === 0 ? "/images/wedding-look-1-kurta.jpg" : look.number === "04" && outfit.index === 2 ? "/images/dinner-look-3-saree.jpg" : `/images/${["haldi", "sangeet", "wedding", "dinner"][Number(look.number) - 1]}-look-${outfit.index + 1}.webp`)} alt={`${look.event} inspiration: ${outfit.name}`} fill sizes="(max-width: 650px) 44vw, (max-width: 1000px) 22vw, 17vw" /></div>
            <figcaption>{outfit.name}</figcaption>
          </figure>)}
        </div>
      </article>)}
    </div>
    <p className="lookbook-footer">Outdoor celebrations call for comfortable footwear and a light layer after sunset. <Link href="/events">See the schedule <ArrowUpRight size={16}/></Link></p>
  </div>;
}
