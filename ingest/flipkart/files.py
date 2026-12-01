import sys; sys.path.insert(0,'/tmp/claude-0/work')
from load import *
import pandas as pd, numpy as np, openpyxl
from openpyxl.styles import Font,PatternFill,Alignment
TODAY=pd.Timestamp('2026-11-30')
m=pd.read_pickle('/tmp/claude-0/work/m1.pkl')
V01='/mnt/project-files/finance-control-tower/flipkart-recon/SleepyHug_Flipkart_Recon_v0.1_Oct2026.xlsx'
OUT='/mnt/project-files/finance-control-tower/flipkart-recon/'
num=lambda x: pd.to_numeric(x,errors='coerce').fillna(0)
TRACK=['owner','status','resolution_date','ticket_or_claim_id','remarks']
def track(d):
    d=d.copy()
    for c in TRACK: d[c]='Open' if c=='status' else ''
    return d
def style(path,widths=None):
    wb=openpyxl.load_workbook(path)
    for ws in wb:
        ws.freeze_panes='B2' if ws.title not in ('Read me',) else None
        for c in ws[1]:
            c.font=Font(bold=True,color='FFFFFF'); c.fill=PatternFill('solid',fgColor='1F3A5F'); c.alignment=Alignment(wrap_text=True,vertical='top')
        if ws.max_row>1: ws.auto_filter.ref=ws.dimensions
        for col in ws.columns:
            L=max(len(str(c.value)) if c.value is not None else 0 for c in list(col)[:300])
            ws.column_dimensions[col[0].column_letter].width=min(max(11,L+2),55)
        if ws.title=='Read me':
            ws.column_dimensions['A'].width=60; ws.column_dimensions['B'].width=22; ws.column_dimensions['C'].width=18; ws.column_dimensions['D'].width=90
            for row in ws.iter_rows(min_row=2):
                if row[0].value and str(row[0].value).isupper(): row[0].font=Font(bold=True)
    wb.save(path)
def legend(tags,col):
    g=m.groupby(col).agg(items=('order_item_id','size'),value=('value_ref','sum')).reset_index()
    g['value']=g.value.round()
    return g

# ================= FILE 1: PAYOUT =================
PC=['order_item_id','order_id','order_date','sku','quantity','fulfilment_type','order_item_status','fk_pnl_status','pay_mode','dispatched_date','order_delivery_date',
    'fk_net_sale','fk_fees_taxes','fk_projected_payout','fk_amount_settled','fk_amount_pending','payout_tag','payout_check',
    'evidence_neft_utr','evidence_payment_dates','evidence_amounts','evidence_reasons','evidence_txn_status','older_txns',
    'oct_neft','oct_pay_dates','oct_bank_value','oct_invoice','uc_invoice','recon_tag']
