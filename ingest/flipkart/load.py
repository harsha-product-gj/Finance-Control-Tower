import pandas as pd, numpy as np, re
from config import D
def clean(s): return s.astype(str).str.replace('"','').str.replace('SKU:','').str.replace('OI:','').str.strip()
def settled(path):
    raw=pd.read_excel(path,sheet_name='Orders',header=None)
    h=raw.iloc[1].tolist(); h2=raw.iloc[2].tolist()
    cols=[]
    for i,(a,b) in enumerate(zip(h,h2)):
        n=str(a).strip() if str(a)!='nan' else ''
        if isinstance(b,str) and b.strip(): n=(cols[-1].split('|')[0] if not n else n)+'|'+b.strip().replace('\n',' ')
        cols.append(n.replace('\n',' ') or f'c{i}')
    d=raw.iloc[3:].copy(); d.columns=cols
    d=d[d['Order item ID'].notna()]
    d['oi']=d['Order item ID'].astype(str).str.replace('.0','',regex=False).str.strip()
    return d
def pnl(path):
    raw=pd.read_excel(path,sheet_name='Orders P&L',header=None)
    h=raw.iloc[0].tolist(); h2=raw.iloc[1].tolist(); cols=[]; last=''
    for i,(a,b) in enumerate(zip(h,h2)):
        a=str(a).strip() if str(a)!='nan' else ''
        if a: last=a
        b=str(b).strip() if str(b)!='nan' else ''
        cols.append((last+'|'+b) if b else (a or f'c{i}'))
    seen={}
    for i,c in enumerate(cols):
        if c in seen: cols[i]=c+'#2'
        seen[c]=1
    d=raw.iloc[2:].copy(); d.columns=cols
    d['oi']=d['Order Item ID'].astype(str).str.replace('.0','',regex=False).str.strip()
    return d
def simple(path,sheet):
    d=pd.read_excel(path,sheet_name=sheet,dtype=str)
    for c in ['order_item_id','sku','fsn','return_id','Order Item ID','SKU','FSN']:
        if c in d: d[c]=clean(d[c])
    return d
# Flipkart Orders report: a multi-unit order item appears as several rows (one per status/shipment, e.g. DELIVERED 1 + RETURNED 1).
# Collapse to one row per order_item_id: quantity summed, status = most progressed, status_mix lists every row.
# Across files the first file that has an item wins (use one fresh input folder per run).
ORDER_RANK={'DELIVERED':0,'RETURNED':1,'RETURN_REQUESTED':2,'SHIPPED':3,'READY_TO_SHIP':4,'APPROVED':5,'APPROVAL_HOLD':6,'CANCELLED':7,'REJECTED':8}
def fk_orders(paths):
    d=pd.concat([simple(f,'Orders').assign(_f=i) for i,f in enumerate(paths)],ignore_index=True)
    d=d[d._f==d.groupby('order_item_id')._f.transform('min')].copy()
    d['_q']=pd.to_numeric(d.quantity,errors='coerce').fillna(1)
    d['_r']=np.where(d.dispatched_date.notna(),0,10)+d.order_item_status.map(ORDER_RANK).fillna(9)
    d=d.sort_values(['order_item_id','_r'])
    g=d.groupby('order_item_id',sort=False)
    mix=g.apply(lambda x:'; '.join(f'{s} x{int(q)}' for s,q in zip(x.order_item_status,x._q)),include_groups=False)
    out=g.head(1).set_index('order_item_id')
    out['quantity']=g._q.sum().astype(int).astype(str)
    out['status_rows']=g.size(); out['status_mix']=mix
    return out.reset_index().drop(columns=['_f','_q','_r'])
