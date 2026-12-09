"""Carry the team's updates from last run's Ops task sheet into this run's sheet.

  python3 carry.py --prev <last run's sheet, e.g. the Google Sheet exported as xlsx> --new <this run's Ops task sheet>

For every task tab (T01..T21), rows are matched on Task + Order Item ID (+ Return ID / claim type where the tab has them).
- Status, What you found, Evidence, Updated by and Update date are copied over when the team filled them in.
- A "Since last run" column marks each row New or Carried over.
- Rows that were in last run's sheet but are no longer flagged go to a "Closed since last run" tab, with whatever
  the team had written, so nothing they did is lost and the list of open items shrinks as gaps are fixed.
- The Task list gets "New this run" and "Closed since last run" counts, and keeps the task status the team set.
The --new file is updated in place.
"""
import argparse
import pandas as pd
import openpyxl
from openpyxl.styles import Font

TEAM = ['Status', 'What you found', 'Evidence / ticket / claim ID', 'Updated by', 'Update date']
KEYS = ['Task', 'Order Item ID', 'Return ID', 'Claim type']
DEFAULTS = {'Not started', '', 'nan', 'None'}  # 'No action needed' is a real team answer: carry it
HDR = 3  # header row of task tabs (1-based)


def norm(v):
    if v is None: return ''
    s = str(v).strip()
    return s[:-2] if s.endswith('.0') else s


def prev_rows(path):
    """{tab code: DataFrame} from last run's sheet; the team may have renamed columns slightly."""
    x = pd.ExcelFile(path); out = {}
    for s in x.sheet_names:
        if not (len(s) > 3 and s[0] == 'T' and s[1:3].isdigit()): continue
        df = pd.read_excel(x, sheet_name=s, header=HDR - 1, dtype=str).fillna('')
        df.columns = [str(c).strip() for c in df.columns]
        df = df.rename(columns={c: 'Evidence / ticket / claim ID' for c in df.columns if c.startswith('Evidence')})
        if 'Order Item ID' not in df: continue
        out[s[:3]] = (s, df[df['Order Item ID'].str.strip().ne('')])
    tl = pd.read_excel(x, sheet_name='Task list', dtype=str).fillna('') if 'Task list' in x.sheet_names else pd.DataFrame()
    return out, tl


def key(rec, cols):
    return tuple(norm(rec.get(c, '')) for c in KEYS if c in cols)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--prev', required=True); ap.add_argument('--new', required=True)
    a = ap.parse_args()
    prev, ptl = prev_rows(a.prev)
    wb = openpyxl.load_workbook(a.new)
    new_n, closed_n, carried_n = {}, {}, {}
    closed = []
    for ws in wb.worksheets:
        code = ws.title[:3]
        if not (ws.title[0] == 'T' and code[1:].isdigit()): continue
        hdr = [norm(c.value) for c in ws[HDR]]
        col = {h: i + 1 for i, h in enumerate(hdr) if h}
        if 'Order Item ID' not in col: continue
        p = prev.get(code)
        pmap = {}
        if p is not None:
            for r in p[1].to_dict('records'): pmap[key(r, p[1].columns)] = r
        since = col.get('Since last run') or (max(col.values()) + 1)
        h = ws.cell(HDR, since, 'Since last run'); h.font = Font(bold=True)
        seen = set(); n_new = n_car = 0
        for r in range(HDR + 1, ws.max_row + 1):
            rec = {hh: ws.cell(r, i).value for hh, i in col.items()}
            if not norm(rec.get('Order Item ID')): continue
            k = key(rec, col); old = pmap.get(k)
            if old is None:
                ws.cell(r, since, 'New'); n_new += 1; continue
            seen.add(k); ws.cell(r, since, 'Carried over'); n_car += 1
            for c in TEAM:
                v = norm(old.get(c, ''))
                if c in col and v and not (c == 'Status' and v in DEFAULTS):
                    ws.cell(r, col[c], v)
        n_closed = 0
        for k, old in pmap.items():
            if k in seen: continue
            n_closed += 1
            closed.append({'Task': code, 'Tab last run': p[0], **{c: old.get(c, '') for c in ['Location', 'Order Item ID', 'Order ID', 'Return ID', 'SKU', 'Value ₹', 'Owner'] + TEAM}})
        new_n[code], carried_n[code], closed_n[code] = n_new, n_car, n_closed
    # tasks that disappeared entirely
    for code, (tab, df) in prev.items():
        if code in new_n: continue
        for old in df.to_dict('records'):
            closed.append({'Task': code, 'Tab last run': tab, **{c: old.get(c, '') for c in ['Location', 'Order Item ID', 'Order ID', 'Return ID', 'SKU', 'Value ₹', 'Owner'] + TEAM}})
        closed_n[code] = len(df)
    # Closed tab
    if 'Closed since last run' in wb.sheetnames: del wb['Closed since last run']
    cs = wb.create_sheet('Closed since last run', index=2)
    cs.append(['Rows in last run\'s sheet that are no longer flagged: the Flipkart / Unicommerce data now tallies, so no further action is needed. What the team wrote is kept here.'])
    cs['A1'].font = Font(bold=True)
    cols = ['Task', 'Tab last run', 'Location', 'Order Item ID', 'Order ID', 'Return ID', 'SKU', 'Value ₹', 'Owner'] + TEAM
    cs.append([]); cs.append(cols)
    for c in cs[3]: c.font = Font(bold=True)
    for r in closed: cs.append([norm(r.get(c, '')) for c in cols])
    cs.freeze_panes = 'A4'
    # Task list counts and carried task status
    tl = wb['Task list']; th = [norm(c.value) for c in tl[1]]; tc = {h: i + 1 for i, h in enumerate(th) if h}
    for name in ['New this run', 'Closed since last run']:
        if name not in tc: tc[name] = max(tc.values()) + 1; tl.cell(1, tc[name], name).font = Font(bold=True)
    pstat = {norm(r.get('Task ID')): norm(r.get('Task status')) for r in ptl.to_dict('records')} if len(ptl) else {}
    for r in range(2, tl.max_row + 1):
        t = norm(tl.cell(r, tc['Task ID']).value)
        if not t: continue
        tl.cell(r, tc['New this run'], new_n.get(t, 0)); tl.cell(r, tc['Closed since last run'], closed_n.get(t, 0))
        if pstat.get(t) and pstat[t] not in DEFAULTS and 'Task status' in tc: tl.cell(r, tc['Task status'], pstat[t])
    wb.save(a.new)
    print('task new carried closed')
    for t in sorted(set(new_n) | set(closed_n)): print(t, new_n.get(t, 0), carried_n.get(t, 0), closed_n.get(t, 0))
    print('total', sum(new_n.values()), sum(carried_n.values()), sum(closed_n.values()))


if __name__ == '__main__':
    main()