pay=m[PC].sort_values(['payout_tag','order_date'])
act=track(pay[pay.payout_tag.str[:2].isin(['P0','P2','P3','P4'])])
feec=pd.read_excel(V01,'Fee checks'); batches=pd.read_excel(V01,'Oct payouts')
cl=pd.read_excel(V01,'Claims'); cl=cl[cl.type.eq('Excess commission')]
pclaims=[]
for _,r in cl.iterrows(): pclaims.append(dict(claim_type='Excess commission (old 16% rate during 8-12 Oct drop to 4%)',order_item_id=r.order_item_id,order_id='',sku=r.sku,amount=r.amount,evidence=r.detail,raise_where='Seller Hub > Help > Payments > Fee dispute',deadline='Raise now (assumed 30 days from payout)'))
for _,r in m[m.payout_tag.str.startswith('P3 Unpaid: overdue')].iterrows(): pclaims.append(dict(claim_type='Delivered, unpaid beyond 36 days',order_item_id=r.order_item_id,order_id=r.order_id,sku=r.sku,amount=r.fk_amount_pending,evidence=f'Dispatched {str(r.dispatched_date)[:10]}, delivered {str(r.order_delivery_date)[:10]}, ledger pending {r.fk_amount_pending}',raise_where='Seller Hub > Help > Payments > Settlement not received',deadline='Raise now'))
for _,r in m[m.recon_tag.str.startswith('F20')].iterrows(): pclaims.append(dict(claim_type='Delivered to customer, Flipkart cancelled/RTO, zero payout',order_item_id=r.order_item_id,order_id=r.order_id,sku=r.sku,amount=r.value_ref,evidence=f'UC tracking {r.uc_tracking_status}; FK delivery date {str(r.order_delivery_date)[:10]}; AWB {r.uc_awb}; courier {r.uc_courier}',raise_where='Get POD from courier, then Seller Hub > Help > Payments (order item ID + POD)',deadline='After POD; no published window found, raise ASAP'))
for _,r in m[m.recon_tag.str.startswith('F12')].iterrows(): pclaims.append(dict(claim_type='Delivered, return cancelled, zero payout',order_item_id=r.order_item_id,order_id=r.order_id,sku=r.sku,amount=r.value_ref,evidence=f'FK delivered {str(r.order_delivery_date)[:10]}; P&L status RETURN_CANCELLED; settled {r.fk_amount_settled}',raise_where='Seller Hub > Help > Payments > Settlement not received',deadline='Raise now'))
pclaims=track(pd.DataFrame(pclaims))
lg=m.groupby('payout_tag').agg(items=('order_item_id','size'),projected=('fk_projected_payout','sum'),settled=('fk_amount_settled','sum'),pending=('fk_amount_pending','sum')).round().reset_index()
MEAN={'P0':'No row in Flipkart P&L ledger for this order item','P1':'Settled amount > 0 and nothing pending. Evidence = NEFT/UTR and payment date from the Flipkart P&L ledger; Oct payouts also cross-referenced to the Oct Settled Transactions report',
 'P2':'Some money received, balance still pending','P3':'Nothing received yet; overdue if more than 36 days since dispatch (95th pct Oct payout lag + 7)',
 'P4':'Zero or negative payout where we expected money, or a deduction on a cancelled/returned order: needs review','P5':'No payout expected (cancelled before dispatch, RTO, customer return, or a Flipkart re-created line that never shipped)','P6':'Not yet dispatched'}
lg['meaning']=lg.payout_tag.str[:2].map(MEAN)
rm=[['FLIPKART ORDER PAYOUT RECONCILIATION','','',''],['Scope','Flipkart order items placed 1 Sep to 31 Oct 2026 (Seller Hub Orders report)','',''],
    ['Prepared','30 Nov 2026 IST from Seller Hub Orders, P&L (Orders P&L), Settled Transactions (Oct), Unicommerce all-facility exports','',''],
    ['How to verify a payment','Take evidence_neft_utr + evidence_payment_dates on the order row and find the same UTR/date credit in the bank statement or Seller Hub > Payments > Settlements. One UTR covers many orders (Flipkart pays in batches).','',''],
    ['',  '','',''],['PAYOUT TAGS','items','settled Rs.','meaning']]
for _,r in lg.iterrows(): rm.append([r.payout_tag,r['items'],r.settled,r.meaning])
rm+= [['','','',''],['TABS','','',''],['Payout by order item','One row per Flipkart order item with payout tag and evidence','',''],['Needs action','P0/P2/P3/P4 rows with owner/status columns','',''],
      ['Claims (payout)','Money to recover from Flipkart, with evidence and where to raise','',''],['Fee and tax checks','Oct payout lines where TCS/TDS/GST/commission did not compute','',''],['Payout batches (Oct)','Oct payouts by payment date','','']]
f1=OUT+'SleepyHug_Flipkart_Payout_Recon_SepOct2026.xlsx'
with pd.ExcelWriter(f1,engine='openpyxl') as w:
    pd.DataFrame(rm[1:],columns=rm[0]).to_excel(w,sheet_name='Read me',index=False)
    pay.to_excel(w,sheet_name='Payout by order item',index=False)
    act.to_excel(w,sheet_name='Needs action',index=False)
    pclaims.to_excel(w,sheet_name='Claims (payout)',index=False)
    feec.to_excel(w,sheet_name='Fee and tax checks',index=False)
    batches.to_excel(w,sheet_name='Payout batches (Oct)',index=False)
style(f1)

