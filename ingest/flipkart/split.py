import sys; sys.path.insert(0,'/tmp/claude-0/work')
import pandas as pd, numpy as np
exec(open('files.py').read().split('def legend')[0])
F=OUT+'SleepyHug_Flipkart_Fulfilment_Recon_SepOct2026.xlsx'
x=pd.ExcelFile(F); sh={s:x.parse(s,dtype=object) for s in x.sheet_names}
V=lambda d: num(d['value_est'] if 'value_est' in d else d['value_ref'])
def fac(r): return str(r.get('uc_facility') or 'the warehouse')
def assign(tab,r):
    if tab=='G1': return ('Logistics → Marketplace','Get courier proof of delivery (POD) for AWB; then raise Flipkart payment ticket attaching POD','Courier portal (AWB); Seller Hub > Help/Payments ticket','POD saved Y/N; ticket ID; amount recovered')
    if tab=='G2': return ('Marketplace','Customer cancelled the return and kept the product, but Flipkart paid nothing. Check Seller Hub payments for the item; raise payment ticket if still unpaid','Seller Hub > Payments (order item ID)','Paid Y/N + NEFT ref, or ticket ID')
    if tab=='G3': return ('Warehouse → Marketplace','Confirm the unit is physically back at '+'the warehouse'+' (bin, condition). Only after Ops sign-off, Marketplace acknowledges the return on Seller Hub','Warehouse shelf + Unicommerce putaway; Seller Hub > Self Ship Returns > In Progress','Received Y/N, condition (good/damaged/missing parts), date; acknowledged on Seller Hub Y/N')
    if tab=='G4':
        a=str(r.get('ops_action',''))
        if 'never picked' in a: return ('Warehouse','Courier never picked up. Locate the unit at '+'the warehouse'+' and mark it back in stock / cancelled in Unicommerce','Warehouse floor + Unicommerce','Found Y/N; Unicommerce updated Y/N')
        if 'delivered back to origin' in a: return ('Warehouse + Logistics','Courier says delivered back to us but not received in Unicommerce. Warehouse checks gate entry/inward log; Logistics gets courier RTO POD','Inward register at the warehouse'+'; courier portal','Found Y/N; courier RTO POD saved; else courier claim raised')
        if 'lost' in a.lower(): return ('Logistics → Finance','Courier marked lost (or no movement). Raise lost-shipment claim with AWB and invoice value','Courier claim process','Claim ID, amount claimed, amount settled')
        if 'delivered to customer' in a: return ('Logistics → Marketplace','Courier says delivered to customer but Flipkart shows RTO. Get POD and raise Flipkart ticket for payout','Courier portal; Seller Hub ticket','POD saved Y/N; ticket ID')
        if 'in transit' in a: return ('Logistics','RTO in transit: chase courier with AWB; if not traced in 7 days, treat as lost and claim','Courier portal / KAM','Expected delivery date or claim ID')
        return ('Warehouse','Not found in Unicommerce: search manually by Flipkart order ID','Unicommerce search','Found Y/N + Unicommerce order code')
    if tab=='G5': return ('Marketplace + Warehouse','Flipkart already refunded/replaced the customer. Marketplace checks reverse-pickup status and whether the refund actually went out; raise ticket if pickup is past SLA. Warehouse confirms not received','Seller Hub > Self Ship Returns (location) ; warehouse inward','Pickup status; refund issued Y/N; received Y/N; ticket ID')
    if tab=='G6': return ('Marketplace','Customer return waiting (refund/replacement only after we receive it). Watch pickup; escalate if no pickup in 15 days','Seller Hub > Self Ship Returns','Pickup status; received date')
    if tab=='G7': return ('Marketplace + Logistics','Unicommerce/courier says delivered, but Flipkart still shows a pre-delivery status (see order_item_status). Check which Flipkart item ID was shipped; get POD; raise ticket so the order is marked delivered and paid','Seller Hub order search; courier POD','Flipkart status after fix; ticket ID; paid Y/N')
    if tab=='G8':
        t=str(r.get('recon_tag',''))[:3]
        return {'F33':('Warehouse','RTO received in Unicommerce (Nov) but no Flipkart return yet: confirm unit in stock; recheck after Nov returns report','Warehouse + next returns report','Received Y/N'),
                'F50':('Warehouse + Logistics','Cancelled on Flipkart but dispatched/active in Unicommerce: confirm whether it shipped; if shipped, track RTO; if not, cancel in Unicommerce','Unicommerce + courier portal','Shipped Y/N; RTO AWB; Unicommerce cancelled Y/N'),
                'F60':('Logistics','In progress: no action unless older than 10 days','Courier portal','Delivered date'),
                'F42':('Marketplace','Return requested after Oct: will appear in Nov returns report; no action now','—','—'),
                'F11':('Finance','Delivered on both, payout incomplete: check next settlement; raise ticket if pending > 36 days from dispatch','Seller Hub > Payments','Paid Y/N + NEFT ref'),
                'F51':('Logistics','Flipkart says delivered, Unicommerce not: update Unicommerce from courier POD','Courier portal + Unicommerce','Unicommerce updated Y/N')}.get(t,('Ops','Tally manually','',''))
    if tab=='G9':
        t=str(r.get('recon_tag',''))[:3]
        if t=='F90': return ('Warehouse','Not found in Unicommerce: search by Flipkart order ID; confirm if shipped','Unicommerce','Found Y/N')
        if t=='F91': return ('Marketplace','Extra Flipkart line shipped in Nov (likely replacement): confirm','Seller Hub order','Replacement Y/N')
        return ('Warehouse + Catalog','Unicommerce shows a different SKU/size than Flipkart: confirm which size was actually shipped; fix SKU mapping if it is a listing error','Packing record / Unicommerce + Flipkart listing','Shipped SKU; mapping fixed Y/N')
    return ('Finance','Track claim','','')
