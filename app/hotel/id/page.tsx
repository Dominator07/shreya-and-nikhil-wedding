import type { Metadata } from "next";
import { HotelDashboard } from "@/components/hotel-dashboard";
export const metadata: Metadata = { title: "Hotel ID Search | Shreya & Nikhil", robots: { index: false, follow: false } };
export default function IdSearchPage() { return <HotelDashboard tab="ids"/>; }