# ================= FILE 2: FULFILMENT =================
FC=['order_item_id','order_id','order_date','sku','fulfilment_type','order_item_status','dispatched_date','order_delivery_date','order_cancellation_date','fk_awb',
    'uc_match','sku_mismatch','uc_channel','uc_facility','uc_sale_order_code','uc_item_status','uc_pkg_status','uc_tracking_status','uc_courier','uc_awb','uc_dispatch_date','uc_delivery_time','uc_invoice',
    'uc_return_date','uc_rto_delivered','uc_rto_putaway','uc_rto_putaway_date','return_id','return_type','return_status','return_reason','return_expectation','return_result','return_approval_date','return_age_days',
    'fk_delivered','uc_delivered','fk_projected_payout','fk_amount_settled','fk_amount_pending','payout_tag','value_ref','recon_tag']
dump=m[FC].sort_values(['recon_tag','order_date'])
tal=dump[dump.recon_tag.str.match(r'F0[0-4]|F10')]
# open returns from the returns report (includes returns on orders placed before Sep)
r=pd.concat([simple(D+'fk_returns_A.xlsx','Returns'),simple(D+'fk_returns_B.xlsx','Returns')]).drop_duplicates('return_id')
op=r[r.return_status=='init'].copy()
op['return_age_days']=(TODAY-pd.to_datetime(op.return_approval_date,errors='coerce')).dt.days
mi=m.drop(columns=[c for c in ['return_id','return_type','return_status','return_reason','return_sub_reason','return_expectation','return_result','return_approval_date','return_completion_date','reverse_logistics_tracking_id','return_age_days','sku'] if c in m]).drop_duplicates('order_item_id')
op=op.merge(mi,on='order_item_id',how='left')
op['order_in_scope']=np.where(op.order_id.notna(),'Sep-Oct order','Order before Sep: Unicommerce not pulled yet')
med=m[m.value_ref>0].groupby('sku').value_ref.median()
op['value_est']=np.where(num(op.value_ref)>0,num(op.value_ref),op.sku.map(med))
RCOLS=['return_id','order_item_id','order_id','order_date','sku','return_type','return_reason','return_sub_reason','return_expectation','return_result','return_approval_date','return_age_days','reverse_logistics_tracking_id',
       'order_in_scope','uc_facility','uc_pkg_status','uc_tracking_status','uc_courier','uc_awb','uc_dispatch_date','uc_return_date','uc_rto_delivered','uc_rto_putaway','value_est']
rto=op[op.return_type=='courier_return']
g3=rto[rto.uc_pkg_status.eq('RETURNED')]
g4=rto[~rto.uc_pkg_status.eq('RETURNED')&~rto.uc_tracking_status.eq('DELIVERED_TO_CUSTOMER')&~rto.uc_pkg_status.eq('DELIVERED')].copy()
def g4act(x):
    if pd.isna(x.uc_pkg_status): return 'Order before Sep: check Unicommerce'
    fac='Factory Noida (MTO) ' if x.uc_courier=='FAC_GNOD' else ''
    if x.uc_tracking_status=='PICKUP_FAILED': return fac+'Courier pickup failed: product likely never left our facility. Ops to locate and mark.'
    if x.return_age_days>30: return fac+'RTO in transit >30 days: chase courier with AWB; lost-shipment claim if not traced'
    return fac+'RTO in transit: watch'
