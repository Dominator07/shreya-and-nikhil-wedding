import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { RsvpForm } from "@/components/rsvp-form";

export const metadata: Metadata = { title: "RSVP | Shreya & Nikhil" };

export default function RsvpPage() {
  return <div className="page-wrap inner-page rsvp-page">
    <PageHeading kicker="It wouldn’t be the same without you" title={<>Will you join<br/><em>our celebration?</em></>} subtitle="Because invitations are sent individually, we kindly request that you share your own reply. Additional guests may already have received their invitation; if someone joining you has not, please add their name under “Others”."/>
    <p className="rsvp-guidance">RSVPs help us plan and serve you better.</p>
    <div className="rsvp-layout"><div className="rsvp-aside"><span className="rsvp-aside-mark">✳</span><p>2-3 Feb, 2027</p><h2>Grape County<br/><em>Nashik</em></h2><span className="rsvp-aside-line"/><p className="rsvp-aside-note">We can’t wait to celebrate with you.</p></div><RsvpForm/></div>
  </div>;
}
