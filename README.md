# Finance Control Tower

SleepyHug's finance control tower: marketplace payout and fulfilment reconciliation, then margin, cash and P&L reporting.

**No business data lives in this repo.** Exports and outputs stay in Google Drive (`SleepyHug/Finance Control Tower`) and in Supabase.

## Layout
- `web/` – the team web app (Next.js on Vercel): recon status and progress now, then cash, margin and P&L. See [web/README.md](web/README.md).
- `supabase/migrations/` – database schema, applied by the linked Supabase project.
- `ingest/flipkart/` – Flipkart recon pipeline:
  - `config.py` – run settings (order window, as-of date, input/output folders) from env vars; no dates or paths are hard-coded in the steps.
  - `run_recon.sh` – runs every step for one window: `build → recon2 → files → enrich → split → ops`, then optionally `load_to_supabase`.
  - `build.py` – fee/tax checks and payout batches from Settled Transactions.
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

## Running a recon for any window
```
ingest/flipkart/run_recon.sh --from 2026-10-01 --to 2026-11-30 --in ~/fk_exports/2026-12-07 --out ~/fk_out/2026-12-07 [--asof 2026-12-07] [--load | --dry-run]
```
Inputs in `--in` (several parts per report are fine): `fk_orders_*.xlsx`, `fk_returns_*.xlsx`, `fk_pnl_*.xlsx`, `fk_settled_YYYY-MM*.xlsx` (one per payout month),
`uc_sale_orders*.csv`, `uc_courier_returns*.csv`, `uc_reverse_pickup*.csv`; optional `uc_early_*.csv` (Unicommerce sale orders before the window) and `fk_ssr_*.csv` (Seller Hub Self Ship Returns, In Progress).
Re-running the 1 Sep–31 Oct 2026 inputs with `--asof 2026-11-30` reproduces the verified order-item master exactly (20,662 rows, every cell).

### Flipkart weekly run: carrying the team's updates over

After `ingest/flipkart/run_recon.sh`, export last week's team Google Sheet as xlsx and run
`python3 ingest/flipkart/carry.py --prev <last week's sheet.xlsx> --new <this run's Ops task sheet>`.
It copies Status / What you found / Evidence / Updated by / Update date by Task + Order Item ID, marks each row
New or Carried over, lists rows that no longer flag in a "Closed since last run" tab, and adds counts to the Task list.

Timing rules (recon2.py): delivered items still inside the payout cycle (95th pct payout lag + 7 days) are tagged
F13 and counted as tallied; items Unicommerce shows delivered in the last 3 days, not yet updated on Flipkart, stay F60 (watch).
