-- Sakura order workflow schema audit (READ-ONLY; no customer rows are queried)
-- Run in the Supabase SQL Editor for the exact project used by the storefront.
-- Outputs are schema metadata only; this script does not modify data, grants, or policies.

-- 1) Candidate table columns, including products, orders, item lines, and inventory.
select table_schema, table_name, ordinal_position, column_name, data_type, udt_name,
       is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name ~* '(order|product|inventory|movement|expense|routine)'
order by table_name, ordinal_position;

-- 2) RLS enabled/forced status for candidate tables.
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r','p')
  and c.relname ~* '(order|product|inventory|movement|expense|routine)'
order by c.relname;

-- 3) Existing policies and their expressions (policy metadata only).
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename ~* '(order|product|inventory|movement|expense|routine)'
order by tablename, policyname;

-- 4) Explicit table grants for anon/authenticated.
select table_schema, table_name, grantee, privilege_type, is_grantable
from information_schema.table_privileges
where table_schema = 'public'
  and table_name ~* '(order|product|inventory|movement|expense|routine)'
  and grantee in ('anon','authenticated','PUBLIC')
order by table_name, grantee, privilege_type;

-- 5) Foreign-key relationships involving candidate tables.
select con.conname as constraint_name,
       con.conrelid::regclass as source_table,
       con.confrelid::regclass as referenced_table,
       pg_get_constraintdef(con.oid) as definition
from pg_constraint con
where con.contype = 'f'
  and (con.conrelid::regclass::text ~* '(order|product|inventory|movement|expense|routine)'
       or con.confrelid::regclass::text ~* '(order|product|inventory|movement|expense|routine)')
order by con.conrelid::regclass::text, con.conname;

-- 6) Triggers on candidate tables (definition metadata only).
select event_object_schema, event_object_table, trigger_name, action_timing,
       event_manipulation, action_orientation, action_statement
from information_schema.triggers
where event_object_schema = 'public'
  and event_object_table ~* '(order|product|inventory|movement|expense|routine)'
order by event_object_table, trigger_name;

-- 7) Relevant function signatures and security-definer flags; no function bodies.
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       p.provolatile as volatility
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname ~* '(order|product|inventory|movement|routine|checkout|stock)'
order by p.proname, arguments;
