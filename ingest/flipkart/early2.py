import pandas as pd, numpy as np
X='/mnt/project-files/finance-control-tower/flipkart-recon/SleepyHug_Flipkart_Fulfilment_Recon_SepOct2026.xlsx'
E=pd.read_pickle('early.pkl')
E=E[E['Channel Name'].str.startswith('FK_')|E['Channel Name'].eq('XB_MUM')].copy()
E['p']=E['Sale Order Item Code'].str.split('-').str[0].str[:-3]
E['usku']=E['Item SKU Code']
x=pd.ExcelFile(X)
out={}
for s in ['G3 RTO back, open on FK','G4 RTO not back','G5 Refunded, product not back','G6 Cust returns waiting']:
    g=x.parse(s,dtype=str); g['p']=g.order_item_id.str[:-3]
    pre=g[g.order_id.isna()].copy()
    mm=pre.merge(E,on='p',how='left',suffixes=('','_e'))
    mm['skuok']=mm.sku.eq(mm.usku)
    mm=mm.sort_values('skuok',ascending=False).drop_duplicates('return_id')
    out[s]=mm
    print('\n==',s,'pre-Sep:',len(pre),'found in UC Mar-Aug:',mm['Sale Order Item Code'].notna().sum(),'sku same:',mm.skuok.sum())
    print(mm['odt'].dt.to_period('M').value_counts().sort_index().to_dict())
    print(mm.groupby(['Shipping Package Status Code','Sale Order Item Status'],dropna=False).size().to_string())
    print('return date set:',mm['Return Date'].notna().sum(),' reverse pickup:',mm['Reverse Pickup Code'].notna().sum())
    print(mm['Shipping Courier Status'].value_counts(dropna=False).head(8).to_string())
pd.to_pickle(out,'early_match.pkl')
