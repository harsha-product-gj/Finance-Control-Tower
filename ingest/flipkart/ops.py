import pandas as pd, numpy as np, openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.utils import get_column_letter
A='/mnt/project-files/finance-control-tower/flipkart-recon/SleepyHug_FK_Fulfilment_Recon_A_Gaps_and_Tasks_SepOct2026.xlsx'
OUT='/mnt/project-files/finance-control-tower/flipkart-recon/SleepyHug_FK_Ops_Task_Sheet_SepOct2026.xlsx'
x=pd.ExcelFile(A); S={s[:2]:x.parse(s,dtype=str) for s in x.sheet_names if s[:1]=='G'}
num=lambda s: pd.to_numeric(s,errors='coerce').fillna(0)
def fmt_d(s): return pd.to_datetime(s,errors='coerce').dt.strftime('%d-%b-%Y')

# ---------- task catalogue (plain English) ----------
SELLER_RET='Seller Hub › Returns › Self Ship Returns › choose the location › In Progress tab › search by Order Item ID'
T=[]
def task(code,tab,team,prio,case,check,where,confirm,rows,cols):
    T.append(dict(code=code,tab=f'{code} {tab}'[:31],team=team,prio=prio,case=case,check=check,where=where,confirm=confirm,rows=rows,cols=cols))
g3,g4,g5,g6=S['G3'],S['G4'],S['G5'],S['G6']; g1,g2,g7,g8,g9=S['G1'],S['G2'],S['G7'],S['G8'],S['G9']
oa=g4.ops_action.fillna('')
RET=['location','return_id','order_item_id','order_id','sku','order_date','return_approval_date','return_age_days','uc_courier','uc_awb','uc_courier_status','value_est']
ORD=['location','order_item_id','order_id','sku','order_date','order_item_status','dispatched_date','uc_courier','uc_awb','uc_pkg_status','value_ref']
task('T01','RTO back, open on Flipkart','Warehouse, then Marketplace','High – Flipkart deadline breached on many',
 'The customer did not accept delivery, so the courier brought the parcel back (RTO). Unicommerce says it reached our warehouse, but on Flipkart the return is still open and waiting for us to "acknowledge" it. Many are past Flipkart\'s "Complete Return by" date.',
 '1) Warehouse: find the unit physically at the location shown, using the AWB. Note its condition.\n2) Marketplace: ONLY after the warehouse confirms AND the Ops lead approves, acknowledge the return on Seller Hub. Do not acknowledge anything that is not physically found.',
 'Warehouse shelf / inward register; Unicommerce (search AWB). Then '+SELLER_RET,
 'Status. In "What you found": Found or Not found, and condition (Good / Damaged / Parts missing). In "Evidence": bin location or inward entry no. Marketplace adds "Acknowledged on <date>".',
 g3, RET+['sh_shipment_status'])
task('T02','Courier never picked up','Warehouse','High',
 'Flipkart shows these orders as RTO, but the courier scan says the parcel was never picked up from our warehouse or factory (courier status UD-NOT PICKED). The product is most likely still with us. Many are Factory Noida make-to-order items.',
 'Find the unit at the location shown (warehouse or Factory Noida). If found, put it back in stock and close/cancel the shipment in Unicommerce.',
 'Warehouse / factory floor; Unicommerce (search Order ID or AWB)',
 'Status. "What you found": Found in stock / Not found. "Evidence": bin location or Unicommerce update done.',
 g4[oa.str.contains('never picked up')], RET)
task('T03','Courier says returned to us','Warehouse + Logistics','High',
 'The courier says it delivered the parcel back to us (status DL-RTO), but Unicommerce has no record of receiving it. Either it is in the warehouse but was not scanned in, or the courier is wrong.',
 '1) Warehouse: check the gate/inward register and the shelf for the AWB.\n2) Logistics: if not found, ask the courier for proof of delivery (signed POD) for the return. If the POD is not ours, raise a claim with the courier.',
 'Inward register at the location; Unicommerce; courier portal / courier account manager',
 'Status. "What you found": Found / Not found / Courier POD received. "Evidence": inward entry no., POD file name, or courier claim ID.',
 g4[oa.str.contains('delivered back to origin')], RET)
