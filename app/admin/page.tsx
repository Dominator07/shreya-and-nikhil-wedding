import type { Metadata } from "next";
import { AdminDashboard } from "@/components/admin-dashboard";

export const metadata: Metadata = { title: "Admin | Shreya & Nikhil", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <div className="page-wrap inner-page admin-page">
    <div className="page-heading"><p className="eyebrow">Private wedding controls</p><h1>Admin<br/><em>dashboard.</em></h1><p className="page-subtitle">Sign in with the organiser email to manage RSVPs, guest posts and celebration updates.</p></div>
    <AdminDashboard />
  </div>;
}
