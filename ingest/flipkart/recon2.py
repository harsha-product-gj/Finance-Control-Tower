import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from config import *
from load import *
import pandas as pd, numpy as np
num=lambda x: pd.to_numeric(x,errors='coerce').fillna(0)
dt=lambda x: pd.to_datetime(x,errors='coerce')
# ---------------- Flipkart
o=pd.concat([simple(f,'Orders') for f in files('fk_orders_*.xlsx')]).drop_duplicates('order_item_id')
p=pd.concat([pnl(f) for f in files('fk_pnl_*.xlsx')]); p=p[p['Order Item ID'].notna()].drop_duplicates('oi')
r=pd.concat([simple(f,'Returns') for f in files('fk_returns_*.xlsx')]).drop_duplicates('return_id')
s=pd.concat([settled(f) for f in SETTLED])
# ---------------- Unicommerce
U=pd.concat([pd.read_csv(f,dtype=str,low_memory=False) for f in files('uc_sale_orders*.csv')]).drop_duplicates()
CR=pd.concat([pd.read_csv(f,dtype=str) for f in files('uc_courier_returns*.csv')]).drop_duplicates()
RP=pd.concat([pd.read_csv(f,dtype=str) for f in files('uc_reverse_pickup*.csv')]).drop_duplicates()
U=U.merge(CR[['Shipping Package Code','Return Delivery Date','Putaway Status','Putaway Date','Return Facility']].drop_duplicates('Shipping Package Code'),on='Shipping Package Code',how='left')
U['oid']=U['Display Order Code'].str.strip(); U['usku']=U['Item SKU Code'].str.strip()
ucols={'Channel Name':'uc_channel','Facility':'uc_facility','Sale Order Item Status':'uc_item_status','Shipping Package Status Code':'uc_pkg_status',
 'Shipping provider':'uc_courier','Tracking Number':'uc_awb','Shipping Tracking Status':'uc_tracking_status','Dispatch Date':'uc_dispatch_date',
 'Delivery Time':'uc_delivery_time','Return Date':'uc_return_date','Return Delivery Date':'uc_rto_delivered','Putaway Status':'uc_rto_putaway','Putaway Date':'uc_rto_putaway_date',
 'Invoice Code':'uc_invoice','Selling Price':'uc_selling_price','usku':'uc_sku','Sale Order Code':'uc_sale_order_code'}
