# Sakura Cosmetics security notes

## Admin login
- The admin login page sends a Supabase email OTP/magic link only to the allowlisted existing account: `farouk.mostafa1992@gmail.com`.
- `shouldCreateUser: false` prevents the OTP flow from creating new accounts.
- `admin.html` now requires a Supabase session and the allowlisted email before its data-loading functions run. The UI stays hidden during session verification and includes sign-out.
- This browser-side allowlist is a UI guard, **not a substitute for database authorization**. A publishable key is safe to ship only when database/storage RLS policies are correctly restrictive.

## Required database policy posture (not yet applied)
The Supabase connection/metadata access was unavailable during this iteration, so the existing schema and policies have not been verified. Run `supabase/security/rls-audit.sql` first.

- **products:** anonymous users may SELECT only active and store-visible products. No anonymous INSERT/UPDATE/DELETE. Admin authenticated SELECT/INSERT/UPDATE/DELETE must be limited to the allowlisted email. UPDATE must have both USING and WITH CHECK.
- **orders:** no anonymous table SELECT or direct INSERT/UPDATE/DELETE. The storefront should submit orders only through the server-side `create-order` Edge Function; admin access is allowlisted.
- **inventory movements, expenses, routines, shipping settings:** admin-only table access. Public routines may be SELECTed only when published, if the schema supports that.
- **storage:** public read only for product images in the intended public bucket; uploads/updates/deletes must require admin authorization. Storage upsert requires INSERT + SELECT + UPDATE grants/policies.
- Never place service-role/secret keys in browser code. Edge Functions may use server-side secrets.

## Safe deployment sequence
1. Run the read-only audit SQL and inspect table definitions plus the `create-order` function.
2. Confirm that no anon write policies exist on products, orders, expenses, routines, inventory, or storage.
3. Implement/verify policies against the actual schema (do not blindly apply guessed migrations).
4. Test OTP for the admin account, anonymous catalog read, anonymous direct-write denial, Edge Function checkout, and admin CRUD.

## Atomic manual inventory adjustment
- Admin stock add/remove/set now calls `public.sakura_adjust_stock` rather than issuing a product UPDATE followed by a separate movement INSERT.
- The additive migration `supabase/migrations/20261201_sakura_stock_adjustment_atomic.sql` locks the product row, validates the admin email and supported variants (10ml / Full Size), updates stock and inserts movement history in the same transaction.
- Execute permission is revoked from PUBLIC/anon and granted to authenticated; the RPC also enforces the allowlisted admin email. The RPC returns no-op metadata when a set operation leaves stock unchanged.
- The migration is not applied to the live Supabase project until its actual schema/RLS audit and deployment approval are completed. Order-confirmation stock deductions are still not implemented by this RPC.