task('T04','RTO stuck over 30 days','Logistics','High',
 'The parcel is on its way back to us (RTO) but has not arrived in more than 30 days. Flipkart has not paid for these orders. If the courier cannot trace it, it is lost and we claim its value from the courier.',
 'Chase the courier with the AWB for the current location. If not traced within 7 days, raise a lost-shipment claim with the courier for the value shown.',
 'Courier portal / courier account manager (Delhivery, Xpressbees)',
 'Status. "What you found": Expected back on <date> / Lost. "Evidence": courier ticket or claim ID and amount claimed.',
 g4[oa.str.contains('>30 days')], RET)
task('T05','Courier marked lost','Logistics, then Finance','High',
 'The courier has marked these parcels as lost (LT-LOST).',
 'Raise a lost-shipment claim with the courier for the value shown, with the AWB and invoice.',
 'Courier claim process / account manager',
 'Status. "Evidence": claim ID, amount claimed. Finance logs it in T21.',
 g4[oa.str.contains('marked lost')], RET)
task('T06','Courier delivered, FK RTO','Logistics, then Marketplace','High',
 'The courier says it delivered the parcel to the customer, but Flipkart shows it as returned (RTO) and pays us nothing.',
 '1) Logistics: download the courier proof of delivery (POD).\n2) Marketplace: raise a Flipkart payment ticket for the order with the POD attached.',
 'Courier portal (AWB); Seller Hub › Help / Payments ticket',
 'Status. "Evidence": POD file name, Flipkart ticket ID. "What you found": Paid / Rejected after ticket.',
 g4[oa.str.contains('delivered to customer')], RET)
task('T07','RTO in transit (watch)','Logistics','Low – watch only',
 'The parcel is on its way back to us and is less than 30 days old. No action is needed yet.',
 'Check once a week. Move to T04 if it passes 30 days.',
 'Courier portal','Status only.',
 g4[oa.str.contains('in transit: watch')], RET)
task('T08','RTO not in Unicommerce','Warehouse','Medium',
 'Flipkart shows an RTO for these orders, but we could not find the order in Unicommerce at all.',
 'Search Unicommerce by Flipkart Order ID. Tell us if it was shipped, from where, and if it came back.',
 'Unicommerce search','Status. "What you found": Unicommerce order code and current status.',
 g4[oa.str.contains('Not found in Unicommerce')], RET)
task('T09','Delivered, FK paid zero','Logistics, then Marketplace','High',
 'The courier delivered these orders to the customer, but Flipkart cancelled them or marked them RTO and paid us ₹0.',
 '1) Logistics: download the courier proof of delivery (POD) for the AWB.\n2) Marketplace: raise a Flipkart payment ticket with the POD.',
 'Courier portal (AWB); Seller Hub › Help / Payments ticket',
 'Status. "Evidence": POD file name, Flipkart ticket ID. "What you found": amount recovered.',
 g1, ORD)
task('T10','Return cancelled, paid zero','Marketplace','High',
 'The customer raised a return and then cancelled it, so the customer kept the product. Flipkart still has not paid us for these orders.',
 'Open the order on Seller Hub payments and check if it has been paid since. If not, raise a payment ticket.',
 'Seller Hub › Payments › search Order Item ID; Help › raise ticket',
 'Status. "What you found": Paid (with NEFT ref) / Not paid. "Evidence": Flipkart ticket ID.',
 g2, ORD)
