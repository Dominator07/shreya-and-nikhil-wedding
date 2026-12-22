import type { Metadata } from "next";
import { HelperPortal } from "@/components/helper-portal";

export const metadata: Metadata = {
  title: "Check-in helper | Shreya & Nikhil",
  robots: { index: false, follow: false },
};

export default function HelperPage() {
  return <HelperPortal />;
}
