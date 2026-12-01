import pandas as pd, numpy as np, re
D='/tmp/claude-0/fk/'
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
