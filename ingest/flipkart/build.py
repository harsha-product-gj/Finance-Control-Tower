import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from config import *
from load import *
num=lambda x: pd.to_numeric(x,errors='coerce').fillna(0)
dt=lambda x: pd.to_datetime(x,errors='coerce',dayfirst=False)

# ---------- load
o=pd.concat([simple(f,'Orders') for f in files('fk_orders_*.xlsx')]).drop_duplicates('order_item_id')
o['order_date_d']=dt(o.order_date).dt.normalize()
o['dispatched_d']=dt(o.dispatched_date); o['delivered_d']=dt(o.order_delivery_date)
p=pd.concat([pnl(f) for f in files('fk_pnl_*.xlsx')]); p=p[p['Order Item ID'].notna()].drop_duplicates('oi')
P={'Accounted Net Sales (Seller Price)':'sale','Total Expenses (INR)':'expenses','Total Expenses (Breakup)|Commission Fee':'commission',
   'Total Expenses (Breakup)|Fixed Fee':'fixed_fee','Total Expenses (Breakup)|Reverse Shipping Fee':'rev_ship',
   'Total Benefits (Breakup)|SPF Payout':'spf','Bank Settlement [Projected] (INR)#2':'projected','Amount Settled (INR)':'settled',
   'Amount Pending (INR)':'pending','Mode of Payment':'pay_mode','Order Status':'pnl_status','Order Item Value':'item_value'}
p=p.rename(columns=P)
for c in ['sale','expenses','commission','fixed_fee','rev_ship','spf','projected','settled','pending','item_value']: p[c]=num(p[c])
r=pd.concat([simple(f,'Returns') for f in files('fk_returns_*.xlsx')]).drop_duplicates('return_id')
r['approved_d']=dt(r.return_approval_date); r['completed_d']=pd.to_datetime(r.return_completion_date,errors='coerce',dayfirst=True)
s=pd.concat([settled(f) for f in SETTLED])
for c in s.columns:
    if '(Rs.)' in c or c in ('Commission Rate (%)','Quantity'): s[c]=num(s[c])
sku_master=pd.read_excel(SKU_MASTER,dtype=str)[['SKU','Model Name','Size','FSN']]
# Unicommerce all-facility exports (sale orders added 1 Sep-31 Oct; courier returns for those orders; reverse pickups 1 Sep-29 Nov)
ucs=pd.concat([pd.read_csv(f,dtype=str,low_memory=False) for f in files('uc_sale_orders*.csv')]).drop_duplicates()
ucs['oi']=ucs['Sale Order Item Code'].str.rsplit('-',n=1).str[0]
ucr=pd.concat([pd.read_csv(f,dtype=str) for f in files('uc_courier_returns*.csv')]).drop_duplicates()
ucp=pd.concat([pd.read_csv(f,dtype=str) for f in files('uc_reverse_pickup*.csv')]).drop_duplicates(); ucp['oi']=ucp['Sale Order Item Code'].str.rsplit('-',n=1).str[0]
uc=ucs.drop_duplicates('oi').merge(ucr[['Shipping Package Code','Putaway Status','Putaway Date','Shipping Provider']].rename(columns={'Shipping Provider':'rto_courier'}),on='Shipping Package Code',how='left')
uc=uc[['oi','Channel Name','Facility','Sale Order Item Status','Shipping Package Status Code','Shipping provider','Tracking Number','Return Date','Putaway Status','Putaway Date','Selling Price']].rename(columns={
  'Channel Name':'uc_channel','Facility':'uc_facility','Sale Order Item Status':'uc_item_status','Shipping Package Status Code':'uc_pkg_status',
  'Shipping provider':'uc_courier','Tracking Number':'uc_awb','Return Date':'uc_return_date','Putaway Status':'uc_putaway','Putaway Date':'uc_putaway_date','Selling Price':'uc_price'})
uc=uc.merge(ucp[['oi','Reverse Pickup Status']].drop_duplicates('oi').rename(columns={'Reverse Pickup Status':'uc_reverse_pickup'}),on='oi',how='left')
# Unicommerce stores Flipkart item IDs with the last digits rounded (…102 -> …100), so join on order ID + SKU instead
ucs['k']=ucs['Display Order Code'].str.strip()+'|'+ucs['Item SKU Code'].str.strip()
uc=uc.merge(ucs.drop_duplicates('oi')[['oi','k']],on='oi',how='left').drop(columns='oi').drop_duplicates('k').rename(columns={'k':'oi'})

