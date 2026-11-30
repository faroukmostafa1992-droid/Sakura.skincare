-- Sakura manager: routines and shipping settings (additive, non-destructive)
-- Apply in Supabase SQL Editor after reviewing. Admin policies are limited to the configured JWT email.
-- Public can SELECT only visible routines and their items; public writes are not granted.

create table if not exists public.sakura_routines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(12,2) not null check (price >= 0),
  image_url text,
  active boolean not null default true,
  store_visible boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.sakura_routine_items (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.sakura_routines(id) on delete cascade,
  product_id text not null,
  product_name text not null,
  size_label text not null check (size_label in ('10ml','Full Size')),
  quantity numeric(12,2) not null check (quantity > 0),
  created_at timestamptz not null default now()
);
create index if not exists sakura_routine_items_routine_idx on public.sakura_routine_items(routine_id);
create unique index if not exists sakura_routine_items_variant_unique on public.sakura_routine_items(routine_id,product_id);
create table if not exists public.sakura_shipping_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.sakura_shipping_settings(setting_key,setting_value) values
('easy_box_rates', '[
 {"zone":"Cairo / Giza","fee":70,"eta":"48 hours"},
 {"zone":"Delta / Canal cities / Alexandria","fee":85,"eta":"72 hours"},
 {"zone":"Beni Suef / Fayoum / Minya / Sohag","fee":85,"eta":"72 hours"},
 {"zone":"Assiut / Sohag / Qena","fee":95,"eta":"72 hours"},
 {"zone":"Luxor / Aswan","fee":100,"eta":"72 hours"},
 {"zone":"Coast / Matrouh","fee":130,"eta":"72 hours"},
 {"zone":"Sharm El Sheikh / Hurghada / New Valley","fee":130,"eta":"5 business days"},
 {"zone":"North Sinai","fee":160,"eta":"5 business days"}
]'::jsonb)
on conflict(setting_key) do nothing;
insert into public.sakura_shipping_settings(setting_key,setting_value) values
('shipping_policy','{"return_before_delivery":"free","collection":"free","partial_return_exchange":"free","open_inspect":"on_request","pickup_min_shipments":10}'::jsonb)
on conflict(setting_key) do nothing;

alter table public.sakura_routines enable row level security;
alter table public.sakura_routine_items enable row level security;
alter table public.sakura_shipping_settings enable row level security;
alter table public.sakura_inventory_movements enable row level security;
alter table public.sakura_expenses enable row level security;

-- Public storefront read only for active/visible routines and their items.
drop policy if exists sakura_routines_public_read on public.sakura_routines;
create policy sakura_routines_public_read on public.sakura_routines
for select to anon, authenticated using (active=true and store_visible=true);
drop policy if exists sakura_routines_admin_all on public.sakura_routines;
create policy sakura_routines_admin_all on public.sakura_routines
for all to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com');

drop policy if exists sakura_routine_items_public_read on public.sakura_routine_items;
create policy sakura_routine_items_public_read on public.sakura_routine_items
for select to anon, authenticated using (
 exists(select 1 from public.sakura_routines r where r.id=routine_id and r.active=true and r.store_visible=true)
);
drop policy if exists sakura_routine_items_admin_all on public.sakura_routine_items;
create policy sakura_routine_items_admin_all on public.sakura_routine_items
for all to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com');

drop policy if exists sakura_shipping_public_read on public.sakura_shipping_settings;
create policy sakura_shipping_public_read on public.sakura_shipping_settings
for select to anon, authenticated using (true);
drop policy if exists sakura_shipping_admin_all on public.sakura_shipping_settings;
create policy sakura_shipping_admin_all on public.sakura_shipping_settings
for all to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com');

-- Existing manager tables: authenticated admin only; no anon policies or anon write grants.
drop policy if exists sakura_inventory_admin_all on public.sakura_inventory_movements;
create policy sakura_inventory_admin_all on public.sakura_inventory_movements
for all to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com');
drop policy if exists sakura_expenses_admin_all on public.sakura_expenses;
create policy sakura_expenses_admin_all on public.sakura_expenses
for all to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com')
with check (lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com');

grant select on public.sakura_routines, public.sakura_routine_items, public.sakura_shipping_settings to anon, authenticated;
grant insert, update, delete on public.sakura_routines, public.sakura_routine_items, public.sakura_shipping_settings to authenticated;
grant select, insert, update, delete on public.sakura_inventory_movements, public.sakura_expenses to authenticated;
revoke insert, update, delete on public.sakura_routines, public.sakura_routine_items, public.sakura_shipping_settings, public.sakura_inventory_movements, public.sakura_expenses from anon;

-- Atomic admin routine save. Validates item IDs against the existing products table
-- and accepts only existing variants whose size_label is 10ml or Full Size.
create or replace function public.save_sakura_routine(
  p_routine_id uuid,
  p_name text,
  p_description text,
  p_price numeric,
  p_image_url text,
  p_visible boolean,
  p_sort_order integer,
  p_items jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_item jsonb;
  v_product_name text;
  v_size text;
  v_requested_size text;
  v_product_id text;
  v_quantity numeric;
begin
  if lower(coalesce(auth.jwt()->>'email','')) <> 'farouk.mostafa1992@gmail.com' then
    raise exception 'Admin authorization required';
  end if;
  if trim(coalesce(p_name,'')) = '' or p_price is null or p_price < 0 then
    raise exception 'Name and non-negative routine price are required';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then
    raise exception 'Routine must contain between 1 and 20 items';
  end if;

  -- Validate all items before changing routine rows.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := v_item->>'product_id';
    v_requested_size := v_item->>'size_label';
    v_quantity := (v_item->>'quantity')::numeric;
    if v_product_id is null or v_requested_size not in ('10ml','Full Size') or v_quantity is null or v_quantity <= 0 or v_quantity <> trunc(v_quantity) then
      raise exception 'Invalid routine item';
    end if;
    select name, size_label into v_product_name, v_size
      from public.products where id::text = v_product_id;
    if not found or v_size not in ('10ml','Full Size') or v_size <> v_requested_size then
      raise exception 'Product variant not found or unsupported size';
    end if;
  end loop;

  if p_routine_id is null then
    insert into public.sakura_routines(name,description,price,image_url,active,store_visible,sort_order)
    values(trim(p_name),nullif(trim(p_description),''),p_price,nullif(trim(p_image_url),''),true,coalesce(p_visible,true),coalesce(p_sort_order,0))
    returning id into v_id;
  else
    update public.sakura_routines set name=trim(p_name),description=nullif(trim(p_description),''),
      price=p_price,image_url=nullif(trim(p_image_url),''),store_visible=coalesce(p_visible,true),
      sort_order=coalesce(p_sort_order,0),updated_at=now()
    where id=p_routine_id returning id into v_id;
    if v_id is null then raise exception 'Routine not found'; end if;
  end if;

  delete from public.sakura_routine_items where routine_id=v_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id := v_item->>'product_id';
    v_quantity := (v_item->>'quantity')::numeric;
    select name,size_label into v_product_name,v_size from public.products where id::text=v_product_id;
    insert into public.sakura_routine_items(routine_id,product_id,product_name,size_label,quantity)
    values(v_id,v_product_id,v_product_name,v_size,v_quantity);
  end loop;
  return v_id;
end;
$$;
revoke all on function public.save_sakura_routine(uuid,text,text,numeric,text,boolean,integer,jsonb) from public, anon;
grant execute on function public.save_sakura_routine(uuid,text,text,numeric,text,boolean,integer,jsonb) to authenticated;
