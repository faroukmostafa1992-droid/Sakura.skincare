-- Sakura: atomic, admin-only manual inventory adjustment.
-- Products are locked and stock plus movement history are written in one transaction.
-- Apply only after reviewing the existing products schema and RLS.

create or replace function public.sakura_adjust_stock(
  p_product_id uuid,
  p_action text,
  p_quantity numeric,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = off
as $$
declare
  v_name text;
  v_size text;
  v_before numeric;
  v_after numeric;
  v_movement_qty numeric;
  v_movement_id uuid;
begin
  if lower(coalesce(auth.jwt()->>'email','')) <> 'farouk.mostafa1992@gmail.com' then
    raise exception 'Admin authorization required';
  end if;

  if p_product_id is null then
    raise exception 'Product ID is required';
  end if;
  if p_action is null or p_action not in ('add','remove','set') then
    raise exception 'Unsupported stock action';
  end if;
  if p_quantity is null or p_quantity::text in ('NaN','Infinity','-Infinity') or p_quantity < 0 then
    raise exception 'Quantity must be a finite non-negative number';
  end if;
  if p_action in ('add','remove') and p_quantity <= 0 then
    raise exception 'Add/remove quantity must be greater than zero';
  end if;

  select name, size_label, coalesce(stock,0)
    into v_name, v_size, v_before
    from public.products
    where id = p_product_id
    for update;

  if not found then
    raise exception 'Product not found';
  end if;
  if v_size is null or v_size not in ('10ml','Full Size') then
    raise exception 'Only 10ml and Full Size variants can be adjusted';
  end if;

  v_after := case
    when p_action = 'add' then v_before + p_quantity
    when p_action = 'remove' then v_before - p_quantity
    else p_quantity
  end;
  if v_after < 0 then
    raise exception 'Insufficient stock';
  end if;

  v_movement_qty := abs(v_after - v_before);
  if v_movement_qty = 0 then
    return jsonb_build_object(
      'changed', false, 'product_id', p_product_id,
      'before_stock', v_before, 'after_stock', v_after,
      'movement_type', p_action, 'quantity', 0, 'movement_id', null
    );
  end if;

  update public.products set stock = v_after where id = p_product_id;
  insert into public.sakura_inventory_movements
    (product_id, product_name, size_label, movement_type, quantity,
     before_stock, after_stock, reason)
  values
    (p_product_id::text, v_name, v_size, p_action, v_movement_qty,
     v_before, v_after, nullif(trim(coalesce(p_reason,'')), ''))
  returning id into v_movement_id;

  return jsonb_build_object(
    'changed', true, 'product_id', p_product_id,
    'before_stock', v_before, 'after_stock', v_after,
    'movement_type', p_action, 'quantity', v_movement_qty,
    'movement_id', v_movement_id
  );
end;
$$;

revoke all on function public.sakura_adjust_stock(uuid,text,numeric,text) from public, anon;
grant execute on function public.sakura_adjust_stock(uuid,text,numeric,text) to authenticated;
