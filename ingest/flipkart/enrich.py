import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from config import *
import pandas as pd, numpy as np
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'files.py')).read().split('def legend')[0])   # helpers: track, style, num, OUT
F=FULFIL
x=pd.ExcelFile(F); sh={s:x.parse(s,dtype=object) for s in x.sheet_names}
def prep(df):
    df=df[df['Channel Name'].str.startswith('FK_',na=False)|df['Channel Name'].eq('XB_MUM')].copy()
    df['p']=df['Sale Order Item Code'].str.split('-').str[0].str[:-3]; return df
# Unicommerce sale-order exports for months BEFORE the window (uc_early_*.csv), to place returns on older orders
EF=files('uc_early_*.csv',required=False)
EARLY=(pd.Timestamp(pd.concat([pd.read_csv(f,dtype=str,usecols=['Order Date as dd/mm/yyyy hh:MM:ss']) for f in EF]).iloc[:,0].pipe(pd.to_datetime,dayfirst=True,errors='coerce').min()).strftime('%b')+'-'+(FROM-pd.offsets.MonthBegin(1)).strftime('%b')) if EF else ''
E=prep(pd.concat([pd.read_csv(f,dtype=str,low_memory=False) for f in EF])) if EF else None
U=prep(pd.concat([pd.read_csv(f,dtype=str,low_memory=False) for f in files('uc_sale_orders*.csv')]))
ALL=pd.concat([U,E] if E is not None else [U]).drop_duplicates('Sale Order Item Code')
# Seller Hub > Returns > Self Ship Returns > In Progress exports (fk_ssr_*.csv), optional
SF=files('fk_ssr_*.csv',required=False)
ssr=pd.concat([pd.read_csv(f,dtype=str) for f in SF]) if SF else pd.DataFrame(columns=['Return ID','Return Action','Shipment Status','New Order Item Id'])
ssr['return_id']='RI:'+ssr['Return ID']; ssr=ssr.drop_duplicates('return_id')
ssr=ssr[['return_id','Return Action','Shipment Status','New Order Item Id']].rename(columns={'Return Action':'sh_return_action','Shipment Status':'sh_shipment_status','New Order Item Id':'sh_new_order_item_id'})
m=pd.read_pickle(M1)
def rr(x):
    if pd.isna(x.evidence_reasons): return 0.0
    return sum(float(a) for r,a in zip(str(x.evidence_reasons).split(';'),str(x.evidence_amounts).split(';')) if 'Return Recovery' in r and a.strip() not in ('nan',''))
m['fk_return_recovery_debited']=m.apply(rr,axis=1)
rec=m.drop_duplicates('order_item_id').set_index('order_item_id').fk_return_recovery_debited
cmap={'Display Order Code':'order_id','Order Date as dd/mm/yyyy hh:MM:ss':'order_date','Facility':'uc_facility','Shipping Package Status Code':'uc_pkg_status',
      'Shipping Tracking Status':'uc_tracking_status','Shipping provider':'uc_courier','Tracking Number':'uc_awb','Dispatch Date':'uc_dispatch_date','Return Date':'uc_return_date'}
for s in [k for k in sh if k[:2] in ('G3','G4','G5','G6')]:
    g=sh[s]; g['p']=g.order_item_id.astype(str).str[:-3]
    mm=g[['return_id','p','sku']].merge(ALL,on='p',how='left'); mm['ok']=mm.sku.eq(mm['Item SKU Code'])
    mm=mm.sort_values('ok',ascending=False).drop_duplicates('return_id').set_index('return_id')
    pre=g.order_id.isna()
    for a,b in cmap.items():
        g.loc[pre,b]=g.loc[pre,'return_id'].map(mm[a])
    g['uc_courier_status']=g.return_id.map(mm['Shipping Courier Status'])
    g['uc_reverse_pickup_code']=g.return_id.map(mm['Reverse Pickup Code'])
    found=g.return_id.map(mm['Sale Order Item Code']).notna()
    g['order_in_scope']=np.where(~pre,MONTHS+' order',np.where(found,'Order before '+BEFORE+' (found in Unicommerce'+(' '+EARLY if EARLY else '')+' export)','Order before '+BEFORE+(': not found in Unicommerce '+EARLY if EARLY else ': Unicommerce not pulled yet')))
    g=g.merge(ssr,on='return_id',how='left')
    g['sh_checked']=np.where(g.sh_shipment_status.notna(),'Seller Hub Self Ship Returns In Progress, '+PREPARED,'Not checked yet (other locations)')
    if s.startswith('G4'):
        def act(x):
            fac='Factory Noida (MTO) ' if x.uc_courier=='FAC_GNOD' else ''
            cs=str(x.uc_courier_status)
            if pd.isna(x.uc_pkg_status): return 'Not found in Unicommerce: Ops to check manually'
            if cs=='UD-NOT PICKED' or x.uc_tracking_status=='PICKUP_FAILED': return fac+'Courier never picked up: product likely still in our facility. Ops to locate and mark.'
            if cs=='DL-RTO': return fac+'Courier says delivered back to origin, not received in Unicommerce: Ops to check warehouse / get courier POD'
            if cs.startswith('LT'): return fac+'Courier marked lost: raise lost-shipment claim'
            if cs=='DL-DELIVERED' or x.uc_pkg_status=='DELIVERED': return fac+'Courier says delivered to customer but Flipkart has RTO: get POD, raise Flipkart ticket'
            if pd.to_numeric(x.return_age_days,errors='coerce')>30: return fac+'RTO in transit >30 days: chase courier with AWB; lost-shipment claim if not traced'
            return fac+'RTO in transit: watch'
        g['ops_action']=g.apply(act,axis=1)
    if s.startswith('G5'):
        g['fk_return_recovery_debited']=g.order_item_id.astype(str).map(rec)
        g['why_open']=np.where(g.sh_shipment_status.eq('start'),'Reverse pickup not started per Seller Hub: product still with customer',
                       np.where(g.uc_return_date.notna(),'Unicommerce shows returned: acknowledge on Flipkart','Reverse pickup status not checked; not received in Unicommerce'))
    tr=[c for c in TRACK if c in g]; g=g[[c for c in g if c not in tr+['p']]+tr]
    sh[s]=g
    print(s,len(g),g.order_in_scope.value_counts().to_dict(), g.sh_checked.value_counts().to_dict())
    if s.startswith('G4'): print(g.ops_action.value_counts().to_string())
rm=sh['Read me']
rm.iloc[0,1]='Flipkart order items placed '+PERIOD+'; open returns from Seller Hub Returns report (requests '+MONTHS+').'+(' Returns on earlier orders matched to Unicommerce '+EARLY+' export ('+PREPARED+').' if EARLY else '')
with pd.ExcelWriter(F,engine='openpyxl') as w:
    for n,d in sh.items(): d.to_excel(w,sheet_name=n,index=False)
style(F)
