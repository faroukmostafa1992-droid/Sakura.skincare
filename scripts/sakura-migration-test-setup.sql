-- isolated PostgreSQL fixture for Sakura manager migration tests
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END
$roles$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
LANGUAGE sql STABLE
AS $$ SELECT '{"email":"farouk.mostafa1992@gmail.com"}'::jsonb $$;
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  size_label text NOT NULL,
  stock numeric(12,2) NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS public.sakura_inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id text NOT NULL,
  product_name text NOT NULL,
  size_label text,
  movement_type text NOT NULL,
  quantity numeric NOT NULL,
  before_stock numeric,
  after_stock numeric,
  reason text,
  reference_order_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.sakura_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  description text NOT NULL,
  amount numeric NOT NULL,
  expense_date date NOT NULL DEFAULT current_date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.products(id,name,size_label,stock) VALUES
('11111111-1111-4111-8111-111111111111','Test Mini','10ml',5),
('22222222-2222-4222-8222-222222222222','Test Full','Full Size',10),
('33333333-3333-4333-8333-333333333333','Legacy 5ml','5ml',4)
ON CONFLICT (id) DO NOTHING;
-- Admin RPC test role needs catalog visibility in the isolated fixture only.
grant select on public.products to authenticated;