# ---------- order-level master (Sep+Oct orders)
m=o[['order_item_id','order_id','order_date_d','order_item_status','sku','fsn','fulfilment_type','dispatched_d','delivered_d','delivery_logistics_partner','return_id','return_reason']].merge(
  p[['oi','pay_mode','pnl_status','item_value','sale','expenses','commission','fixed_fee','rev_ship','spf','projected','settled','pending']],left_on='order_item_id',right_on='oi',how='left').drop(columns='oi')
m['in_pnl']=m.sale.notna()
m['k']=m.order_id.str.strip()+'|'+m.sku.str.strip()
m=m.merge(uc[['oi','uc_channel','uc_facility','uc_item_status','uc_pkg_status']],left_on='k',right_on='oi',how='left').drop(columns=['oi'])
m=m.merge(sku_master[['SKU','Model Name','Size']],left_on='sku',right_on='SKU',how='left').drop(columns='SKU')

# payment lag benchmark from actual Oct payouts
y=s[s['Sale Amount (Rs.)']>0]
lag=(dt(y['Payment Date'])-dt(y['Dispatch Date'])).dt.days.dropna()
LAG_P95=int(lag.quantile(.95)); LAG_MED=int(lag.median())
OVERDUE=LAG_P95+7

# ---------- 1. unpaid / short-paid
u=m[(m.pending>10)&(m.order_item_status.isin(['DELIVERED']))|((m.pending>10)&(m.pnl_status=='RETURN_CANCELLED'))].copy()
u['days_since_dispatch']=(TODAY-u.dispatched_d).dt.days
u['bucket']=np.where(u.days_since_dispatch>OVERDUE,'Overdue: raise ticket','Within normal cycle: watch')
u['claim_amount']=u.pending.round(2)
u['raise_by']=np.where(u.bucket.str.startswith('Overdue'),TODAY.strftime('%Y-%m-%d'),(u.dispatched_d+pd.Timedelta(days=OVERDUE)).dt.strftime('%Y-%m-%d'))
u['where_to_raise']='Seller Hub > Help > Payments > Settlement not received (order item ID)'
unpaid=u.sort_values(['bucket','claim_amount'],ascending=[True,False])

# ---------- 2. returns not closed (product not back)
rr=r.merge(m[['order_item_id','order_date_d','sale','item_value','pay_mode','sku']],on='order_item_id',how='left',suffixes=('','_o'))
rr['age_days']=(TODAY-rr.approved_d).dt.days
refunded_upfront=rr.return_expectation.isin(['refund_expect','replace_expect','wait_dnt_refund','replace_dnt_expect'])
rr['money_status']=np.where(refunded_upfront,'Refund/replacement already given','Refund on receipt')
open_r=rr[rr.return_status=='init'].copy()
open_r['k']=open_r.order_item_id.map(o.set_index('order_item_id').order_id).str.strip()+'|'+open_r.sku.str.strip()
open_r=open_r.merge(uc,left_on='k',right_on='oi',how='left',suffixes=('','_uc')).drop(columns=['oi','k'])
open_r['uc_pkg_status']=open_r.uc_pkg_status.fillna('Not in Unicommerce export')
def act(row):
    st=row.uc_pkg_status
    if row.return_type=='courier_return':
        if st=='RETURNED': return 'RTO received in warehouse per Unicommerce: no claim; Flipkart status not yet closed'
        if st in ('RETURN_EXPECTED','SHIPPED') and row.age_days>30: return 'RTO not back after 30+ days: chase courier, claim lost shipment'
        if st=='DELIVERED': return 'Conflict: Unicommerce says delivered, Flipkart says RTO: check AWB tracking'
        if st=='Not in Unicommerce export': return 'Order older than '+BEFORE+': check Unicommerce manually'
        return 'RTO in transit: watch'
    if row.age_days>60:
        return 'Not received >60 days: raise Product Missing claim'
    return 'Customer return in transit: watch'
open_r['action']=open_r.apply(act,axis=1)
open_r['claim_deadline']=np.where(open_r.return_type=='customer_return',(open_r.approved_d+pd.Timedelta(days=120)).dt.strftime('%Y-%m-%d'),'')
open_r['value_at_risk']=num(open_r.item_value).where(open_r.item_value.notna())
open_r=open_r.sort_values(['age_days'],ascending=False)

