import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin-dashboard";
export const metadata: Metadata = { title: "Admin Master List", robots: { index: false, follow: false } };
export default function MasterListPage() { return <AdminDashboard tab="master"/>; }
