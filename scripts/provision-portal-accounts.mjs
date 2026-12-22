// Run locally with a server-only Supabase secret key. Never commit that key.
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const target = process.argv[2];
if (!['admin', 'hotel', 'both'].includes(target)) {
  console.error('Choose admin, hotel, or both: node --env-file=.env.local scripts/provision-portal-accounts.mjs admin');
  process.exit(1);
}
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in your local .env.local first.");
  process.exit(1);
}
if (!process.stdin.isTTY) { console.error("Run this in an interactive terminal."); process.exit(1); }
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sink = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
const rl = createInterface({ input: process.stdin, output: sink, terminal: true });
async function secret(prompt) {
  process.stdout.write(prompt);
  const answer = await rl.question("");
  process.stdout.write("\n");
  return answer;
}

try {
  console.log(`This creates or resets the ${target} portal account(s) in the Supabase project configured in .env.local.`);
  process.stdout.write("Type PROVISION to continue: ");
  const confirm = await rl.question("");
  if (confirm !== "PROVISION") { console.log("Cancelled."); process.exitCode = 1; }
  else {
    const identities = [
      ["admin", "Organiser (mgyanchandani@gmail.com)", "mgyanchandani@gmail.com"],
      ["hotel", "Hotel (GrapeCountyStaff)", "grapecountystaff@wedding.invalid"],
    ].filter(([kind]) => target === 'both' || kind === target);
    for (const [kind, label, email] of identities) {
      const password = await secret(label + " password: ");
      const repeat = await secret("Repeat password: ");
      if (password.length < 10 || password !== repeat) throw new Error("Passwords must match and contain at least 10 characters.");
      let existing;
      for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        existing = data.users.find((u) => u.email?.toLowerCase() === email);
        if (existing || data.users.length < 1000) break;
      }
      if (kind === 'admin' && !existing) throw new Error('The authorised organiser account does not exist in this project.');
      const result = existing
        ? await client.auth.admin.updateUserById(existing.id, { password, ...(kind === 'hotel' ? { email_confirm: true } : {}) })
        : await client.auth.admin.createUser({ email, password, email_confirm: true });
      if (result.error) throw result.error;
      console.log(label + " is ready.");
    }
  }
} catch (error) {
  console.error("Provisioning stopped:", error.message);
  process.exitCode = 1;
} finally { rl.close(); }