Uk=U.drop_duplicates(['oid','usku'])
# ---------------- order base
b=o[['order_item_id','order_id','order_date','fulfilment_type','order_item_status','sku','fsn','quantity','dispatched_date','order_delivery_date','order_cancellation_date','cancellation_reason','delivery_tracking_id']].copy()
b['fk_awb']=b.delivery_tracking_id.str.replace('DTr:','',regex=False)
b=b.drop(columns='delivery_tracking_id')
b['k']=b.order_id.str.strip()+'|'+b.sku.str.strip()
# Flipkart re-creates order items (…101, …102) when an item is rejected/held; Unicommerce keeps one line per unit with a rounded ID.
# Pair Flipkart items to Unicommerce lines within the same order+SKU, most-progressed Flipkart item first.
RANK={'DELIVERED':0,'RETURNED':1,'RETURN_REQUESTED':2,'SHIPPED':3,'READY_TO_SHIP':4,'APPROVED':5,'APPROVAL_HOLD':6,'CANCELLED':7,'REJECTED':8}
b['_r']=np.where(b.dispatched_date.notna(),0,10)+b.order_item_status.map(RANK).fillna(9)
b=b.sort_values(['k','_r','order_item_id']); b['j']=b.groupby('k').cumcount()
Us=U.sort_values(['oid','usku','Sale Order Item Code']).copy(); Us['k']=Us.oid+'|'+Us.usku; Us['j']=Us.groupby('k').cumcount()
m1=b.merge(Us[['k','j']+list(ucols)].rename(columns=ucols),on=['k','j'],how='left')
m1['uc_match']=np.where(m1.uc_item_status.notna(),'Order ID + SKU','')
# fallback: order ID only, for orders whose Unicommerce SKU differs (e.g. size)
Uo=Us[~Us.k.isin(b.k)].copy(); Uo['j']=Uo.groupby('oid').cumcount()
miss=m1.uc_match.eq('')
mm=m1.loc[miss,['order_id','_r','order_item_id']].copy(); mm['ord']=range(len(mm))
mm=mm.sort_values(['order_id','_r','order_item_id']); mm['j']=mm.groupby('order_id').cumcount()
fb=mm.merge(Uo[['oid','j']+list(ucols)].rename(columns=ucols),left_on=['order_id','j'],right_on=['oid','j'],how='left').sort_values('ord')
for c in ucols.values(): m1.loc[miss,c]=fb[c].values
m1.loc[miss&m1.uc_item_status.notna(),'uc_match']='Order ID only (SKU differs)'
sib=m1.groupby('order_id').uc_item_status.transform(lambda x:x.notna().any())
m1.loc[m1.uc_match.eq('')&sib,'uc_match']='Superseded Flipkart line (sibling item matched)'
m1.loc[m1.uc_match.eq(''),'uc_match']='Not found in Unicommerce'
m1['sku_mismatch']=np.where(m1.uc_match.str.startswith('Order ID only'),'FK '+m1.sku.astype(str)+' vs UC '+m1.uc_sku.astype(str),'')
m1=m1.drop(columns=['_r','j'])
# ---------------- P&L join + evidence
P={'Accounted Net Sales (Seller Price)':'fk_net_sale','Total Expenses (INR)':'fk_fees_taxes','Bank Settlement [Projected] (INR)#2':'fk_projected_payout',
   'Amount Settled (INR)':'fk_amount_settled','Amount Pending (INR)':'fk_amount_pending','Order Status':'fk_pnl_status','Mode of Payment':'pay_mode','Order Item Value':'fk_item_value'}
pp=p.rename(columns=P)
for c in ['fk_net_sale','fk_fees_taxes','fk_projected_payout','fk_amount_settled','fk_amount_pending','fk_item_value']: pp[c]=num(pp[c]).round(2)
def ev(row,field):
    out=[]
    for i in range(1,6):
        a=row.get(f'Transaction-{i}|Transaction Amount')
        if pd.notna(a) and str(a).strip() not in ('','nan','NA'):
            out.append(str(row.get(f'Transaction-{i}|{field}')))
    return ' ; '.join(out)
for fld,col in [('NEFT ID','evidence_neft_utr'),('Payment Date','evidence_payment_dates'),('Transaction Amount','evidence_amounts'),('Reason','evidence_reasons'),('Current Status','evidence_txn_status')]:
    pp[col]=pp.apply(lambda r_: ev(r_,fld),axis=1)
