-- Sakura Cosmetics: READ-ONLY Supabase security audit
-- Run this in SQL Editor before applying any RLS migration. These statements only inspect metadata.

-- 1) RLS enabled / forced on public tables and storage tables
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r','p') and n.nspname in ('public','storage')
order by n.nspname, c.relname;

-- 2) Existing policies (review every policy, especially anon write policies)
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public','storage')
order by schemaname, tablename, policyname;

-- 3) Table grants for anon/authenticated
select grantee, table_schema, table_name, privilege_type
from information_schema.role_table_grants
where grantee in ('anon','authenticated')
  and table_schema in ('public','storage')
order by table_schema, table_name, grantee, privilege_type;

-- 4) Public SECURITY DEFINER functions (review before exposing them)
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','storage') and p.prosecdef
order by n.nspname, p.proname;
