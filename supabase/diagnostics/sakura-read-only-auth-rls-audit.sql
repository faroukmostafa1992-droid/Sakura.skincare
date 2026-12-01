-- Sakura Cosmetics Egypt: non-destructive Supabase recovery/security audit
-- Run in Supabase SQL Editor only if the project dashboard is accessible.
-- This file intentionally contains READ-ONLY queries. It does not modify schema/data.

-- 1) Table inventory and RLS enabled state
select n.nspname as schema_name, c.relname as table_name, c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where c.relkind in ('r','p') and n.nspname='public'
order by c.relname;

-- 2) Existing RLS policies (review; do not assume policy names or table coverage)
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public'
order by tablename, policyname;

-- 3) Functions executable by public/anon/authenticated; flag SECURITY DEFINER functions
select n.nspname schema_name, p.proname function_name,
       pg_get_function_identity_arguments(p.oid) arguments,
       p.prosecdef security_definer, r.rolname grantee
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
cross join pg_roles r
where n.nspname='public'
  and r.rolname in ('public','anon','authenticated')
  and has_function_privilege(r.oid,p.oid,'EXECUTE')
order by p.proname, r.rolname;

-- 4) Grants to anon/authenticated on public tables and sequences
select grantee, table_schema, table_name, privilege_type
from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated','PUBLIC')
order by table_name, grantee, privilege_type;

-- 5) Auth user existence check (replace email only if needed; does not reveal passwords)
select id, email, created_at, last_sign_in_at, confirmed_at, banned_until
from auth.users
where lower(email)=lower('farouk.mostafa1992@gmail.com');

-- 6) Admin profile inventory (schema-safe select; if the table is absent, skip)
select * from public.admin_profiles order by created_at desc;

-- Recovery notes:
-- Supabase billing/plan status is not reliably exposed by SQL. Verify billing separately.
-- Never enable public signup just to bootstrap an admin.
-- Never add anon write policies to orders, products, inventory, routines, expenses or admin tables.
-- Prefer an admin user provisioned via Supabase Auth Admin API/dashboard, then grant admin profile
-- membership in the app's existing authorization model. Verify RLS and RPC EXECUTE grants first.