# ---------- 3. SPF candidates (completed customer returns)
spf=rr[(rr.return_status=='completed')&(rr.return_type=='customer_return')].copy()
spf['received_on']=spf.completed_d.dt.strftime('%Y-%m-%d')
spf['spf_deadline']=(spf.completed_d+pd.Timedelta(days=14))
spf['window']=np.where(spf.spf_deadline>=TODAY,'OPEN','Lapsed')
spf['days_left']=(spf.spf_deadline-TODAY).dt.days
spf['spf_deadline']=spf.spf_deadline.dt.strftime('%Y-%m-%d')
spf['check']='Inspect returned unit: damaged / wrong / missing parts? If yes, file SPF with photos + label'

# ---------- 4. fee & statutory checks on Oct payout lines
f=s.copy(); f['sale']=f['Sale Amount (Rs.)']
sl=f[f.sale>0].copy()
gst=num(sl['Item GST Rate (%)']).replace(0,18)
sl['net_sale']=sl.sale+sl['Refund (Rs.)']
taxable=sl.net_sale/(1+gst/100)
sl['tcs_expected']=(0.005*taxable).round(2); sl['tds_expected']=(0.001*taxable).round(2)
sl['tcs_diff']=(-sl['TCS (Rs.)']-sl.tcs_expected).round(2); sl['tds_diff']=(-sl['TDS (Rs.)']-sl.tds_expected).round(2)
fees=sl['Commission (Rs.)']+sl['Fixed Fee  (Rs.)']+sl['Collection Fee (Rs.)']+sl['Shipping Fee (Rs.)']+sl['Pick And Pack Fee (Rs.)']+sl['Reverse Shipping Fee (Rs.)']+sl['Product Cancellation Fee (Rs.)']
sl['gst_fee_diff']=(sl['GST on MP Fees (Rs.)']-0.18*fees).round(2)
sl['comm_calc_diff']=(-sl['Commission (Rs.)']-sl['Commission Rate (%)']/100*sl.sale).round(2)
sl['od']=sl['Order Date'].str[:10]
mode=sl[sl['Commission Rate (%)']>0].groupby(['Product Sub Category','od'])['Commission Rate (%)'].agg(lambda x:x.mode().iat[0]).rename('day_mode_rate')
sl=sl.join(mode,on=['Product Sub Category','od'])
sl['excess_commission']=np.where((sl['Commission Rate (%)']>sl.day_mode_rate)&(sl['Commission Rate (%)']>0),((sl['Commission Rate (%)']-sl.day_mode_rate)/100*sl.sale*1.18).round(2),0)
fee_flags=sl[(sl.tcs_diff.abs()>1)|(sl.tds_diff.abs()>1)|(sl.gst_fee_diff.abs()>1)|(sl.comm_calc_diff.abs()>1)|(sl.excess_commission>0)].copy()
def why(rw):
    w=[]
    if abs(rw.tcs_diff)>1: w.append(f'TCS off by {rw.tcs_diff}')
    if abs(rw.tds_diff)>1: w.append(f'TDS off by {rw.tds_diff}')
    if abs(rw.gst_fee_diff)>1: w.append(f'GST on fees off by {rw.gst_fee_diff}')
    if abs(rw.comm_calc_diff)>1: w.append(f'Commission != rate x sale by {rw.comm_calc_diff}')
    if rw.excess_commission>0: w.append(f"Charged {rw['Commission Rate (%)']:.0f}% vs {rw.day_mode_rate:.0f}% on other orders that day")
    return '; '.join(w)
if len(fee_flags): fee_flags['issue']=fee_flags.apply(why,axis=1)
checks={'lines':len(sl),'tcs_ok':int((sl.tcs_diff.abs()<=1).sum()),'tds_ok':int((sl.tds_diff.abs()<=1).sum()),
        'gst_ok':int((sl.gst_fee_diff.abs()<=1).sum()),'comm_ok':int((sl.comm_calc_diff.abs()<=1).sum()),
        'excess_n':int((sl.excess_commission>0).sum()),'excess_amt':float(sl.excess_commission.sum())}

