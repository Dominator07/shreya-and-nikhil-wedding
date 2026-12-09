import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { LiveUpdates } from "@/components/live-updates";

export const metadata: Metadata = { title: "Updates | Shreya & Nikhil" };

export default function UpdatesPage() {
  return <div className="page-wrap inner-page updates-page">
    <PageHeading kicker="A little note from us" title={<>The latest,<br/><em>as it unfolds.</em></>} subtitle="Check here for any changes to timings or helpful notes during the celebrations." />
    <LiveUpdates />
  </div>;
}
