"""Load a Flipkart recon run into Supabase (tables from supabase/migrations).

Inputs (local, never committed): the m1 order-item master pickle from recon2.py,
the Fulfilment Recon A workbook (gap tabs with team columns), the Seller Hub returns
reports. Writes through the Supabase REST API with the service role key.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
Usage: python3 load_to_supabase.py --m1 m1.pkl --fulfil-a A.xlsx --returns r1.xlsx r2.xlsx \
          --from 2026-09-01 --to 2026-10-31 [--dry-run]
"""
import argparse, json, os, sys, math, urllib.request, urllib.error
import pandas as pd

def clean(v):
    if v is None: return None
    if isinstance(v, float) and math.isnan(v): return None
    if isinstance(v, pd.Timestamp): return v.isoformat()
    if pd.isna(v) if not isinstance(v, (list, dict)) else False: return None
    return v

def blank(v):
    v = str(v).strip()
    return None if v in ('', 'nan', 'NaT', 'None') else v

def ts(v):
    t = pd.to_datetime(v, errors='coerce')
    return None if pd.isna(t) else t.isoformat()

def num(v):
    x = pd.to_numeric(v, errors='coerce')
    return None if pd.isna(x) else round(float(x), 2)

class Rest:
    def __init__(self, dry):
        self.dry = dry
        self.url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        self.key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
        if not dry and not (self.url and self.key):
            sys.exit('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or use --dry-run)')
    def call(self, method, table, rows=None, params='', prefer='return=representation'):
        if self.dry:
            print(f'[dry-run] {method} {table} {params} rows={len(rows) if rows else 0}')
            return [{'id': 0}] if rows else []
        req = urllib.request.Request(f'{self.url}/rest/v1/{table}{params}', method=method,
              data=json.dumps(rows).encode() if rows is not None else None,
              headers={'apikey': self.key, 'Authorization': f'Bearer {self.key}',
                       'Content-Type': 'application/json', 'Prefer': prefer})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                b = r.read(); return json.loads(b) if b else []
        except urllib.error.HTTPError as e:
            sys.exit(f'{method} {table} failed: HTTP {e.code} {e.read().decode()[:500]}')
    def upsert(self, table, rows, on_conflict, chunk=1000):
        for i in range(0, len(rows), chunk):
            self.call('POST', table, rows[i:i+chunk], f'?on_conflict={on_conflict}',
                      'resolution=merge-duplicates,return=minimal')
        print(f'{table}: {len(rows)} rows')

# Default owners per Ops task (latest Ops sheet, ops.py OWN); T07/T12/T17 are watch-only
OWNER = {**{k: 'Anant' for k in ['T01','T11','T15']}, **{k: 'Rajkumar' for k in ['T02','T03','T04','T08','T19']},
         **{k: 'Kannan / Ram' for k in ['T05','T06','T13','T14','T16','T20']}, **{k: 'Pooja' for k in ['T09','T10','T18','T21']},
         **{k: 'No action needed' for k in ['T07','T12','T17']}}