task('T11','Refunded, product not back','Marketplace + Warehouse','High – money already given',
 'Flipkart has already refunded the customer, or sent a replacement, before the product came back to us. The product is still not back. For many, Flipkart has already deducted the money from our payout.',
 '1) Marketplace: on Seller Hub, check the reverse pickup status (started / in transit / not started). Check whether the refund was actually issued. If pickup has not started and it is past Flipkart\'s pickup time limit, raise a ticket.\n2) Warehouse: confirm the product has not been received.',
 SELLER_RET+'; warehouse inward register',
 'Status. "What you found": pickup status + Refund issued Yes/No + Received Yes/No. "Evidence": Flipkart ticket ID.',
 g5, RET+['sh_return_action','sh_shipment_status','money_out'])
task('T12','Customer return waiting','Marketplace','Medium',
 'The customer asked for a return. Flipkart will refund or replace only after the product reaches us. The product has not reached us yet.',
 'Check pickup status weekly. Escalate to Flipkart if there is no pickup within 15 days of the request.',
 SELLER_RET,'Status. "What you found": pickup status / received date.',
 g6, RET)
task('T13','Delivered, FK not updated','Marketplace + Logistics','High',
 'Unicommerce and the courier say these orders were delivered, but Flipkart still shows an earlier status (e.g. Ready to ship / Approval hold). So Flipkart has not paid.',
 '1) Marketplace: search the order on Seller Hub and check which Flipkart item was actually shipped.\n2) Logistics: get the POD.\n3) Raise a Flipkart ticket so the order is marked delivered and paid.',
 'Seller Hub › Orders › search Order ID; courier portal',
 'Status. "What you found": Flipkart status after fix / Paid. "Evidence": ticket ID.',
 g7, ORD)
t8=g8.recon_tag.fillna('').str[:3]
task('T14','Cancelled FK, shipped by us','Warehouse + Logistics','Medium',
 'Flipkart shows these orders as cancelled, but Unicommerce shows they were dispatched or are still active.',
 'Check whether the parcel actually left. If it left, track it back (RTO). If it did not, cancel it in Unicommerce and put the stock back.',
 'Unicommerce; courier portal',
 'Status. "What you found": Shipped Yes/No, RTO AWB, or Unicommerce cancelled.',
 g8[t8=='F50'], ORD)
task('T15','RTO back, FK return pending','Warehouse','Medium',
 'Unicommerce shows these parcels came back to us in November, but Flipkart has not yet created the return. This is mostly timing.',
 'Confirm the unit is physically in stock. We will re-check against the November returns report.',
 'Warehouse shelf; Unicommerce','Status. "What you found": Found / Not found.',
 g8[t8=='F33'], ORD)
task('T16','FK delivered, UC pending','Logistics','Medium',
 'Flipkart says delivered, but Unicommerce does not show delivered.',
 'Check the courier status and update the status in Unicommerce.',
 'Courier portal; Unicommerce','Status. "What you found": updated Yes/No.',
 g8[t8=='F51'], ORD)
task('T17','In transit to customer','Logistics','Low – watch only',
 'These orders are still on the way to the customer.',
 'Act only if older than 10 days: chase the courier.','Courier portal','Status only.',
 g8[t8=='F60'], ORD)
task('T18','Payout not complete','Finance','Medium',
 'Delivered on both Flipkart and Unicommerce, but Flipkart has not paid the full amount yet.',
 'Check the next payouts. If still pending more than 36 days after dispatch, raise a payment ticket.',
 'Seller Hub › Payments','Status. "What you found": Paid (NEFT ref) / ticket ID.',
 g8[t8=='F11'], ORD+['fk_amount_settled','fk_amount_pending'])
t9=g9.recon_tag.fillna('').str[:3]
task('T19','Different size shipped','Warehouse + Catalog','Low',
 'Flipkart\'s order is for one SKU/size, but Unicommerce shows a different SKU/size was shipped (e.g. 72x60 vs 78x60). Either the wrong size went out, or the SKU mapping between Flipkart and Unicommerce is wrong.',
 'Check the packing record for which size was shipped. If it is a mapping error, fix the SKU mapping in Unicommerce.',
 'Packing / dispatch record; Unicommerce SKU mapping; Flipkart listing',
 'Status. "What you found": Correct size shipped (mapping error) / Wrong size shipped. "Evidence": mapping fixed Yes/No.',
 g9[~t9.isin(['F90','F91'])], ORD+['sku_mismatch'])
