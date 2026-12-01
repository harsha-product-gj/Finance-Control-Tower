import pandas as pd, numpy as np, sys
sys.path.insert(0,'/tmp/claude-0/work')
from load import simple
D='/tmp/claude-0/fk/'; S='/mnt/user-data/uploads/Downloads/FK_recon/'
E=pd.concat([pd.read_csv(S+f,dtype=str,low_memory=False).assign(src=f) for f in ['uc_sale_orders_MarMay.csv','uc_sale_orders_JunAug.csv']])
E['odt']=pd.to_datetime(E['Order Date as dd/mm/yyyy hh:MM:ss'],dayfirst=True,errors='coerce')
print(E.groupby('src').odt.agg(['min','max','count']))
print(E['Channel Name'].value_counts().head(15))
E.to_pickle('early.pkl')
