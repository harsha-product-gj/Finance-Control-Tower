# Finance Control Tower

SleepyHug's finance control tower: marketplace payout and fulfilment reconciliation, then margin, cash and P&L reporting.

**No business data lives in this repo.** Exports and outputs stay in Google Drive (`SleepyHug/Finance Control Tower`) and in Supabase.

## Layout
- `web/` – the team web app (Next.js on Vercel): recon status and progress now, then cash, margin and P&L. See [web/README.md](web/README.md).
- `supabase/migrations/` – database schema, applied by the linked Supabase project.
- `ingest/flipkart/` – Flipkart recon pipeline:
  - `load.py` – readers for Seller Hub reports (Orders, Returns, P&L, Settled Transactions).
  - `recon2.py` – builds the order-item master: Flipkart items matched to Unicommerce lines (order ID + SKU, sibling item handling), payout tags P0–P6, recon tags F00–F91.
  - `files.py`, `enrich.py`, `split.py` – write the Payout Recon and Fulfilment Recon (A: gaps + team tasks, B: all orders) workbooks.
  - `early.py`, `early2.py` – match returns on older orders to earlier Unicommerce exports.
  - `load_to_supabase.py` – loads a recon run into Supabase (`--dry-run` to check counts first).

## Database (Supabase)
Tables (public schema, `recon_` prefix, RLS on with no public policies – only the service role reads/writes):
`recon_source_files`, `recon_runs`, `recon_marketplace_order_items`, `recon_oms_order_items`, `recon_settlement_lines`, `recon_returns`, `recon_results`, `recon_tasks` (team validation layer), `recon_claims`, view `recon_v_validated`.

A row is **validated** only when the owning team sets `recon_tasks.status` to `Confirmed` (or `Closed - no action`) with evidence; tallied rows need no task.

## Running a load
```
export SUPABASE_URL=https://<project-ref>.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=...   # never commit
python3 ingest/flipkart/load_to_supabase.py --m1 m1.pkl --fulfil-a FulfilmentA.xlsx \
  --returns returns_A.xlsx returns_B.xlsx --from 2026-09-01 --to 2026-10-31
```
