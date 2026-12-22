import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin-dashboard";
export const metadata: Metadata = { title: "Admin Updates", robots: { index: false, follow: false } };
export default function UpdatesPage() { return <AdminDashboard tab="updates"/>; }
