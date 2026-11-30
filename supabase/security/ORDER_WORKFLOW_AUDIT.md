# Sakura order-workflow schema audit (read-only)

The order lifecycle/inventory automation must not be implemented against guessed table names or columns. The Supabase connection currently returns an authorization error, so this audit provides a safe schema-only way to unblock inspection.

## Run it
1. Open the Supabase dashboard for the **same project reference as the storefront** (`qumtsbxysauhujggdqjk`).
2. Open **SQL Editor** and create a new query.
3. Copy `order-workflow-schema-audit.sql` from this folder, run it, and export/copy the seven result sets. This query only reads PostgreSQL catalog metadata; it does not read customer rows or change schema/data/permissions.
4. Share the metadata result sets (not customer records) so the workflow migration can be matched to the actual orders, line-items, products, and existing inventory triggers/policies.

## Safety gate for the next migration
- Do not change the orders table, rename columns, or delete historical records.
- Use the actual order primary key and line-item relation discovered by the audit.
- New→Confirmed must atomically deduct the actual variant stock exactly once and write an inventory movement plus a status-history record.
- Cancellation restores only a deduction recorded for that order; use a unique order/product/variant deduction key to prevent duplicate restore.
- Confirmed→Preparing→Out for Delivery→Delivered must not make a second stock movement.
- Delivered product sales exclude shipping and only use persisted line-item snapshots; shipping remains a separate field.
- Terminal Delivered and Cancelled transitions are rejected except explicitly modeled returns/refunds.
- Admin RPCs must validate the admin JWT server-side and use least-privilege grants. Public checkout must remain limited to its existing endpoint and must not gain direct public write grants on manager tables.
- Apply additive migration only after schema/policy review and test it on a disposable branch or fixture first.

The audit is deliberately not an order workflow implementation. Until the actual schema and RLS can be reviewed, the dashboard must not pretend to confirm/cancel orders or deduct/restore inventory safely.