# ---------- 5. Oct payout summary by payment date
pay=f.groupby(['Payment Date','Neft Type']).agg(lines=('oi','size'),sales=('sale','sum'),refunds=('Refund (Rs.)','sum'),
    fees=('Marketplace Fee (Rs.) = SUM (V:AI)','sum'),taxes=('Taxes (Rs.)','sum'),bank=('Bank Settlement Value (Rs.)  = SUM(J:R)','sum')).reset_index()
nonorder={}
for sh in ['Ads','Fines','Storage_Recall','Non_Order_SPF','MP Fee Rebate','TCS_Recovery','TDS','Value Added Services','Google Ads Services','Review Accelerator Services','Insight Subscription Services','Support Services Services']:
    nonorder[sh]=0.0
    for sf in SETTLED:
        try: raw=pd.read_excel(sf,sheet_name=sh,header=None)
        except ValueError: continue
        hdr=1
        d=raw.iloc[hdr+1:]; col=[c for c in range(raw.shape[1]) if isinstance(raw.iloc[hdr,c],str) and 'Settlement Value' in raw.iloc[hdr,c]]
        nonorder[sh]+=float(num(d[col[0]]).sum()) if col else 0.0

# ---------- value fallback for returns: SKU median gross sale from Oct payouts
med=y.groupby('Seller SKU')['Sale Amount (Rs.)'].median()
open_r['value_at_risk']=open_r.value_at_risk.where(open_r.value_at_risk>0, open_r.sku.map(med))
open_r['value_basis']=np.where(open_r.order_item_id.isin(m.order_item_id)&(num(open_r.item_value)>0),'order value','SKU median price (est.)')
spf['value_est']=num(spf.item_value).where(num(spf.item_value)>0, spf.sku.map(med))

# ---------- claim list
claims=[]
for _,rw in sl[sl.excess_commission>0].iterrows():
    claims.append(dict(type='Excess commission',order_item_id=rw.oi,sku=rw['Seller SKU'],order_date=rw.od,
        detail=f"Charged {rw['Commission Rate (%)']:.0f}% vs {rw.day_mode_rate:.0f}% applied to other {rw['Product Sub Category']} orders the same day",
        amount=rw.excess_commission,deadline='Raise now (no official window found; assume 30 days from payout '+str(rw['Payment Date'])+')',where='Seller Hub > Help > Payments > Fee dispute',confidence='Medium: verify against rate card for 8 Oct'))
for _,rw in open_r[open_r.action.str.startswith('Not received')].iterrows():
    claims.append(dict(type='Return not received (>60 days)',order_item_id=rw.order_item_id,sku=rw.sku,order_date=str(rw.order_date_d)[:10] if pd.notna(rw.order_date_d) else '',
        detail=f"{rw.return_reason}; approved {str(rw.approved_d)[:10]}; {rw.age_days} days open; {rw.money_status}",amount=rw.value_at_risk,
        deadline=rw.claim_deadline,where='Seller Hub > Returns > raise Product Missing claim (first confirm with warehouse)',confidence='Medium: Unicommerce does not log Flipkart customer returns; confirm with warehouse'))
for _,rw in open_r[open_r.action.str.startswith('RTO not back')].iterrows():
    claims.append(dict(type='RTO not back (courier)',order_item_id=rw.order_item_id,sku=rw.sku,order_date=str(rw.order_date_d)[:10] if pd.notna(rw.order_date_d) else '',
        detail=f"Courier {rw.uc_courier}, AWB {rw.uc_awb}; RTO approved {str(rw.approved_d)[:10]}; {rw.age_days} days; Unicommerce status {rw.uc_pkg_status}",amount=rw.value_at_risk,
        deadline='Raise now (courier contract window not known)',where='Courier lost-shipment claim (own courier account), AWB as reference',confidence='High: Unicommerce and Flipkart both show not received'))
for _,rw in unpaid[unpaid.bucket.str.startswith('Overdue')].iterrows():
    claims.append(dict(type='Delivered, unpaid',order_item_id=rw.order_item_id,sku=rw.sku,order_date=str(rw.order_date_d)[:10],detail=f'{rw.days_since_dispatch} days since dispatch',amount=rw.claim_amount,deadline='Raise now',where='Seller Hub > Help > Payments',confidence='High'))
claims=pd.DataFrame(claims)