pp['older_txns']=pp.get('Older Transactions')
m1=m1.merge(pp[['oi']+list(P.values())+['evidence_neft_utr','evidence_payment_dates','evidence_amounts','evidence_reasons','evidence_txn_status','older_txns']],left_on='order_item_id',right_on='oi',how='left').drop(columns='oi')
# Oct settled-transactions cross-reference
so=s.groupby('oi').agg(oct_neft=('NEFT ID',lambda x:' ; '.join(sorted(set(map(str,x))))),oct_pay_dates=('Payment Date',lambda x:' ; '.join(sorted(set(map(str,x))))),oct_bank_value=('Bank Settlement Value (Rs.)  = SUM(J:R)',lambda x: round(num(x).sum(),2)),oct_invoice=('Invoice ID','first')).reset_index()
m1=m1.merge(so,left_on='order_item_id',right_on='oi',how='left').drop(columns='oi')
# ---------------- returns (latest per item)
r['req_d']=dt(r.return_requested_date); r['appr_d']=dt(r.return_approval_date)
rl=r.sort_values('req_d').drop_duplicates('order_item_id',keep='last')
RC=['return_id','return_type','return_status','return_reason','return_sub_reason','return_expectation','return_result','return_approval_date','return_completion_date','reverse_logistics_tracking_id']
m1=m1.merge(rl[['order_item_id']+RC],on='order_item_id',how='left')
m1['return_age_days']=(TODAY-dt(m1.return_approval_date)).dt.days
# ---------------- payout tags
lag=(dt(s[num(s['Sale Amount (Rs.)'])>0]['Payment Date'])-dt(s[num(s['Sale Amount (Rs.)'])>0]['Dispatch Date'])).dt.days.dropna()
OVERDUE=int(lag.quantile(.95))+7
m1['days_since_dispatch']=(TODAY-dt(m1.dispatched_date)).dt.days
FKDEL=m1.order_delivery_date.notna()|m1.order_item_status.eq('DELIVERED')
UCDEL=m1.uc_pkg_status.eq('DELIVERED')|m1.uc_tracking_status.eq('DELIVERED_TO_CUSTOMER')
m1['fk_delivered']=np.where(FKDEL,'Yes','No'); m1['uc_delivered']=np.where(UCDEL,'Yes','No')
def ptag(x):
    if x.uc_match.startswith('Superseded') and pd.isna(x.dispatched_date) and abs(x.fk_amount_settled if pd.notna(x.fk_amount_settled) else 0)<=10: return 'P5 No payout due: superseded Flipkart line (never shipped)'
    if pd.isna(x.fk_pnl_status): return 'P0 Not in Flipkart P&L ledger'
    st,pd_,pj,pe=x.fk_amount_settled,x.fk_amount_pending,x.fk_projected_payout,x.order_item_status
    if pe in ('CANCELLED','REJECTED') and abs(pj)<=10 and abs(st)<=10: return 'P5 No payout due: cancelled before dispatch'
    if pd_>10:
        if st>10: return 'P2 Part paid, balance pending'
        return 'P3 Unpaid: overdue (>%d days from dispatch)'%OVERDUE if (x.days_since_dispatch or 0)>OVERDUE else 'P3 Unpaid: within normal payout cycle'
    if st>10: return 'P1 Paid in full'
    if abs(pj)<=10 and abs(st)<=10:
        if x.return_type=='courier_return' and x.fk_delivered=='Yes' or (x.return_type=='courier_return' and x.uc_delivered=='Yes'): return 'P4 Zero payout: delivered but cancelled/RTO on Flipkart (dispute)'
        if x.return_type=='courier_return': return 'P5 No payout due: RTO'
        if x.return_type=='customer_return': return 'P5 No payout due: customer return/refund'
        if pe in ('APPROVAL_HOLD','READY_TO_SHIP','APPROVED'): return 'P6 Not yet dispatched'
        return 'P4 Zero payout: check'
    if st< -10: return 'P4 Net recovery by Flipkart (charges on cancelled/returned order)'
    return 'P4 Zero payout: check'
