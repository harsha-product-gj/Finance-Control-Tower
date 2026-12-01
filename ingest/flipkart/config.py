"""Run settings for the Flipkart recon, so the same scripts run for any window.

Set through environment variables (run_recon.sh sets them from its arguments):
  FK_FROM, FK_TO   order window, e.g. 2026-10-01 / 2026-11-30 (orders placed in it are reconciled)
  FK_ASOF          the "today" used for ageing and claim deadlines (default: today in IST)
  FK_IN            folder with this run's exports (fk_*.xlsx, uc_*.csv)
  FK_WORK          scratch folder for intermediate pickles
  FK_OUT           folder the workbooks are written to
  FK_SKU_MASTER    SKU master xlsx (columns SKU, Model Name, Size, FSN)

Input file names in FK_IN (any number of parts per report, matched by prefix):
  fk_orders_*.xlsx, fk_returns_*.xlsx, fk_pnl_*.xlsx   Seller Hub reports (Orders / Returns / Orders P&L)
  fk_settled_YYYY-MM*.xlsx                            Seller Hub Settled Transactions, one per payout month
  uc_sale_orders*.csv, uc_courier_returns*.csv, uc_reverse_pickup*.csv   Unicommerce all-facility exports
"""
import glob, os, re
from datetime import datetime, timedelta, timezone
import pandas as pd

def _d(p): return p.rstrip('/') + '/'

IST = timezone(timedelta(hours=5, minutes=30))
FROM = pd.Timestamp(os.environ.get('FK_FROM', '2026-09-01'))
TO = pd.Timestamp(os.environ.get('FK_TO', '2026-10-31'))
TODAY = pd.Timestamp(os.environ.get('FK_ASOF') or datetime.now(IST).strftime('%Y-%m-%d'))
D = _d(os.environ.get('FK_IN', '/tmp/claude-0/fk/'))
WORK = _d(os.environ.get('FK_WORK', '/tmp/claude-0/work/'))
OUT = _d(os.environ.get('FK_OUT', '/mnt/project-files/finance-control-tower/flipkart-recon/'))
SKU_MASTER = os.environ.get('FK_SKU_MASTER', '/mnt/project-files/uploads/hearth/db2591fe-0700-4430-851c-82a68e156dfa')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)

def mon(t): return t.strftime('%b')
# Text used in file names and sheet notes
MONTHS = mon(FROM) if (FROM.year, FROM.month) == (TO.year, TO.month) else f'{mon(FROM)}-{mon(TO)}'   # 'Sep-Oct'
LABEL = MONTHS.replace('-', '') + str(TO.year)                                                       # 'SepOct2026'
PERIOD = f"{FROM.day} {FROM.strftime('%b')} to {TO.day} {TO.strftime('%b %Y')}"                     # '1 Sep to 31 Oct 2026'
BEFORE = mon(FROM)                       # orders "before Sep"
AFTER = mon(TO)                          # returns requested "after Oct"
NEXT = mon(TO + pd.offsets.MonthBegin(1))  # the following month, e.g. 'Nov'
NEXT_LONG = (TO + pd.offsets.MonthBegin(1)).strftime('%B')
PREPARED = TODAY.strftime('%-d %b %Y')

def files(pattern, required=True):
    f = sorted(glob.glob(D + pattern))
    if required and not f: raise SystemExit(f'No input matching {D}{pattern}')
    return f

SETTLED = files('fk_settled_*.xlsx')
_pm = sorted({m.group(0) for f in SETTLED for m in [re.search(r'\d{4}-\d{2}', os.path.basename(f))] if m})
PAY = '-'.join(pd.Timestamp(p + '-01').strftime('%b') for p in ([_pm[0], _pm[-1]] if len(_pm) > 1 else _pm)) or 'settled'  # payout months, e.g. 'Oct' or 'Oct-Nov'

def path(name): return OUT + name.format(label=LABEL, pay=PAY.replace('-', '') + str(TO.year))
V01 = path('SleepyHug_Flipkart_Recon_v0.1_{pay}.xlsx')
PAYOUT = path('SleepyHug_Flipkart_Payout_Recon_{label}.xlsx')
FULFIL = path('SleepyHug_Flipkart_Fulfilment_Recon_{label}.xlsx')
FULFIL_A = path('SleepyHug_FK_Fulfilment_Recon_A_Gaps_and_Tasks_{label}.xlsx')
FULFIL_B = path('SleepyHug_FK_Fulfilment_Recon_B_All_Orders_{label}.xlsx')
OPS = path('SleepyHug_FK_Ops_Task_Sheet_{label}.xlsx')
M1 = WORK + 'm1.pkl'