def fmt(d):
    d=d.copy()
    for c in d.columns:
        if pd.api.types.is_datetime64_any_dtype(d[c]): d[c]=d[c].dt.strftime('%Y-%m-%d')
    return d

money=open_r.set_index('order_item_id').money_status.to_dict()
claims['money_status']=claims.order_item_id.map(money).fillna('')
claims['priority']=np.select([claims.type.eq('Excess commission'),claims.type.eq('Delivered, unpaid'),claims.money_status.str.startswith('Refund/replacement already'),claims.type.eq('RTO not back (courier)')],['P1','P1','P1','P2'],'P2: confirm with warehouse first')
claims['status']='Open'; claims['owner']=''; claims['ticket_id']=''; claims['remarks']=''
claims=claims.sort_values(['priority','amount'],ascending=[True,False])

out=V01
with pd.ExcelWriter(out,engine='openpyxl') as w:
    tot_bank=pay.bank.sum()
    summ=[
     ['SleepyHug Flipkart payout reconciliation v0.1','' ],
     ['Prepared',PREPARED+' (IST), from Seller Hub reports downloaded for this run'],
     ['Scope','Flipkart orders placed '+PERIOD+'; payouts settled in '+PAY],
     ['',''],
     [PAY.upper()+' PAYOUTS',''],
     ['Order payouts credited in '+PAY+' (Rs.)',round(tot_bank)],
     ['Ads wallet deducted in '+PAY+' (Rs.)',round(nonorder['Ads'])],
     ['Fines deducted in '+PAY+' (Rs.)',round(nonorder['Fines'])],
     ['Order settlement lines in '+PAY,len(f)],
     ['Payment lag, dispatch to payout (median / 95th pct days)',f'{LAG_MED} / {LAG_P95}'],
     ['Seller tier shown on payouts','Bronze'],
     ['',''],
     ['ORDER MATCHING ('+MONTHS+' orders)',''],
     ['Order items in Orders reports',len(m)],
     ['Matched to Flipkart P&L ledger',int(m.in_pnl.sum())],
     ['Flipkart projected payout (Rs.)',round(m.projected.sum())],
     ['Already settled (Rs.)',round(m.settled.sum())],
     ['Still pending per Flipkart (Rs.)',round(m.pending.sum())],
     ['Delivered and unpaid beyond '+str(OVERDUE)+' days (items)',int((unpaid.bucket.str.startswith('Overdue')).sum())],
     ['',''],
     ['FEE AND TAX CHECKS on '+str(checks['lines'])+' '+PAY+' sale lines',''],
     ['TCS = 0.5% of taxable value','%d of %d correct'%(checks['tcs_ok'],checks['lines'])],
     ['TDS = 0.1% of taxable value','%d of %d correct'%(checks['tds_ok'],checks['lines'])],
     ['GST 18% on marketplace fees','%d of %d correct'%(checks['gst_ok'],checks['lines'])],
     ['Commission = rate x sale','%d of %d correct'%(checks['comm_ok'],checks['lines'])],
     ['Charged old commission rate during 8 Oct rate drop (items / excess Rs. incl GST)','%d / %d'%(checks['excess_n'],round(checks['excess_amt']))],
     ['',''],
     ['RETURNS ('+MONTHS+' return requests)',''],
     ['Customer returns open > 60 days (items / est. value Rs.)','%d / %d'%((open_r.action.str.startswith('Not received')).sum(),round(open_r[open_r.action.str.startswith('Not received')].value_at_risk.sum()))],
     ['Completed customer returns past the 14-day SPF window (items / est. value Rs.)','%d / %d'%((spf.window=='Lapsed').sum(),round(spf[spf.window=='Lapsed'].value_est.sum()))],
     ['',''],
     ['UNICOMMERCE CROSS-CHECK (all-facility exports, '+PREPARED+')',''],
     ['Flipkart order items found in Unicommerce',f"{int(m.uc_item_status.notna().sum())} of {len(m)}"],
     ['Delivered self-ship items missing from Unicommerce',int(((m.uc_item_status.isna())&(m.order_item_status=='DELIVERED')&(m.fulfilment_type=='Self Ship')).sum())],
     ['Open RTOs already received in warehouse (items)',int(open_r.action.str.startswith('RTO received').sum())],
     ['Open RTOs not back after 30+ days: courier claim (items / est. value Rs.)','%d / %d'%(open_r.action.str.startswith('RTO not back').sum(),round(open_r[open_r.action.str.startswith('RTO not back')].value_at_risk.sum()))],
     ['Open RTOs where Unicommerce says delivered (items)',int(open_r.action.str.startswith('Conflict').sum())],
     ['Flipkart customer returns logged in Unicommerce',f"{int(open_r[open_r.return_type=='customer_return'].uc_reverse_pickup.notna().sum())} of {int((open_r.return_type=='customer_return').sum())} open ones"],
     ['',''],
     ['RULES USED',''],
     ['TCS','0.5% (GST Notification 15/2024-CT, from 10 Jul 2024)'],
     ['TDS','0.1% u/s 194-O (from 1 Oct 2024)'],
     ['SPF claim window','14 days from receiving the returned product (Flipkart SPF FAQ)'],
     ['Missing return claim','within 120 days of return creation (Flipkart SPF FAQ)'],
     ['Unpaid threshold','95th percentile payout lag + 7 days = '+str(OVERDUE)+' days from dispatch (from '+PAY+' actuals)'],
     ['',''],
     ['CAVEATS',''],
     ['1','RTOs are now checked against Unicommerce. Flipkart customer returns are not logged in Unicommerce (no reverse pickup or return entry), so missing-return claims still need a warehouse check.'],
     ['2','Value at risk for returns uses the order value, or the SKU median '+PAY+' selling price where the order is older than '+BEFORE+' (marked est.).'],
     ['3','No official deadline found for fee or short-payment disputes; treated as raise now.'],
         ]
    pd.DataFrame(summ,columns=['Item','Value']).to_excel(w,sheet_name='Summary',index=False)
    fmt(claims[['priority','type','order_item_id','sku','order_date','detail','money_status','amount','deadline','where','confidence','status','owner','ticket_id','remarks']]).to_excel(w,sheet_name='Claims',index=False)
    fmt(unpaid[['order_item_id','order_id','sku','order_date_d','dispatched_d','delivered_d','days_since_dispatch','pnl_status','projected','settled','pending','bucket','raise_by','uc_item_status','uc_pkg_status']]).to_excel(w,sheet_name='Unpaid',index=False)
    fmt(open_r[['return_id','order_item_id','sku','return_type','return_reason','return_result','return_expectation','money_status','approved_d','age_days','action','claim_deadline','value_at_risk','value_basis','uc_channel','uc_facility','uc_pkg_status','uc_return_date','uc_putaway','uc_courier','uc_awb']]).to_excel(w,sheet_name='Open returns',index=False)
    fmt(spf[['return_id','order_item_id','sku','return_reason','return_result','received_on','spf_deadline','days_left','window','value_est','check']].sort_values('received_on',ascending=False)).to_excel(w,sheet_name='SPF window',index=False)
    ff=fee_flags[['oi','Seller SKU','od','Payment Date','sale','Commission Rate (%)','day_mode_rate','Commission (Rs.)','Fixed Fee  (Rs.)','TCS (Rs.)','tcs_expected','TDS (Rs.)','tds_expected','excess_commission','issue']]
    ff.rename(columns={'oi':'order_item_id','od':'order_date'}).to_excel(w,sheet_name='Fee checks',index=False)
    pay.round(2).to_excel(w,sheet_name='Payouts',index=False)
    fmt(m.drop(columns=['in_pnl','k'])).to_excel(w,sheet_name='Order master',index=False)
# style
import openpyxl
from openpyxl.styles import Font,PatternFill,Alignment
wb=openpyxl.load_workbook(out)
for ws in wb:
    ws.freeze_panes='A2'
    for c in ws[1]: c.font=Font(bold=True,color='FFFFFF'); c.fill=PatternFill('solid',fgColor='1F3A5F'); c.alignment=Alignment(wrap_text=True,vertical='top')
    for col in ws.columns:
        L=max(len(str(c.value)) if c.value is not None else 0 for c in list(col)[:200])
        ws.column_dimensions[col[0].column_letter].width=min(max(10,L+2),60)
ws=wb['Summary']
for row in ws.iter_rows(min_row=2):
    if row[0].value and str(row[0].value).isupper(): row[0].font=Font(bold=True)
ws.column_dimensions['A'].width=70; ws.column_dimensions['B'].width=90
wb.save(out)
print('saved',out)
