// These are Auth identifiers, not passwords. Password verification happens in Supabase.
export const PORTAL_IDENTITIES = {
  admin: { username: "mgyanchandani@gmail.com", email: "mgyanchandani@gmail.com" },
  hotel: { username: "GrapeCountyStaff", email: "grapecountystaff@wedding.invalid" },
} as const;

export function portalEmail(username: string, portal: keyof typeof PORTAL_IDENTITIES) {
  const identity = PORTAL_IDENTITIES[portal];
  return username.trim().toLowerCase() === identity.username.toLowerCase() ? identity.email : null;
}
