import type { Metadata } from "next";
import { HotelDashboard } from "@/components/hotel-dashboard";

export const metadata: Metadata = { title: "Hotel check-in | Shreya & Nikhil", robots: { index: false, follow: false } };

export default function HotelPage() {
  return <HotelDashboard/>;
}
