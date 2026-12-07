-- Finance Control Tower: RetailEZ (Amazon Vendor Central, 1P) recon tables (7 Dec 2026).
-- RetailEZ is reconciled by invoice and payment, not by order item, so it has its own tables.
-- Each load is a run in recon_runs (channel = 'retailez'); every table below is a snapshot per run,
-- so a reload deletes the run's rows and inserts them again.

-- Payments received on Vendor Central (one row per payment)
create table rez_payments (
  run_id bigint not null references recon_runs(id) on delete cascade,
  payment_no text not null,
  payment_date date,
  amount numeric(14,2),
  payment_type text,
  payment_status text,
  primary key (run_id, payment_no)
);

-- Remittance lines inside each payment: invoices paid and deductions taken
create table rez_remittance_lines (
  id bigserial primary key,
  run_id bigint not null references recon_runs(id) on delete cascade,
  payment_no text not null,
  payment_date date,
  invoice_no text,
  invoice_date date,
  txn_type text,
  txn_description text,
  reference text,
  category text not null,            -- DF invoice | PO invoice | Returns | Discount share (allowance notes) | Shortage | Shortage reversal | TDS ...
  state text,                        -- state code from the invoice number (DF)
  df_warehouse text,
  po text,
  invoice_amount numeric(14,2),
  amount_paid numeric(14,2),         -- negative = deducted
  days_to_pay int
);
create index on rez_remittance_lines (run_id, category);
create index on rez_remittance_lines (run_id, invoice_no);

-- Our invoices and credit notes to RetailEZ (Odoo), matched to Vendor Central payments
create table rez_invoices (
  run_id bigint not null references recon_runs(id) on delete cascade,
  invoice_no text not null,
  move_type text,                    -- out_invoice | out_refund
  stream text,                       -- DF | PO | Credit note
  state text,
  odoo_ref text,                     -- PO number (PO) or Unicommerce order code (DF)
  odoo_so text,
  invoice_date date,
  due_date date,
  taxable numeric(14,2),
  total numeric(14,2),
  paid_vc numeric(14,2),
  last_payment_date date,
  open_amount numeric(14,2),
  days_overdue int,
  recon_status text,                 -- Paid | Short paid | Open - not due | Open - overdue | Before window - verify payment | Credit note - check it was deducted
  odoo_payment_state text,
  primary key (run_id, invoice_no)
);

-- Vendor Central purchase orders (PO stream), one row per PO
create table rez_pos (
  run_id bigint not null references recon_runs(id) on delete cascade,
  account text not null,
  po text not null,
  order_date date,
  status text,
  ship_to text,
  window_end text,
  requested_units int,
  accepted_units int,
  received_units int,
  cancelled_units int,
  requested_cost numeric(14,2),
  accepted_cost numeric(14,2),
  received_cost numeric(14,2),
  primary key (run_id, account, po)
);

-- Units Amazon returned to us (Vendor Central returns, VRET shipments)
create table rez_returns (
  id bigserial primary key,
  run_id bigint not null references recon_runs(id) on delete cascade,
  return_id text not null,           -- not unique: one return ID can cover several system refs
  return_date date,
  shipment_request_id text,          -- VRET...
  authorization_id text,
  vendor_code text,
  system_ref_no text,
  warehouse text,                    -- Amazon FC the unit left from
  quantity int,
  total_cost numeric(14,2)
);
create index on rez_returns (run_id, return_date);

-- Direct-fulfilment orders dispatched from our warehouses (Unicommerce REZ_DF_* lines)
create table rez_df_orders (
  run_id bigint not null references recon_runs(id) on delete cascade,
  sale_order_item_code text not null,
  order_code text,                   -- Amazon order ID
  channel_name text,
  state text,
  order_date timestamptz,
  dispatch_date timestamptz,
  sku text,
  total_price numeric(14,2),
  invoice_code text,
  item_status text,
  tracking_no text,
  primary key (run_id, sale_order_item_code)
);

-- Owner tasks R01..Rnn (same as the RetailEZ task Google Sheet)
create table rez_tasks (
  run_id bigint not null references recon_runs(id) on delete cascade,
  task_id text not null,
  title text not null,
  owner_name text,
  priority text,
  due_date date,
  description text,
  what_to_check text,
  where_to_check text,
  what_to_fill text,
  items int,
  value numeric(14,2),
  status text not null default 'Not started',
  sort_order int,
  primary key (run_id, task_id)
);

-- The items behind each task (invoice, payment, PO, return, note ...)
create table rez_task_items (
  id bigserial primary key,
  run_id bigint not null references recon_runs(id) on delete cascade,
  task_id text not null,
  item_ref text,
  item_type text,
  item_date date,
  amount numeric(14,2),
  details jsonb,
  status text not null default 'Not started',
  owner_name text,
  finding text,
  evidence_ref text,
  updated_by text,
  updated_on date
);
create index on rez_task_items (run_id, task_id);

alter table rez_payments enable row level security;
alter table rez_remittance_lines enable row level security;
alter table rez_invoices enable row level security;
alter table rez_pos enable row level security;
alter table rez_returns enable row level security;
alter table rez_df_orders enable row level security;
alter table rez_tasks enable row level security;
alter table rez_task_items enable row level security;

grant select, insert, update, delete on rez_payments, rez_remittance_lines, rez_invoices, rez_pos, rez_returns, rez_df_orders, rez_tasks, rez_task_items to service_role;
grant usage, select on all sequences in schema public to service_role;