task('T20','Not in UC or extra FK line','Warehouse + Marketplace','Low',
 'A few Flipkart lines have no Unicommerce order, or Flipkart has an extra line shipped in November (likely a replacement).',
 'Search Unicommerce by Order ID; for extra lines, confirm on Seller Hub whether it is a replacement.',
 'Unicommerce; Seller Hub orders','Status. "What you found": what you found.',
 g9[t9.isin(['F90','F91'])], ORD)
cl=x.parse('Claims to raise',dtype=str)
task('T21','Claims register','Finance','High',
 'Register of every claim to raise with Flipkart and the couriers, from tasks T04, T05, T06, T09 and T10.',
 'Log each claim/ticket ID when the team raises it, follow up weekly, record the amount settled and match it to the payout or courier credit note.',
 'This tab; Seller Hub tickets; courier claim emails',
 'Status. "Evidence": claim ID; "What you found": amount settled and settlement ref.',
 cl, ['counterparty','claim_type','order_item_id','order_id','sku','awb','amount_est'])
assert len(g4)==sum(len(t['rows']) for t in T if t['code'] in ('T02','T03','T04','T05','T06','T07','T08')), 'G4 split mismatch'
assert len(g8)-len(g8[t8=='F42'])==sum(len(t['rows']) for t in T if t['code'] in ('T14','T15','T16','T17','T18'))

NICE={'location':'Location','return_id':'Return ID','order_item_id':'Order Item ID','order_id':'Order ID','sku':'SKU','order_date':'Order date',
 'return_approval_date':'Return date','return_age_days':'Days open','uc_courier':'Courier','uc_awb':'AWB','uc_courier_status':'Courier status',
 'value_est':'Value ₹','value_ref':'Value ₹','sh_shipment_status':'Seller Hub pickup status','sh_return_action':'Seller Hub return action','money_out':'Refund / replacement',
 'order_item_status':'Flipkart status','dispatched_date':'Dispatched','uc_pkg_status':'Unicommerce status','fk_amount_settled':'Paid so far ₹','fk_amount_pending':'Pending ₹',
 'sku_mismatch':'Flipkart SKU vs Unicommerce SKU','counterparty':'Claim against','claim_type':'Claim type','awb':'AWB','amount_est':'Amount ₹'}
SHORT={'T01':'RTO is back with us but still open on Flipkart','T02':'Courier never picked up','T03':'Courier says returned to us',
 'T04':'RTO stuck for over 30 days','T05':'Courier marked lost','T06':'Courier says delivered, but Flipkart shows RTO','T07':'RTO in transit (watch only)',
 'T08':'RTO missing in Unicommerce','T09':'Delivered, but Flipkart paid zero','T10':'Return cancelled, but Flipkart paid zero',
 'T11':'Customer refunded, but the product is not back','T12':'Customer returns on the way (watch only)','T13':'Delivered, but Flipkart not updated',
 'T14':'Cancelled on Flipkart, but we shipped it','T15':'RTO is back, but the Flipkart return is still pending','T16':'Flipkart shows delivered, Unicommerce still pending',
 'T17':'In transit to customer (watch only)','T18':'Payout not complete','T19':'A different size was shipped','T20':'Missing in Unicommerce, or an extra Flipkart line',
 'T21':'Claims register to file with Flipkart and couriers'}
WATCH=['T07','T12','T17']
OWN={**{k:'Anant' for k in ['T01','T11','T15']},**{k:'Rajkumar' for k in ['T02','T03','T04','T08','T19']},
     **{k:'Kannan / Ram' for k in ['T05','T06','T13','T14','T16','T20']},**{k:'Pooja' for k in ['T09','T10','T18','T21']},**{k:'No action needed' for k in WATCH}}
