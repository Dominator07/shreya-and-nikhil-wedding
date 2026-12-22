# ID uploads

Pre-Arrival accepts optional images and PDFs. Staff can review, upload and manage documents in the authenticated hotel portal. Files are stored in the private `guest-id-proofs` Supabase Storage bucket. Document names shown on download use the current guest allocation where available.

Uploads can be submitted by name without verified guest identity. Hotel staff must review unlinked submissions and match them to the correct guest. Avoid collecting real identity documents until the organiser and hotel have agreed on consent, access, retention and secure deletion. Test with dummy files. Deleting a database record alone does not remove its stored file.

Apply the ordered migrations required by the target project and enable anonymous sign-ins for public uploads. Never expose the Supabase secret key in the browser.
