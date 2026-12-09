import { FloralMark } from "@/components/wedding-marks";

export function PageHeading({ kicker, title, subtitle }: { kicker: string; title: React.ReactNode; subtitle?: string }) {
  return <div className="page-heading">
    <FloralMark className="heading-mark" />
    <p className="eyebrow">{kicker}</p>
    <h1>{title}</h1>
    {subtitle && <p className="page-subtitle">{subtitle}</p>}
  </div>;
}