def task_code(g, r):
    """Same split of gap tabs into Ops tasks T01-T20 as ops.py."""
    fixed = {'G1': 'T09', 'G2': 'T10', 'G3': 'T01', 'G5': 'T11', 'G6': 'T12', 'G7': 'T13'}
    if g in fixed: return fixed[g]
    if g == 'G4':
        oa = str(getattr(r, 'ops_action', '') or '')
        for k, c in [('never picked up','T02'), ('delivered back to origin','T03'), ('>30 days','T04'), ('marked lost','T05'),
                     ('delivered to customer','T06'), ('in transit: watch','T07'), ('Not found in Unicommerce','T08')]:
            if k in oa: return c
        return None
    t = str(getattr(r, 'recon_tag', '') or '')[:3]
    if g == 'G8': return {'F50':'T14','F33':'T15','F51':'T16','F60':'T17','F11':'T18'}.get(t)
    if g == 'G9': return 'T20' if t in ('F90','F91') else 'T19'
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--m1', required=True); ap.add_argument('--fulfil-a', required=True)
    ap.add_argument('--returns', nargs='*', default=[])
    ap.add_argument('--from', dest='pfrom', required=True); ap.add_argument('--to', dest='pto', required=True)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(); api = Rest(a.dry_run)
    m = pd.read_pickle(a.m1).drop_duplicates('order_item_id')
    sf = api.call('POST', 'recon_source_files', [{'source': 'flipkart_recon_m1', 'file_name': os.path.basename(a.m1),
          'period_from': a.pfrom, 'period_to': a.pto, 'row_count': len(m)}])[0]['id']
    run = api.call('POST', 'recon_runs', [{'channel': 'flipkart', 'order_period_from': a.pfrom, 'order_period_to': a.pto}])[0]['id']

    api.upsert('recon_marketplace_order_items', [dict(channel='flipkart', order_item_id=str(r.order_item_id), order_id=r.order_id,
        order_date=ts(r.order_date), sku=clean(r.sku), fulfilment_type=clean(r.fulfilment_type), order_item_status=clean(r.order_item_status),
        dispatched_date=ts(r.dispatched_date), delivery_date=ts(r.order_delivery_date), cancellation_date=ts(r.order_cancellation_date),
        awb=clean(r.fk_awb), item_value=num(r.fk_item_value), source_file_id=sf) for r in m.itertuples()], 'channel,order_item_id')

    u = m[m.uc_sale_order_code.notna()]
    api.upsert('recon_oms_order_items', [dict(sale_order_item_code=f'{r.uc_sale_order_code}|{r.order_item_id}', display_order_code=r.order_id,
        channel_name=clean(r.uc_channel), facility=clean(r.uc_facility), sku=clean(r.uc_sku), item_status=clean(r.uc_item_status),
        package_status=clean(r.uc_pkg_status), tracking_status=clean(r.uc_tracking_status), courier=clean(r.uc_courier), awb=clean(r.uc_awb),
        invoice_code=clean(r.uc_invoice), selling_price=num(r.uc_selling_price), dispatch_date=ts(r.uc_dispatch_date),
        delivery_time=ts(r.uc_delivery_time), return_date=ts(r.uc_return_date), source_file_id=sf) for r in u.itertuples()], 'sale_order_item_code')

    sl = []
    for r in m[m.evidence_amounts.fillna('').str.strip().ne('')].itertuples():   # items with no ledger transaction get no lines
        parts = [str(getattr(r, c)).split(' ; ') for c in ['evidence_neft_utr','evidence_payment_dates','evidence_amounts','evidence_reasons','evidence_txn_status']]
        for i, (utr, d, amt, rs, st) in enumerate(zip(*parts), 1):
            sl.append(dict(channel='flipkart', order_item_id=str(r.order_item_id), txn_no=i, amount=num(amt),
                reason=blank(rs), txn_status=blank(st), payment_date=(blank(d) or '')[:10] or None,
                neft_utr=blank(utr), source_file_id=sf))
    api.upsert('recon_settlement_lines', sl, 'channel,order_item_id,txn_no,neft_utr')

    if a.returns:
        import importlib.util
        spec = importlib.util.spec_from_file_location('load', os.path.join(os.path.dirname(__file__), 'load.py'))
        ld = importlib.util.module_from_spec(spec); spec.loader.exec_module(ld)
        rr = pd.concat([ld.simple(p, 'Returns') for p in a.returns]).drop_duplicates('return_id')
        api.upsert('recon_returns', [dict(channel='flipkart', return_id=r.return_id, order_item_id=str(r.order_item_id), return_type=clean(r.return_type),
            return_status=clean(r.return_status), reason=clean(r.return_reason), sub_reason=clean(r.return_sub_reason), expectation=clean(r.return_expectation),
            result=clean(r.return_result), approval_date=(ts(r.return_approval_date) or '')[:10] or None,
            completion_date=(ts(pd.to_datetime(r.return_completion_date, dayfirst=True, errors='coerce')) or '')[:10] or None,
            reverse_tracking_id=clean(r.reverse_logistics_tracking_id), source_file_id=sf) for r in rr.itertuples()], 'channel,return_id')

    x = pd.ExcelFile(a.fulfil_a); gaps = {}
    tasks = []
    for s in x.sheet_names:
        if not (s[:1] == 'G' and s[1:2].isdigit()): continue
        d = x.parse(s, dtype=str); g = s[:2]
        for r in d.itertuples():
            oi = getattr(r, 'order_item_id', None); rid = getattr(r, 'return_id', None) if 'return_id' in d else None
            if g in ('G1','G2','G7','G8','G9') and oi: gaps.setdefault(str(oi), g)
            tasks.append(dict(channel='flipkart', gap_tab=g, order_item_id=clean(oi), return_id=clean(rid) if g in ('G3','G4','G5','G6') else None,
                team=r.team, owner_name=OWNER.get(task_code(g, r)), location=clean(r.location), what_to_check=clean(r.what_to_check), what_to_confirm=clean(r.what_to_confirm),
                first_seen_run_id=run, last_seen_run_id=run))
    # keep teams' own updates: insert new tasks, only refresh last_seen on existing ones
    api.upsert('recon_tasks', tasks, 'channel,gap_tab,order_item_id,return_id')

    def rec(r):
        if pd.isna(r.evidence_reasons): return None
        v = sum(float(x) for rs, x in zip(str(r.evidence_reasons).split(';'), str(r.evidence_amounts).split(';')) if 'Return Recovery' in rs and x.strip() not in ('nan', ''))
        return round(v, 2) or None
    api.upsert('recon_results', [dict(run_id=run, channel='flipkart', order_item_id=str(r.order_item_id), oms_sale_order_item_code=clean(r.uc_sale_order_code),
        match_type=clean(r.uc_match), payout_tag=clean(r.payout_tag), recon_tag=clean(r.recon_tag), gap_tab=gaps.get(str(r.order_item_id)),
        amount_settled=num(r.fk_amount_settled), return_recovery=rec(r), value_ref=num(r.value_ref)) for r in m.itertuples()], 'run_id,channel,order_item_id')

if __name__ == '__main__':
    main()