g4['ops_action']=g4.apply(g4act,axis=1)
cr=op[op.return_type=='customer_return']
g5=cr[cr.return_expectation.isin(['refund_expect','replace_expect','wait_dnt_refund'])].copy()
g5['money_out']=np.where(g5.return_expectation.eq('replace_expect'),'Replacement already sent','Refund already given')
g6=cr[~cr.return_expectation.isin(['refund_expect','replace_expect','wait_dnt_refund'])]
g1=dump[dump.recon_tag.str.startswith('F20')]; g2=dump[dump.recon_tag.str.startswith('F12')]
g7=dump[dump.recon_tag.str.startswith('F52')]
g8=dump[dump.recon_tag.str.match(r'F5[01]|F11|F42|F33|F60')]
g9=dump[dump.recon_tag.str.match(r'F9')|dump.sku_mismatch.ne('')]
# claims to raise
cc=[]
for _,x in g4[g4.ops_action.str.contains('lost-shipment')&g4.uc_courier.ne('FAC_GNOD')].iterrows(): cc.append(dict(claim_type='Courier: RTO not returned (lost in transit)',counterparty=x.uc_courier,order_item_id=x.order_item_id,order_id=x.order_id,sku=x.sku,awb=x.uc_awb,amount_est=x.value_est,basis='Courier liability for shipments in its custody; claim window/cap per courier contract (not yet known)'))
for _,x in g1.iterrows(): cc.append(dict(claim_type='Flipkart: delivered but zero payout',counterparty='Flipkart',order_item_id=x.order_item_id,order_id=x.order_id,sku=x.sku,awb=x.uc_awb,amount_est=x.value_ref,basis='Get POD from courier, then raise payment ticket'))
for _,x in g2.iterrows(): cc.append(dict(claim_type='Flipkart: return cancelled, zero payout',counterparty='Flipkart',order_item_id=x.order_item_id,order_id=x.order_id,sku=x.sku,awb=x.uc_awb,amount_est=x.value_ref,basis='Customer kept product; ledger shows RETURN_CANCELLED with nothing settled'))
cc=track(pd.DataFrame(cc))
tabs=[('All orders',dump,'Every Flipkart order item (Sep-Oct) with Flipkart + Unicommerce status and tag'),
 ('Tallied',tal,'No confusion: delivered and paid on both, cancelled on both, returned and closed, superseded Flipkart lines, FBF'),
 ('G1 Delivered, FK cancelled 0 pay',track(g1),'Courier delivered; Flipkart shows cancelled/RTO and pays nothing'),
 ('G2 Delivered, return cxl 0 pay',track(g2),'Delivered, customer return cancelled, Flipkart ledger shows nothing settled'),
 ('G3 RTO back, open on FK',track(g3[RCOLS]),'RTO back in warehouse per Unicommerce; return still open on Flipkart'),
 ('G4 RTO not back',track(g4[RCOLS+['ops_action']]),'RTO opened on Flipkart; not received in any warehouse per Unicommerce'),
 ('G5 Refunded, product not back',track(g5[RCOLS+['money_out']]),'Customer already refunded/replaced; return still open'),
 ('G6 Cust returns waiting',track(g6[RCOLS]),'Open customer returns where Flipkart waits for the product before refund/replacement'),
 ('G7 Delivered UC, not on FK',track(g7),'Unicommerce/courier says delivered; Flipkart status not delivered'),
 ('G8 Other status mismatch',track(g8),'Cancelled on FK but shipped in UC; delivered on FK but not in UC; payout incomplete; Nov RTOs/returns'),
 ('G9 Not in UC or SKU differs',track(g9),'Flipkart items with no Unicommerce line, or Unicommerce shipped a different SKU/size'),
 ('Claims to raise',cc,'Courier and Flipkart claims with evidence')]
rm=[['FLIPKART ORDER FULFILMENT RECONCILIATION','','',''],['Scope','Flipkart order items placed 1 Sep to 31 Oct 2026; open returns from Seller Hub Returns report (requests Sep-Oct)','',''],
    ['Match rule','Flipkart order ID + SKU to Unicommerce (Unicommerce rounds Flipkart item IDs). Flipkart re-creates items (…101/…102) when rejected/held; those extra lines are tagged superseded.','',''],
    ['',''  ,'',''],['TAB','rows','est. value Rs.','what it holds']]
for n,d,desc in tabs:
    vc='value_est' if 'value_est' in d else ('amount_est' if 'amount_est' in d else 'value_ref')
    rm.append([n,len(d),round(num(d[vc]).sum()) if vc in d else '',desc])
rm+=[['','','',''],['RECON TAGS (All orders tab)','items','est. value Rs.','']]
for t,g in m.groupby('recon_tag'): rm.append([t,len(g),round(g.value_ref.sum()),''])
f2=OUT+'SleepyHug_Flipkart_Fulfilment_Recon_SepOct2026.xlsx'
with pd.ExcelWriter(f2,engine='openpyxl') as w:
    pd.DataFrame(rm[1:],columns=rm[0]).to_excel(w,sheet_name='Read me',index=False)
    for n,d,_ in tabs: d.to_excel(w,sheet_name=n[:31],index=False)
style(f2)
for n,d,_ in tabs: print(n,len(d))
print(g4.ops_action.value_counts()); print(g5.order_in_scope.value_counts()); print(cc.groupby('claim_type').amount_est.agg(['size','sum']))
