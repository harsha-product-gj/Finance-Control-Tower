// Gives someone access to the Finance Control Tower with a temporary password.
// Usage: npm run user:invite -- person@company.com "Full Name"
// Prints a temporary password to send them. On first sign-in the app makes them pick their own.
// Running it again for an existing account issues a new temporary password (use it for resets).
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const site = (process.env.APP_URL ?? "https://sleepyhug-finance.vercel.app").replace(/\/$/, "");
const [emailArg, ...nameParts] = process.argv.slice(2);
const email = (emailArg ?? "").trim().toLowerCase();
const fullName = nameParts.join(" ").trim();
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error('Usage: npm run user:invite -- person@company.com "Full Name"'); process.exit(1); }

// 12 characters from an alphabet without look-alikes (no 0/O, 1/l/I), in groups of four.
const ABC = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const group = () => Array.from({ length: 4 }, () => ABC[randomInt(ABC.length)]).join("");
const password = `${group()}-${group()}-${group()}`;

const sb = createClient(url, key, { auth: { persistSession: false } });
const created = await sb.auth.admin.createUser({
  email, password, email_confirm: true,
  user_metadata: fullName ? { full_name: fullName } : {},
  app_metadata: { must_reset: true },
});
let action = "Created";
if (created.error) {
  if (!/already|registered|exists/i.test(created.error.message)) { console.error(`Could not create user: ${created.error.message}`); process.exit(1); }
  const { data: list, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
  const user = list?.users.find((u) => u.email?.toLowerCase() === email);
  if (error || !user) { console.error("That email has an account but it could not be found to reset."); process.exit(1); }
  const upd = await sb.auth.admin.updateUserById(user.id, {
    password, email_confirm: true,
    ...(fullName ? { user_metadata: { ...user.user_metadata, full_name: fullName } } : {}),
    app_metadata: { ...user.app_metadata, must_reset: true },
  });
  if (upd.error) { console.error(`Could not reset: ${upd.error.message}`); process.exit(1); }
  action = "Reset";
}
console.log(`${action} ${email}. Send them:\n  Sign in at ${site}\n  Email: ${email}\n  Temporary password: ${password}\nThey'll be asked to set their own password on first sign-in.`);
