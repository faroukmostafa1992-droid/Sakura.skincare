-- Atomic stock adjustment integration tests. Run in the isolated CI database after the migrations.
create or replace function public.ci_reject_stock_movement() returns trigger
language plpgsql as $$
begin
  if new.reason = 'CI force rollback' then
    raise exception 'CI movement log failure';
  end if;
  return new;
end;
$$;
create trigger ci_reject_stock_movement_trigger
before insert on public.sakura_inventory_movements
for each row execute function public.ci_reject_stock_movement();

set role authenticated;
do $$
declare
  v_result jsonb;
  v_stock numeric;
  v_count integer;
begin
  v_result := public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','add',2,'CI add');
  if (v_result->>'after_stock')::numeric <> 7 or not (v_result->>'changed')::boolean then
    raise exception 'Add did not produce 5 -> 7';
  end if;

  v_result := public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','remove',1,'CI remove');
  if (v_result->>'after_stock')::numeric <> 6 then
    raise exception 'Remove did not produce 7 -> 6';
  end if;

  v_result := public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','set',3.5,'CI set');
  if (v_result->>'after_stock')::numeric <> 3.5 then
    raise exception 'Set did not produce stock 3.5';
  end if;

  v_result := public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','set',3.5,'CI no-op');
  if (v_result->>'changed')::boolean or (v_result->>'quantity')::numeric <> 0 then
    raise exception 'No-op set should not create a movement';
  end if;

  begin
    perform public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','remove',99,'CI insufficient');
    raise exception 'Expected insufficient stock to be rejected';
  exception when others then
    if sqlerrm <> 'Insufficient stock' then raise; end if;
  end;

  begin
    perform public.sakura_adjust_stock('33333333-3333-4333-8333-333333333333','add',1,'CI invalid size');
    raise exception 'Expected 5ml product to be rejected';
  exception when others then
    if sqlerrm <> 'Only 10ml and Full Size variants can be adjusted' then raise; end if;
  end;

  begin
    perform public.sakura_adjust_stock('11111111-1111-4111-8111-111111111111','add',1,'CI force rollback');
    raise exception 'Expected movement insert trigger to fail';
  exception when others then
    if sqlerrm <> 'CI movement log failure' then raise; end if;
  end;

  select stock into v_stock from public.products
    where id='11111111-1111-4111-8111-111111111111';
  if v_stock <> 3.5 then
    raise exception 'Failed movement insert must roll stock back; expected 3.5, got %',v_stock;
  end if;

  select count(*) into v_count from public.sakura_inventory_movements
    where product_id='11111111-1111-4111-8111-111111111111';
  if v_count <> 3 then
    raise exception 'Expected exactly three successful movements, got %',v_count;
  end if;
end;
$$;
reset role;
drop trigger ci_reject_stock_movement_trigger on public.sakura_inventory_movements;
drop function public.ci_reject_stock_movement();
