import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock3, MapPin } from "lucide-react";
import { CountdownAndUpdates } from "@/components/countdown-and-updates";
import { PageHeading } from "@/components/page-heading";
import { ResortMap } from "@/components/resort-map";

export const metadata: Metadata = { title: "Events Schedule | Shreya & Nikhil" };

const events = [
  { day: "Tuesday · 2 February", time: "11:00 am", name: "Haldi", venue: "Forest Tent Lawn", note: "A sunlit morning of turmeric, flowers and family blessings." },
  { day: "Tuesday · 2 February", time: "6:30 pm", name: "Sangeet", venue: "Amphitheatre", note: "An evening of music, dancing and a little shimmer." },
  { day: "Wednesday · 3 February", time: "8:00 am", name: "Wedding ceremony, lunch & reception", venue: "Turf Lawn", note: "Join us beneath the mandap for the ceremony, followed by wedding lunch and reception on the lawn. Mangalashtak muhurat: 12:15 pm." },
  { day: "Wednesday · 3 February", time: "7:30 pm", name: "Celebratory Dinner", venue: "The Deck", note: "An evening to welcome the newlyweds and enjoy a relaxed dinner together." },
];

export default function EventsPage() {
  return <div className="page-wrap inner-page">
    <PageHeading kicker="The moments we’ll remember" title={<>The celebrations<br/><em>at a glance.</em></>} subtitle="Two days together at Grape County, filled with family, music and celebration."/>
    <div className="event-live-stack"><CountdownAndUpdates /></div>
    <div className="schedule-intro"><span>✳</span><p>2-3 Feb, 2027, Nashik</p><span>✳</span></div>
    <div className="timeline">
      {events.map((event, index) => <article className="schedule-card" key={event.name}>
        <div className="schedule-number">0{index + 1}</div>
        <div className="schedule-main"><p className="event-date">{event.day}</p><h2>{event.name}</h2><p className="event-note">{event.note}</p></div>
        <div className="schedule-details"><span><Clock3 size={17}/>{event.time}</span><span><MapPin size={17}/>{event.venue}</span></div>
      </article>)}
    </div>
    <div className="schedule-foot"><CalendarDays size={17}/><span>For any changes to timings during the celebrations, please refer to <Link href="/updates">Updates</Link>.</span></div>
    <ResortMap />
  </div>;
}
