"""Load a RetailEZ (Amazon Vendor Central) recon run into Supabase.

Input: the frames pickle written by the RetailEZ recon builder (export_frames.py in the project
scripts): Vendor Central payments + remittance lines, Odoo invoices, PO headers, VC returns,
Unicommerce REZ_DF dispatches and the owner tasks R01..Rnn with their item tables.
Tables: supabase/migrations/20261207000000_retailez_recon.sql. Each load creates a recon_runs row
with channel 'retailez'; --run-id reloads an existing run in place.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
Usage: python3 load_to_supabase.py --frames rez_frames.pkl [--run-id N] [--dry-run]
"""
import argparse, json, math, os, pickle, sys, urllib.error, urllib.request
import pandas as pd

def val(v):
    if v is None: return None
    if isinstance(v, (pd.Timestamp,)):
        return None if pd.isna(v) else v.isoformat()
    if hasattr(v, 'item') and not isinstance(v, (str, bytes)):
        v = v.item()
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)): return None
    try:
        if pd.isna(v): return None
    except (TypeError, ValueError):
        pass
    return v

def day(v):
    t = pd.to_datetime(v, errors='coerce', dayfirst=True) if isinstance(v, str) else pd.to_datetime(v, errors='coerce')
    return None if pd.isna(t) else t.date().isoformat()

def ts(v):
    t = pd.to_datetime(v, errors='coerce')
    return None if pd.isna(t) else t.isoformat()

def num(v, nd=2):
    x = pd.to_numeric(v, errors='coerce')
    return None if pd.isna(x) else round(float(x), nd)

def txt(v):
    v = val(v)
    if v is None: return None
    s = str(v).strip()
    return None if s in ('', 'nan', 'NaT', 'None') else s

class Rest:
    def __init__(self, dry):
        self.dry = dry
        self.url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        self.key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
        if not dry and not (self.url and self.key):
            sys.exit('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or use --dry-run)')
    def call(self, method, table, rows=None, params='', prefer='return=representation'):
        if self.dry:
            json.dumps(rows, allow_nan=False)
            print(f'[dry-run] {method} {table} {params} rows={len(rows) if isinstance(rows, list) else (1 if rows else 0)}')
            return [{'id': 0}]
        req = urllib.request.Request(f'{self.url}/rest/v1/{table}{params}', method=method,
              data=json.dumps(rows).encode() if rows is not None else None,
              headers={'apikey': self.key, 'Authorization': f'Bearer {self.key}',
                       'Content-Type': 'application/json', 'Prefer': prefer})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                b = r.read(); return json.loads(b) if b else []
        except urllib.error.HTTPError as e:
            sys.exit(f'{method} {table} failed: HTTP {e.code} {e.read().decode()[:500]}')
    def insert(self, table, rows, chunk=1000):
        for i in range(0, len(rows), chunk):
            self.call('POST', table, rows[i:i + chunk], '', 'return=minimal')
        print(f'{table}: {len(rows)} rows')