assert len(OWN)==21
UPD=['Owner','Status','What you found','Evidence / ticket / claim ID','Updated by','Update date']
STAT='"Not started,In progress,Done - as expected,Done - issue found,Need help,No action needed"'
def vcol(d): return 'value_est' if 'value_est' in d else ('amount_est' if 'amount_est' in d else 'value_ref')
for t in T:
    t['prio']='Watch only' if t['code'] in WATCH else t['prio']
_val=lambda t: num(t['rows'][vcol(t['rows'])]).sum()
T.sort(key=lambda t:(t['code'] in WATCH,-_val(t),-len(t['rows'])))

wb=openpyxl.Workbook(); H=Font(bold=True,color='FFFFFF'); HF=PatternFill('solid',fgColor='1F3A5F'); UF=PatternFill('solid',fgColor='FFF2CC')
wrap=Alignment(wrap_text=True,vertical='top')
how=wb.active; how.title='How to use'
lines=[('SleepyHug – Flipkart order checks for Ops (orders placed Sep–Oct 2026)',True),('',False),
 ('1. Open the "Task list" tab. Each row is one task: the case in plain English, what to check, where, and what to confirm.',False),
 ('2. Find the tasks with your name in the "Owner" column. Tasks are listed biggest money first. The "Open this tab" column links to the tab with the orders for that task.',False),
 ('3. Open that tab. Filter by "Location" to see only your warehouse. Each row is one order to check.',False),
 ('4. Fill the yellow columns on every row you check:',False),
 ('   • Owner – pre-filled with the person responsible (Anant, Rajkumar, Kannan / Ram, Pooja). Change it to your name if you pick up a row.',False),('   • Status – pick from the list: Not started / In progress / Done - as expected / Done - issue found / Need help',False),
 ('   • What you found – one short line, as the task asks (e.g. "Found, good condition, bin A-12")',False),
 ('   • Evidence / ticket / claim ID – POD file name, Flipkart ticket ID, courier claim ID, inward entry no.',False),
 ('   • Updated by and Update date',False),
 ('5. Do NOT change anything on Seller Hub (acknowledge, cancel, etc.) unless the task says so AND your Ops lead has approved.',True),
 ('6. Start from the top of the Task list (biggest value first). Tasks marked "Watch only" need no action for now.',False),
 ('7. Questions: write "Need help" in Status and explain in "What you found".',False),('',False),
 ('Words used',True),
 ('RTO – Return to Origin: the customer did not take delivery, so the courier brings the parcel back to us.',False),
 ('POD – Proof of Delivery from the courier (signature / OTP / photo).',False),
 ('AWB – the courier tracking number.',False),
 ('Location codes – Unicommerce facility, e.g. XB_HYD = Xpressbees Hyderabad warehouse, DLV_GGN = Delhivery Gurugram, FAC_GNOD / Factory Noida = our factory.',False)]
for i,(t,b) in enumerate(lines,1):
    c=how.cell(i,1,t); c.font=Font(bold=b,size=13 if i==1 else 11); c.alignment=Alignment(wrap_text=True)
how.column_dimensions['A'].width=130

tl=wb.create_sheet('Task list')
hdr=['#','Task ID','Task','Owner','Orders','Value ₹','Priority','Description (what happened)','What to check','Where to check','What to confirm / fill in','Orders by location','Open this tab','Due date','Task status']
tl.append(hdr)
for t in T:
    d=t['rows']; loc='; '.join(f'{k}: {v}' for k,v in d.get('location',pd.Series(dtype=str)).fillna('—').value_counts().items()) if 'location' in d else ''
    tl.append([tl.max_row,t['code'],SHORT[t['code']],OWN[t['code']],len(d),round(num(d[vcol(d)]).sum()),t['prio'],t['case'],t['check'],t['where'],t['confirm'],loc,t['tab'],'','No action needed' if t['code'] in WATCH else 'Not started'])