m1['payout_tag']=m1.apply(ptag,axis=1)
m1['payout_tag']=np.where(m1.fulfilment_type.eq('FBF')&m1.payout_tag.str.startswith('P0'),'P0 Not in Flipkart P&L ledger (FBF)',m1.payout_tag)
m1['payout_check']=np.select([m1.payout_tag.str.startswith('P1')&m1.evidence_neft_utr.ne(''),m1.payout_tag.str.startswith('P1')],['Verified: NEFT/UTR in Flipkart ledger','Paid per ledger, UTR not listed (see older transactions)'],'')
# ---------------- fulfilment tags
def ftag(x):
    rt,rs,rx=x.return_type,x.return_status,x.return_expectation
    if x.uc_match.startswith('Superseded'):
        if pd.isna(x.dispatched_date) and x.order_item_status in ('CANCELLED','REJECTED','APPROVAL_HOLD','APPROVED','READY_TO_SHIP'): return 'F04 Tallied: superseded Flipkart line (re-created item, never shipped)'
        return 'F91 Extra Flipkart line shipped, no Unicommerce line'
    if x.uc_match=='Not found in Unicommerce':
        if x.fulfilment_type=='FBF': return 'F00 FBF (Flipkart warehouse): not expected in Unicommerce'
        if x.order_item_status in ('CANCELLED','REJECTED') and pd.isna(x.dispatched_date): return 'F01 Tallied: cancelled before dispatch (never reached Unicommerce)'
        return 'F90 Not found in Unicommerce'
    if rt=='courier_return' and rs=='init':
        if x.fk_delivered=='Yes' or x.uc_delivered=='Yes': return 'F20 Delivered, but Flipkart cancelled/RTO with zero payout'
        if x.uc_pkg_status=='RETURNED': return 'F30 RTO received in warehouse, still open on Flipkart'
        return 'F31 RTO not yet back in warehouse'
    if rt=='customer_return' and rs=='init':
        if rx in ('refund_expect','replace_expect','wait_dnt_refund'): return 'F40 Refund/replacement given, product not back'
        return 'F41 Customer return open, waiting on customer'
    if rs=='completed': return 'F03 Tallied: delivered, returned and closed'
    if x.fk_delivered=='Yes' and x.uc_delivered=='Yes':
        if x.payout_tag.startswith('P1'): return 'F10 Tallied: delivered on both, paid'
        if x.payout_tag.startswith('P3 Unpaid: within') or (x.fk_pnl_status=='RETURN_CANCELLED' and (x.days_since_dispatch or 0)<=OVERDUE):
            return 'F13 Delivered, payout not due yet (within %d-day payout cycle)'%OVERDUE
        if x.fk_pnl_status=='RETURN_CANCELLED': return 'F12 Delivered, return cancelled, payout not received'
        if x.order_item_status=='RETURN_REQUESTED' or x.fk_pnl_status=='RETURN_REQUESTED': return 'F42 Delivered, return requested after '+AFTER+' (not in returns report yet)'
        return 'F11 Delivered on both, payout not complete'
    if x.uc_pkg_status in ('RETURNED','RETURN_EXPECTED') or x.uc_tracking_status=='RTO_IN_TRANSIT':
        return 'F33 RTO in Unicommerce, no Flipkart return record yet ('+NEXT+')'
    if x.order_item_status in ('CANCELLED','REJECTED'):
        if x.uc_item_status=='CANCELLED' or pd.isna(x.dispatched_date) and x.uc_pkg_status not in ('DELIVERED','SHIPPED','DISPATCHED'): return 'F02 Tallied: cancelled on both'
        return 'F50 Cancelled on Flipkart, dispatched/active in Unicommerce'
    if x.fk_delivered=='Yes' and x.uc_delivered=='No': return 'F51 Delivered on Flipkart, not delivered in Unicommerce'
    if x.uc_delivered=='Yes' and x.fk_delivered=='No':
        if pd.notna(x.uc_delivered_d) and (TODAY-x.uc_delivered_d).days<=3: return 'F60 In progress (delivered in Unicommerce in the last 3 days; Flipkart not updated yet)'
        return 'F52 Delivered in Unicommerce, not on Flipkart'
    if rs=='completed': return 'F03 Tallied: return completed'
    if x.order_item_status=='RETURNED' or x.uc_pkg_status=='RETURNED': return 'F32 Returned, check Flipkart closure'
    return 'F60 In progress (not yet delivered)'
m1['uc_delivered_d']=dt(m1.uc_delivery_time).dt.normalize()
m1['recon_tag']=m1.apply(ftag,axis=1)
m1=m1.drop(columns='uc_delivered_d')
m1['value_ref']=np.where(num(m1.fk_item_value)>0,num(m1.fk_item_value),num(m1.uc_selling_price))
m1.to_pickle(M1); open(WORK+'overdue_days.txt','w').write(str(OVERDUE))
print(m1.payout_tag.value_counts()); print(m1.recon_tag.value_counts()); print(m1.uc_match.value_counts()); print(OVERDUE)
