// Makes a one-time invite link for the Finance Control Tower app.
// Usage: npm run user:invite -- person@company.com "Full Name"
// The link signs the person in once and asks them to set a password. Send it yourself
// (Supabase's built-in mailer only delivers to the Supabase team's own addresses).
// Running it again for someone who already has an account gives a fresh link that resets the password.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const site = (process.env.APP_URL ?? "https://sleepyhug-finance.vercel.app").replace(/\/$/, "");
const [emailArg, ...nameParts] = process.argv.slice(2);
const email = (emailArg ?? "").trim().toLowerCase();
const fullName = nameParts.join(" ").trim();
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error('Usage: npm run user:invite -- person@company.com "Full Name"'); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });
let res = await sb.auth.admin.generateLink({ type: "invite", email, options: { data: fullName ? { full_name: fullName } : undefined } });
let type = "invite";
if (res.error && /already|registered|exists/i.test(res.error.message)) {
  res = await sb.auth.admin.generateLink({ type: "recovery", email });
  type = "recovery";
}
if (res.error || !res.data.properties?.hashed_token) { console.error(`Could not make a link: ${res.error?.message ?? "no token returned"}`); process.exit(1); }
const link = `${site}/auth/confirm?token_hash=${res.data.properties.hashed_token}&type=${type}&next=/welcome`;
console.log(`${type === "invite" ? "Invite" : "Password reset"} link for ${email} (works once):\n${link}`);
