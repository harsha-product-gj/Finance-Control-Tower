// Publishes a set of Excel workings to the Downloads module.
// Usage: npm run downloads:add -- manifest.json
// manifest.json:
// { "folder": "recon", "sub": "flipkart", "batch": "2026-12-01_sep-nov", "title": "Run 4", "period": "Orders 1 Sep – 30 Nov 2026",
//   "note": "optional", "files": [{ "path": "/local/file.xlsx", "title": "Payout recon", "description": "optional" }] }
// Files go to the private "workings" bucket at <folder>/<sub>/<batch>/<file name>; re-running replaces them.
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "workings";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const manifestPath = process.argv[2];
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }
if (!manifestPath) { console.error("Usage: npm run downloads:add -- manifest.json"); process.exit(1); }

type F = { path: string; title: string; description?: string };
const m = JSON.parse(readFileSync(manifestPath, "utf8")) as { folder: string; sub: string; batch: string; title: string; period?: string; note?: string; files: F[] };
const slug = /^[a-z0-9][a-z0-9._-]*$/;
if (![m.folder, m.sub, m.batch].every((s) => slug.test(s ?? ""))) { console.error("folder, sub and batch must be lowercase letters, digits, dot, dash or underscore."); process.exit(1); }

const sb = createClient(url, key, { auth: { persistSession: false } });
const { data: buckets } = await sb.storage.listBuckets();
if (!buckets?.some((b) => b.name === BUCKET)) {
  const { error } = await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: "50MB" });
  if (error) { console.error(`Could not create bucket: ${error.message}`); process.exit(1); }
  console.log(`Created private bucket "${BUCKET}".`);
}

const prefix = `${m.folder}/${m.sub}/${m.batch}`;
const base = dirname(resolve(manifestPath));
const files = [];
for (const f of m.files) {
  const name = basename(f.path);
  const body = readFileSync(resolve(base, f.path));
  const { error } = await sb.storage.from(BUCKET).upload(`${prefix}/${name}`, body, { upsert: true, contentType: name.endsWith(".xlsx") ? XLSX : undefined });
  if (error) { console.error(`Upload failed for ${name}: ${error.message}`); process.exit(1); }
  console.log(`Uploaded ${name} (${(body.length / 1e6).toFixed(1)} MB)`);
  files.push({ name, title: f.title, ...(f.description ? { description: f.description } : {}) });
}
const meta = { title: m.title, period: m.period, note: m.note, createdAt: new Date().toISOString(), files };
const { error } = await sb.storage.from(BUCKET).upload(`${prefix}/_batch.json`, JSON.stringify(meta, null, 2), { upsert: true, contentType: "application/json" });
if (error) { console.error(`Could not write _batch.json: ${error.message}`); process.exit(1); }
console.log(`Published ${files.length} files to ${prefix}.`);
