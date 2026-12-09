import type { Metadata } from "next";
import Image from "next/image";
import { siteAsset } from "@/lib/site-path";
import { ArrowUpRight, Compass, Grape, Landmark, Navigation } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { GuestAccommodation } from "@/components/guest-accommodation";
import { GuestAmenities } from "@/components/guest-amenities";
import { ResortMap } from "@/components/resort-map";

export const metadata: Metadata = { title: "Guest Guide | Shreya & Nikhil" };

const resortHighlights = [
  {
    name: "The grounds",
    detail: "Our celebrations are set within Grape County’s green, nature-rich resort grounds in Anjaneri.",
    image: "https://grapecounty.in/wp-content/uploads/2025/02/Grape-County-eco-resort-home-dear.webp",
    alt: "Green resort grounds at Grape County",
  },
  {
    name: "The lake",
    detail: "The resort highlights its lake and offers activities including kayaking and boating.",
    image: "https://grapecounty.in/wp-content/uploads/2025/09/Kayaking-1.webp",
    alt: "Kayaking on the lake at Grape County",
  },
  {
    name: "Trails & birdlife",
    detail: "Nature trails and birdwatching are lovely ways to take in the landscape between celebrations.",
    image: "https://grapecounty.in/wp-content/uploads/2025/09/Grape-County-eco-resort-home-bird-.jpg",
    alt: "Birdlife among the trees at Grape County",
  },
];

const places = [
  { icon: Landmark, tag: "History & views", name: "Pandavleni Caves", text: "Ancient Buddhist rock-cut caves on Trirashmi Hill, just outside the city. A lovely outing for a clear morning.", link: "https://maharashtratourism.gov.in/cave/pandavleni/", action: "Maharashtra Tourism" },
  { icon: Compass, tag: "A sacred landmark", name: "Trimbakeshwar", text: "A revered Jyotirlinga temple in the town of Trimbak, about 28 km from Nashik city. Dress modestly and allow time for the visit.", link: "https://maharashtratourism.gov.in/temple/trimbakeshwar/", action: "Visitor information" },
  { icon: Grape, tag: "Wine country", name: "Sula Vineyards", text: "Vineyard views, tours and tastings are part of the Nashik experience. Check current entry and tour details before planning a visit.", link: "https://sulavineyards.com/visit-sula-vineyards.php", action: "Plan a Sula visit" },
];

