// Sets someone's role. Usage: npm run user:role -- person@company.com finance
// Roles: admin, leadership, finance, ops, ca (see src/lib/roles.ts). New accounts default to ops.
import { createClient } from "@supabase/supabase-js";

const ROLES = ["admin", "leadership", "finance", "ops", "ca"];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const [emailArg, role] = process.argv.slice(2);
const email = (emailArg ?? "").trim().toLowerCase();
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }
if (!email || !ROLES.includes(role ?? "")) { console.error(`Usage: npm run user:role -- person@company.com <${ROLES.join("|")}>`); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
const user = data?.users.find((u) => u.email?.toLowerCase() === email);
if (error || !user) { console.error(`No account for ${email}.`); process.exit(1); }
const upd = await sb.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, role } });
if (upd.error) { console.error(`Could not set role: ${upd.error.message}`); process.exit(1); }
console.log(`${email} is now ${role}. It applies from their next page load.`);
