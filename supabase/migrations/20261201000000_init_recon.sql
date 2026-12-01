-- Finance Control Tower: core recon schema (v1, 1 Dec 2026)
-- Holds marketplace orders, OMS (Unicommerce) lines, settlements, returns, recon results,
-- team tasks/validation and claims. One schema per concern keeps reporting simple.

-- Tables live in public (prefixed recon_) so the Supabase API can reach them without extra settings.
-- RLS is on with no policies: anon/public keys cannot read or write; only the service role can.

-- Every raw export loaded (audit trail)
create table recon_source_files (
  id bigserial primary key,
  source text not null,              -- flipkart_orders | flipkart_returns | flipkart_pnl | flipkart_settled | uc_sale_orders | uc_courier_returns | seller_hub_returns ...
  channel text not null default 'flipkart',
  file_name text not null,
  period_from date, period_to date,
  row_count int,
  loaded_at timestamptz not null default now(),
  loaded_by text
);

-- Recon runs (one per refresh)
create table recon_runs (
  id bigserial primary key,
  channel text not null,
  order_period_from date, order_period_to date,
  run_at timestamptz not null default now(),
  notes text
);

-- Marketplace order items (Flipkart, later Amazon etc.)
create table recon_marketplace_order_items (
  channel text not null,
  order_item_id text not null,
  order_id text not null,
  order_date timestamptz,
  sku text,
  fulfilment_type text,
  order_item_status text,
  dispatched_date timestamptz,
  delivery_date timestamptz,
  cancellation_date timestamptz,
  awb text,
  item_value numeric(12,2),
  source_file_id bigint references recon_source_files(id),
  updated_at timestamptz not null default now(),
  primary key (channel, order_item_id)
);
create index on recon_marketplace_order_items (channel, order_id);

-- OMS lines (Unicommerce sale order items)
create table recon_oms_order_items (
  sale_order_item_code text primary key,
  display_order_code text,            -- marketplace order id (OD... for Flipkart)
  channel_name text,
  facility text,
  sku text,
  item_status text,
  package_status text,
  tracking_status text,
  courier_status text,                -- UD-NOT PICKED, RT-*, DL-RTO, LT-LOST ...
  courier text,
  awb text,
  invoice_code text,
  selling_price numeric(12,2),
  order_date timestamptz,
  dispatch_date timestamptz,
  delivery_time timestamptz,
  return_date timestamptz,
  reverse_pickup_code text,
  source_file_id bigint references recon_source_files(id),
  updated_at timestamptz not null default now()
);
create index on recon_oms_order_items (display_order_code, sku);

-- Settlement / payout ledger lines
create table recon_settlement_lines (
  id bigserial primary key,
  channel text not null,
  order_item_id text not null,
  txn_no smallint,                    -- Transaction-1..5 in the Flipkart P&L
  amount numeric(12,2),
  reason text,                        -- Forward Order Payment, Return Recovery ...
  txn_status text,
  payment_date date,
  account_type text,
  neft_utr text,
  source_file_id bigint references recon_source_files(id),
  unique nulls not distinct (channel, order_item_id, txn_no, neft_utr)
);
create index on recon_settlement_lines (channel, order_item_id);

-- Returns (customer returns + RTO)
create table recon_returns (
  channel text not null,
  return_id text not null,
  order_item_id text not null,
  return_type text,                   -- courier_return | customer_return
  return_status text,
  reason text, sub_reason text,
  expectation text,                   -- wait_refund, refund_expect, replace_expect ...
  result text,
  approval_date date,
  completion_date date,
  reverse_tracking_id text,
  pickup_status text,                 -- from Seller Hub Self Ship Returns (start/in_transit/...)
  new_order_item_id text,             -- replacement item
  source_file_id bigint references recon_source_files(id),
  updated_at timestamptz not null default now(),
  primary key (channel, return_id)
);
create index on recon_returns (channel, order_item_id);

-- Output of each recon run, per order item
create table recon_results (
  run_id bigint not null references recon_runs(id) on delete cascade,
  channel text not null,
  order_item_id text not null,
  oms_sale_order_item_code text,
  match_type text,                    -- Order ID + SKU | Order ID only | Superseded | Not found
  payout_tag text,                    -- P0..P6
  recon_tag text,                     -- F00..F91
  gap_tab text,                       -- G1..G9 or null when tallied
  amount_settled numeric(12,2),
  return_recovery numeric(12,2),
  value_ref numeric(12,2),
  primary key (run_id, channel, order_item_id)
);

-- Team checks: one row per gap item to confirm. This is the "validated data" layer.
create table recon_tasks (
  id bigserial primary key,
  channel text not null,
  gap_tab text not null,
  order_item_id text,
  return_id text,
  team text not null,                 -- Warehouse | Logistics | Marketplace | Finance | Catalog
  location text,
  what_to_check text,
  what_to_confirm text,
  owner_name text,
  due_date date,
  status text not null default 'Open' check (status in ('Open','In progress','Confirmed','Not as expected','Closed - no action')),
  finding text,                       -- what the team found
  evidence_ref text,                  -- POD link, ticket ID, photo, inward entry
  ticket_or_claim_id text,
  validated_by text,
  validated_on date,
  first_seen_run_id bigint references recon_runs(id),
  last_seen_run_id bigint references recon_runs(id),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (channel, gap_tab, order_item_id, return_id)
);

-- Claims raised with marketplaces / couriers
create table recon_claims (
  id bigserial primary key,
  channel text not null,
  counterparty text not null,         -- Flipkart | Delhivery | Xpressbees ...
  claim_type text not null,
  order_item_id text,
  awb text,
  amount_claimed numeric(12,2),
  raised_on date,
  claim_ref text,
  status text not null default 'To raise' check (status in ('To raise','Raised','Partly settled','Settled','Rejected','Withdrawn')),
  amount_settled numeric(12,2),
  settled_on date,
  settlement_ref text,
  task_id bigint references recon_tasks(id),
  updated_at timestamptz not null default now()
);

-- Validated view: only rows a team confirmed, or that the system tallied
create view recon_v_validated with (security_invoker = true) as
select r.run_id, r.channel, r.order_item_id, r.payout_tag, r.recon_tag, r.gap_tab, r.value_ref,
       coalesce(t.status, 'System tallied') as validation_status, t.finding, t.evidence_ref, t.validated_by, t.validated_on
from recon_results r
left join recon_tasks t on t.channel = r.channel and t.order_item_id = r.order_item_id and t.gap_tab = r.gap_tab
where r.gap_tab is null or t.status in ('Confirmed','Closed - no action');

-- Lock down: no public (anon) access; service role and dashboard users only.
alter table recon_source_files enable row level security;
alter table recon_runs enable row level security;
alter table recon_marketplace_order_items enable row level security;
alter table recon_oms_order_items enable row level security;
alter table recon_settlement_lines enable row level security;
alter table recon_returns enable row level security;
alter table recon_results enable row level security;
alter table recon_tasks enable row level security;
alter table recon_claims enable row level security;
