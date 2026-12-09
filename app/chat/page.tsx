import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { GuestChat } from "@/components/guest-chat";

export const metadata: Metadata = { title: "Pledges | Shreya & Nikhil" };

export default function GuestChatPage() {
  return <div className="page-wrap inner-page guest-chat-page">
    <PageHeading kicker="The celebrations are better together" title={<>A little hello<br/><em>from everyone.</em></>} subtitle="Leave a pledge, introduce yourself, find familiar faces, or share a dance-practice or after-party plan. It’s a little space to get to know one another before and during the celebrations." />
    <GuestChat />
  </div>;
}
