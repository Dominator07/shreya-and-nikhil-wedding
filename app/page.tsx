import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, Heart } from "lucide-react";
import { siteAsset } from "@/lib/site-path";
import { StoryInstagramLinks } from "@/components/story-instagram-links";

export const metadata: Metadata = { title: "Our Story | Shreya & Nikhil" };

export default function OurStoryPage() {
  return <div className="page-wrap story-page">
    <div className="story-hero-copy">
      <p className="eyebrow"><span className="eyebrow-line"/> A celebration of us <span className="eyebrow-line"/></p>
      <h1>Two lives,<br/><em>one lovely story.</em></h1>
      <p className="page-subtitle">We’re getting married — and we’d love for you to be part of the beginning of our next chapter.</p>
      <div className="story-date"><span className="date-flower">✳</span><div><strong>2-3 Feb, 2027</strong><span>Nashik</span></div></div>
      <Link className="quiet-link" href="/events">Explore the celebrations <ArrowDownRight size={16}/></Link>
    </div>
    <div className="story-illustration couple-portrait"><Image src={siteAsset("/images/couple-portrait.png")} alt="Illustrated portrait of Shreya and Nikhil dressed in ivory and sage, seated together" fill priority sizes="(max-width: 650px) 92vw, 55vw" className="couple-photo"/><div className="portrait-wash"/><div className="art-caption">A little bit of forever, with everyone we love.</div></div>
    <div className="story-note"><Heart size={15}/> The people we love, together in one place.</div>
    <StoryInstagramLinks />
  </div>;
}
