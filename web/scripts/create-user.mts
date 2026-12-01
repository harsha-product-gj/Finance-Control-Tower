// Creates a sign-in for the Finance Control Tower app (email + password).
// Usage: npm run user:create            (asks for email, name and password)
// Turn OFF "Allow new users to sign up" in Supabase → Authentication → Sign In / Providers,
// so only accounts created here can sign in.
import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key || url.includes("YOUR-")) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let masking = false;
const rlAny = rl as unknown as { _writeToOutput: (s: string) => void };
const origWrite = rlAny._writeToOutput.bind(rl);
rlAny._writeToOutput = (s: string) => {
  if (!masking) return origWrite(s);
  if (/[\r\n]/.test(s)) origWrite("\n");
};
const queued: string[] = [];
const waiting: ((l: string) => void)[] = [];
rl.on("line", (l) => (waiting.length ? waiting.shift()!(l) : queued.push(l)));
const nextLine = () => new Promise<string>((res) => (queued.length ? res(queued.shift()!) : waiting.push(res)));
const ask = async (q: string) => {
  rl.setPrompt(q);
  rl.prompt();
  return (await nextLine()).trim();
};
const askHidden = async (q: string) => {
  rl.setPrompt(q);
  rl.prompt();
  masking = true;
  const a = await nextLine();
  masking = false;
  return a;
};

console.log("Create a Finance Control Tower sign-in\n");
const email = (await ask("Email: ")).toLowerCase();
const fullName = await ask("Full name: ");
const password = await askHidden("Password (min 8 characters): ");
const confirm = await askHidden("Repeat password: ");
rl.close();

const problems: string[] = [];
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) problems.push("Enter a valid email.");
if (!fullName) problems.push("Full name is required.");
if (password.length < 8) problems.push("Password must be at least 8 characters.");
if (password !== confirm) problems.push("Passwords don't match.");
if (problems.length) {
  console.error("\n" + problems.map((p) => "x " + p).join("\n"));
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });
const { error } = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
if (error) {
  console.error(/already/i.test(error.message) ? "\nThat email already has a sign-in." : `\nCould not create user: ${error.message}`);
  process.exit(1);
}
console.log(`\nCreated ${email}. They can sign in now.`);