export default function NashikPage() {
  return <div className="page-wrap inner-page nashik-page combined-local-page">
    <GuestAccommodation />
    <GuestAmenities />
    <PageHeading kicker="A little time together in Nashik" title={<>Where we’ll celebrate<br/><em>and beyond.</em></>} subtitle="First, a glimpse of Grape County, where we’ll celebrate. Then, a few ideas for exploring nearby."/>
    <a className="guest-guide-navigation" href="https://www.google.com/maps/search/?api=1&query=Grape%20County%20Resort%20Nashik" target="_blank" rel="noreferrer"><span className="guest-guide-navigation-icon"><Navigation size={19}/></span><span><strong>Driving to Grape County?</strong><small>Open directions in Google Maps and plan your route.</small></span><ArrowUpRight size={17}/></a>

    <div className="guest-guide-map"><ResortMap includeGuestStay /></div>

    <section className="resort-overview" id="the-resort" aria-labelledby="resort-overview-title">
      <header className="resort-overview-heading">
        <div><p className="eyebrow">First, our home for the celebrations</p><h2 id="resort-overview-title">Grape County<br/><em>Eco Resort & Villas</em></h2><p>Set among the Anjaneri hills, Grape County brings together open landscapes, lakes and nature experiences. Have a look around the resort and its guest experiences.</p></div>
        <div className="resort-overview-links"><a href="https://grapecounty.in/" target="_blank" rel="noreferrer">Explore the resort <ArrowUpRight size={15}/></a><a href="https://grapecounty.in/experiences/" target="_blank" rel="noreferrer">See resort experiences <ArrowUpRight size={15}/></a></div>
      </header>
      <div className="resort-highlight-grid">{resortHighlights.map((highlight) => <a className="resort-highlight-card" href="https://grapecounty.in/experiences/" target="_blank" rel="noreferrer" key={highlight.name}>
        <div className="resort-highlight-image"><Image src={siteAsset(highlight.image)} alt={highlight.alt} fill sizes="(max-width: 650px) 90vw, (max-width: 900px) 44vw, 30vw" /></div>
        <div className="resort-highlight-copy"><h3>{highlight.name}</h3><p>{highlight.detail}</p><span>Explore at Grape County <ArrowUpRight size={14}/></span></div>
      </a>)}</div>
      <div className="resort-extras">
        <article className="resort-extra-card"><p className="eyebrow">Where we’ll gather</p><h3>Our celebration spaces</h3><ul><li>Forest Tent Lawn <span>Haldi</span></li><li>Amphitheatre <span>Sangeet</span></li><li>Turf Lawn <span>Wedding</span></li><li>The Deck <span>Celebratory Dinner</span></li></ul><a href="#resort-map-title">See them on the resort map <ArrowUpRight size={14}/></a></article>
        <article className="resort-extra-card"><p className="eyebrow">In between the festivities</p><h3>Make yourself at home</h3><p>Grape County also features dining at The Deck and Windmill Café, Earth Spa, and a range of outdoor activities. Ask the resort directly about access, timings and availability during your stay.</p><div className="resort-extra-links"><a href="https://grapecounty.in/experiences/" target="_blank" rel="noreferrer">Explore experiences <ArrowUpRight size={14}/></a><a href="https://grapecounty.in/" target="_blank" rel="noreferrer">Resort website <ArrowUpRight size={14}/></a></div></article>
      </div>
      <p className="resort-overview-foot">Experiences, timings and availability can change. Please confirm directly with the resort before making plans.</p>
    </section>

    <section className="nearby-section" aria-labelledby="nearby-title">
      <div className="nearby-heading"><p className="eyebrow">If you have a little extra time</p><h2 id="nearby-title">A few places<br/><em>to linger.</em></h2><p>Nashik has a lovely mix of vineyards, old landmarks and open landscapes. Here are three starting points.</p></div>
      <div className="recommendation-grid">{places.map(({icon: Icon, ...place}, index) => <article className="recommendation" key={place.name}><div className="recommendation-number">0{index + 1}</div><Icon className="recommendation-icon" size={25}/><p className="eyebrow">{place.tag}</p><h2>{place.name}</h2><p>{place.text}</p><a href={place.link} target="_blank" rel="noreferrer">{place.action} <ArrowUpRight size={14}/></a></article>)}</div>
    </section>

    <section className="packing-panel" aria-labelledby="packing-title"><div className="packing-visual"><Image src={siteAsset("/images/packing-inspiration.png")} alt="The Grape County resort landscape in Nashik" fill sizes="(max-width: 650px) 92vw, 36vw" style={{ objectPosition: "50% 93%" }}/><span>THE NASHIK COUNTRYSIDE</span></div><div className="packing-copy"><p className="eyebrow">A small packing note</p><h2 id="packing-title">Days in the sun,<br/><em>evenings outdoors.</em></h2><p className="packing-range">15°—30°C <small>Bring a light layer for evenings outdoors.</small></p><div className="packing-tip"><span>01</span><p><strong>For the day</strong>Pack sunglasses and light, breathable clothes for the open-air celebrations.</p></div><div className="packing-tip"><span>02</span><p><strong>After sunset</strong>Bring a light jacket or shawl. The evening can feel cooler outdoors.</p></div><div className="packing-tip"><span>03</span><p><strong>For the grounds</strong>Choose comfortable footwear for lawns and countryside paths—and clothes you can celebrate in.</p></div><p className="packing-footnote">Please check the local forecast before you travel.</p></div></section>
    <div className="recommendation-note"><span>✳</span><p>For any changes to timings during the celebrations, please check Updates.</p></div>
  </div>;
}
