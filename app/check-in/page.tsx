import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { DocumentUploadForm } from "@/components/document-upload-form";

export const metadata: Metadata = { title: "Pre-Arrival | Shreya & Nikhil" };

export default function PreArrivalPage() {
  return <div className="page-wrap inner-page rsvp-page">
    <PageHeading kicker="Pre-Arrival" title={<>Before you<br/><em>arrive.</em></>}
      subtitle="You may upload an ID document ahead of your stay to make hotel check-in smoother. Uploading is optional. The hotel will review the document on arrival."/>
    <div className="rsvp-layout">
      <div className="rsvp-aside"><span className="rsvp-aside-mark">✳</span><p>2-3 Feb, 2027</p><h2>Grape County<br/><em>Nashik</em></h2><span className="rsvp-aside-line"/>
        <p className="rsvp-aside-note">Your document is stored privately for authorised check-in staff.</p></div>
      <DocumentUploadForm/>
    </div>
  </div>;
}