W=[5,8,38,16,8,12,16,60,60,40,45,40,30,12,16]
for i,w in enumerate(W,1): tl.column_dimensions[get_column_letter(i)].width=w
for c in tl[1]: c.font=H; c.fill=HF; c.alignment=wrap
for row in tl.iter_rows(min_row=2):
    for c in row: c.alignment=wrap
    for c in (row[3],row[13],row[14]): c.fill=UF
    row[2].font=Font(bold=True)
    tl.cell(row[0].row,13).hyperlink=f"#'{row[12].value}'!A1"; tl.cell(row[0].row,13).font=Font(color='1155CC',underline='single')
    tl.cell(row[0].row,6).number_format='#,##0'
dv=DataValidation(type='list',formula1=STAT,allow_blank=True); tl.add_data_validation(dv); dv.add(f'O2:O{len(T)+1}')
tl.freeze_panes='D2'; tl.auto_filter.ref=tl.dimensions

for t in T:
    d=t['rows'].copy(); cols=[c for c in t['cols'] if c in d]
    for c in ('order_date','return_approval_date','dispatched_date'):
        if c in d: d[c]=fmt_d(d[c])
    for c in ('value_est','value_ref','amount_est','fk_amount_settled','fk_amount_pending'):
        if c in d: d[c]=num(d[c]).round(0)
    d=d[cols].rename(columns=NICE); d=d.sort_values('Location') if 'Location' in d else d
    ws=wb.create_sheet(t['tab'])
    ws.append([f"{t['code']} – {SHORT[t['code']]} (owner: {OWN[t['code']]}). {t['case']}"]); ws['A1'].font=Font(bold=True); ws['A1'].alignment=Alignment(wrap_text=True,vertical='top')
    ws.append([f"Check: {t['check']}   |   Fill in: {t['confirm']}"]); ws['A2'].alignment=Alignment(wrap_text=True,vertical='top')
    ncol=len(d.columns)+len(UPD); ws.merge_cells(start_row=1,start_column=1,end_row=1,end_column=ncol); ws.merge_cells(start_row=2,start_column=1,end_row=2,end_column=ncol)
    ws.row_dimensions[1].height=48; ws.row_dimensions[2].height=78
    ws.append(['Task']+list(d.columns)+UPD)
    for r in d.itertuples(index=False): ws.append([t['code']]+[None if (isinstance(v,float) and np.isnan(v)) else v for v in r]+[OWN[t['code']],'No action needed' if t['code'] in WATCH else 'Not started','','','',''])
    for c in ws[3]: c.font=H; c.fill=HF; c.alignment=wrap
    for i,c in enumerate(ws[3],1):
        L=max([len(str(c.value))]+[len(str(ws.cell(r,i).value or '')) for r in range(4,min(ws.max_row,200)+1)])
        ws.column_dimensions[get_column_letter(i)].width=min(max(10,L+2),34)
    first_upd=len(d.columns)+2
    for row in ws.iter_rows(min_row=3,min_col=first_upd,max_col=ncol+1):
        for c in row:
            if c.row>3: c.fill=UF
    for i in range(first_upd,ncol+2): ws.column_dimensions[get_column_letter(i)].width=22 if i!=first_upd+2 else 40
    sc=get_column_letter(first_upd+1)
    dv=DataValidation(type='list',formula1=STAT,allow_blank=True); ws.add_data_validation(dv); dv.add(f'{sc}4:{sc}{max(ws.max_row,4)}')
    ws.freeze_panes='C4'; ws.auto_filter.ref=f'A3:{get_column_letter(ncol+1)}{ws.max_row}'
    ws.cell(1,ncol+3,'← Back to Task list').hyperlink="#'Task list'!A1"
wb.save(OUT)
import os; print(os.path.getsize(OUT))
for t in T: print(t['code'],t['tab'],len(t['rows']),round(num(t['rows'][vcol(t['rows'])]).sum()))