PRI={'G1':'High','G2':'High','G3':'High (Seller Hub SLA breaches)','G4':'High','G5':'High (refund already given)','G6':'Medium','G7':'High','G8':'Medium','G9':'Low'}
rows=[]
for s in list(sh):
    t=s[:2]
    if t not in PRI: continue
    d=sh[s]; a=d.apply(lambda r: assign(t,r),axis=1)
    d.insert(0,'team',[z[0] for z in a]); d.insert(1,'what_to_check',[z[1] for z in a])
    d.insert(2,'location',d['uc_facility'] if 'uc_facility' in d else '')
    d.insert(3,'where_to_check',[z[2] for z in a]); d.insert(4,'what_to_confirm',[z[3] for z in a])
    d['_v']=V(d)
    for (tm,w,wh,c),g in d.groupby(['team','what_to_check','where_to_check','what_to_confirm']):
        loc='; '.join(f'{k} {v}' for k,v in g['location'].fillna('Unknown').value_counts().items())
        rows.append(dict(priority=PRI[t],team=tm,tab=s,items=len(g),est_value_rs=round(g._v.sum()),items_by_location=loc,what_to_check=w,where_to_check=wh,what_to_confirm=c,owner_name='',due_date='',status='Not started'))
    sh[s]=d.drop(columns='_v')
c=sh['Claims to raise']; c.insert(0,'team','Finance')
rows.append(dict(priority='High',team='Finance',tab='Claims to raise',items=len(c),est_value_rs=round(num(c.amount_est).sum()),items_by_location='',what_to_check='Keep the claims register: log claim/ticket IDs raised under the G1, G2 and G4 tasks, follow up weekly, record amounts settled and match them to the Flipkart/courier credit (value already counted in those tasks)',where_to_check='Claims to raise tab; Seller Hub tickets; courier claim emails',what_to_confirm='Claim ID, raised date, amount settled, settlement ref',owner_name='',due_date='',status='Not started'))
T=pd.DataFrame(rows)
order={'High':0}; T['_p']=T.priority.str.startswith('High').map({True:0,False:1}); T.loc[T.priority=='Low','_p']=2
T=T.sort_values(['_p','team','est_value_rs'],ascending=[True,True,False]).drop(columns='_p').reset_index(drop=True); T.insert(0,'task_no',range(1,len(T)+1))
T.to_csv('out/team_tasks.csv',index=False)
print(T[['task_no','priority','team','tab','items','est_value_rs']].to_string())
rm=sh['Read me']
A=OUT+'SleepyHug_FK_Fulfilment_Recon_A_Gaps_and_Tasks_SepOct2026.xlsx'
B=OUT+'SleepyHug_FK_Fulfilment_Recon_B_All_Orders_SepOct2026.xlsx'
rma=pd.concat([pd.DataFrame([['THIS FILE (A of 2)','Gap tabs G1-G9, Claims and Team tasks. Fill owner/status/remarks on each row.','','']],columns=rm.columns),rm])
with pd.ExcelWriter(A,engine='openpyxl') as w:
    rma.to_excel(w,sheet_name='Read me',index=False); T.to_excel(w,sheet_name='Team tasks',index=False)
    for s in sh:
        if s[:2] in PRI or s=='Claims to raise': sh[s].to_excel(w,sheet_name=s,index=False)
style(A)
rmb=pd.DataFrame([['THIS FILE (B of 2)','Every Flipkart order item Sep-Oct 2026 with Flipkart + Unicommerce status and recon tag; Tallied = no-issue rows. Gaps and team tasks are in file A.','','']],columns=rm.columns)
with pd.ExcelWriter(B,engine='openpyxl') as w:
    rmb.to_excel(w,sheet_name='Read me',index=False); AC=['order_item_id','order_id','order_date','sku','order_item_status','dispatched_date','order_delivery_date','order_cancellation_date','fk_awb','uc_match','uc_facility','uc_item_status','uc_pkg_status','uc_tracking_status','uc_courier','uc_return_date','return_id','return_type','return_status','fk_amount_settled','value_ref','recon_tag']
    TC=['order_item_id','order_id','order_date','sku','order_item_status','uc_facility','uc_pkg_status','fk_amount_settled','value_ref','recon_tag']
    sh['All orders'][AC].to_excel(w,sheet_name='All orders',index=False); sh['Tallied'][TC].to_excel(w,sheet_name='Tallied',index=False)
style(B)
import os; print(os.path.getsize(A),os.path.getsize(B))
