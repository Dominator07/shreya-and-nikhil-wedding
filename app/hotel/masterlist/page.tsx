import type { Metadata } from "next";
import { HotelDashboard } from "@/components/hotel-dashboard";
export const metadata: Metadata = { title: "Hotel Master List | Shreya & Nikhil", robots: { index: false, follow: false } };
export default function MasterListPage() { return <HotelDashboard tab="master"/>; }