TABLES = ['rez_task_items', 'rez_tasks', 'rez_df_orders', 'rez_returns', 'rez_pos', 'rez_invoices', 'rez_remittance_lines', 'rez_payments']

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', required=True)
    ap.add_argument('--run-id', type=int)
    ap.add_argument('--dry-run', action='store_true')
    a = ap.parse_args()
    F = pickle.load(open(a.frames, 'rb'))
    api = Rest(a.dry_run)
    pfrom, pto = F['period']
    asof = pd.Timestamp(F['asof']).date().isoformat()

    if a.run_id:
        run_id = a.run_id
        for t in TABLES: api.call('DELETE', t, None, f'?run_id=eq.{run_id}', 'return=minimal')
    else:
        run_id = api.call('POST', 'recon_runs', [{'channel': 'retailez', 'order_period_from': pfrom, 'order_period_to': pto,
                                                   'notes': f'RetailEZ recon, data as of {asof}'}])[0]['id']
    print('run', run_id)

    p = F['p']
    api.insert('rez_payments', [dict(run_id=run_id, payment_no=txt(r['Payment Number']), payment_date=day(r['Payment Date']),
        amount=num(r['Amount']), payment_type=txt(r.get('Payment Type')), payment_status=txt(r.get('Payment Status'))) for _, r in p.iterrows()])

    i = F['i']
    api.insert('rez_remittance_lines', [dict(run_id=run_id, payment_no=txt(r['Payment Number']), payment_date=day(r['Payment Date']),
        invoice_no=txt(r['Invoice Number']), invoice_date=day(r['Invoice Date']), txn_type=txt(r.get('Transaction type')),
        txn_description=txt(r.get('Transaction Description')), reference=txt(r.get('Reference Details')), category=r['Category'],
        state=txt(r.get('State')), df_warehouse=txt(r.get('DF warehouse')), po=txt(r.get('PO')),
        invoice_amount=num(r['Invoice Amount']), amount_paid=num(r['Amount Paid']),
        days_to_pay=None if pd.isna(r['Days invoice->paid']) else int(r['Days invoice->paid'])) for _, r in i.iterrows()])

    o = F['o']
    api.insert('rez_invoices', [dict(run_id=run_id, invoice_no=r['name'], move_type=txt(r['move_type']), stream=r['Stream'], state=txt(r['State']),
        odoo_ref=txt(r['ref']), odoo_so=txt(r['invoice_origin']), invoice_date=day(r['invoice_date']), due_date=day(r['invoice_date_due']),
        taxable=num(r['amount_untaxed']), total=num(r['amount_total']), paid_vc=num(r['Paid on VC (2 Sep-30 Nov)']),
        last_payment_date=day(r['Last VC payment']), open_amount=num(r['Open']),
        days_overdue=None if pd.isna(r['Days overdue']) else int(r['Days overdue']), recon_status=r['Recon status'],
        odoo_payment_state=txt(r['payment_state'])) for _, r in o.iterrows()])

    po = F['po']
    api.insert('rez_pos', [dict(run_id=run_id, account=r['Account'], po=r['PO'], order_date=day(r['order_date']), status=txt(r['status']),
        ship_to=txt(r['ship_to']), window_end=txt(r['window_end']), requested_units=int(r['requested_units']), accepted_units=int(r['accepted_units']),
        received_units=int(r['received_units']), cancelled_units=int(r['cancelled_units']), requested_cost=num(r['requested_cost']),
        accepted_cost=num(r['accepted_cost']), received_cost=num(r['received_cost'])) for _, r in po.iterrows()])

    rt = F['rt']
    api.insert('rez_returns', [dict(run_id=run_id, return_id=txt(r['Return ID']), return_date=day(r['Return date']),
        shipment_request_id=txt(r['Shipment Request ID']), authorization_id=txt(r['Authorization ID']), vendor_code=txt(r['Vendor code']),
        system_ref_no=txt(r['System Ref no']).removesuffix('.0') if txt(r['System Ref no']) else None, warehouse=txt(r['Warehouse']), quantity=int(r['Return quantity']),
        total_cost=num(r['Total cost'])) for _, r in rt.iterrows()])

    w = F['w']
    api.insert('rez_df_orders', [dict(run_id=run_id, sale_order_item_code=txt(r['Sale Order Item Code']), order_code=txt(r['Display Order Code']),
        channel_name=txt(r['Channel Name']), state=txt(r['State']), order_date=ts(r['Order Date']), dispatch_date=ts(r['Dispatch Date']),
        sku=txt(r['Item SKU Code']), total_price=num(r['Total Price']), invoice_code=txt(r['Invoice Code']),
        item_status=txt(r['Sale Order Item Status']), tracking_no=txt(r['Tracking Number'])) for _, r in w.iterrows()])

    tasks, items = [], []
    for n, t in enumerate(F['tasks'], 1):
        df = t['df']
        amt = pd.to_numeric(df[t['valcol']], errors='coerce')
        owner = t['owner']
        tasks.append(dict(run_id=run_id, task_id=t['task_id'], title=t['title'], owner_name=owner, priority=t['priority'],
            due_date=day(t['due']) if t['due'] not in ('—', None) else None, description=t['desc'], what_to_check=t['check'],
            where_to_check=t['where'], what_to_fill=t['fill'], items=len(df), value=round(float(amt.abs().sum()), 2),
            status='No action needed' if t['task_id'] == 'R13' else 'Not started', sort_order=n))
        date_col = next((c for c in df.columns if 'date' in c.lower()), None)
        for k, (_, r) in enumerate(df.iterrows()):
            details = {c: val(r[c]) for c in df.columns}
            items.append(dict(run_id=run_id, task_id=t['task_id'], item_ref=txt(r[df.columns[0]]), item_type=df.columns[0],
                item_date=day(r[date_col]) if date_col else None, amount=num(amt.iloc[k]), details=details,
                status='No action needed' if t['task_id'] == 'R13' else 'Not started', owner_name=owner))
    api.insert('rez_tasks', tasks)
    api.insert('rez_task_items', items)
    print('done, run', run_id)

if __name__ == '__main__':
    main()
