-- Sakura Manager supporting tables (safe additive migration)
-- Apply in Supabase SQL Editor only after reviewing; this does not alter existing tables.
create table if not exists public.sakura_inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id text not null,
  product_name text not null,
  size_label text,
  movement_type text not null check (movement_type in ('add','remove','set','sale','restore','damage','expired')),
  quantity numeric(12,2) not null,
  before_stock numeric(12,2),
  after_stock numeric(12,2),
  reason text,
  reference_order_id text,
  created_at timestamptz not null default now()
);

create index if not exists sakura_inventory_movements_product_created_idx
  on public.sakura_inventory_movements(product_id, created_at desc);

create table if not exists public.sakura_expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  expense_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists sakura_expenses_date_idx
  on public.sakura_expenses(expense_date desc);

-- RLS is enabled; access policies should be configured before connecting a public admin UI.
alter table public.sakura_inventory_movements enable row level security;
alter table public.sakura_expenses enable row level security;
