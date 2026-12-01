#!/usr/bin/env bash
# One command for a Flipkart recon run over any order window.
#   ingest/flipkart/run_recon.sh --from 2026-10-01 --to 2026-11-30 --in <exports dir> --out <output dir> [--asof 2026-12-07] [--load] [--dry-run]
# Exports expected in --in (see config.py): fk_orders_*.xlsx fk_returns_*.xlsx fk_pnl_*.xlsx fk_settled_YYYY-MM*.xlsx
#   uc_sale_orders*.csv uc_courier_returns*.csv uc_reverse_pickup*.csv, optional uc_early_*.csv and fk_ssr_*.csv
# --load writes the run to Supabase (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY); --dry-run only counts.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
LOAD=""; DRY=""
while [[ $# -gt 0 ]]; do case "$1" in
  --from) export FK_FROM="$2"; shift 2;; --to) export FK_TO="$2"; shift 2;;
  --in) export FK_IN="$2"; shift 2;; --out) export FK_OUT="$2"; shift 2;;
  --work) export FK_WORK="$2"; shift 2;; --asof) export FK_ASOF="$2"; shift 2;;
  --sku-master) export FK_SKU_MASTER="$2"; shift 2;;
  --load) LOAD=1; shift;; --dry-run) LOAD=1; DRY=--dry-run; shift;;
  *) echo "unknown arg $1"; exit 2;; esac; done
: "${FK_FROM:?--from needed}" "${FK_TO:?--to needed}" "${FK_IN:?--in needed}" "${FK_OUT:?--out needed}"
export FK_WORK="${FK_WORK:-$FK_OUT/.work}"
for step in build recon2 files enrich split ops; do
  echo "== $step ($(date +%H:%M:%S))"; python3 "$HERE/$step.py" | tail -3
done
if [[ -n "$LOAD" ]]; then
  A=$(python3 -c "import sys; sys.path.insert(0,'$HERE'); import config; print(config.FULFIL_A)")
  echo "== load_to_supabase $DRY"
  python3 "$HERE/load_to_supabase.py" --m1 "$FK_WORK/m1.pkl" --fulfil-a "$A" --returns "$FK_IN"/fk_returns_*.xlsx --from "$FK_FROM" --to "$FK_TO" $DRY
fi
echo "== done: outputs in $FK_OUT"
