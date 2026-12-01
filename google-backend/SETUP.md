# Sakura Google Sheets backend (preview / migration foundation)

**Google is the selected backend. Supabase is not part of this migration path.** The current Google Apps Script source is not yet deployed or connected to the live storefront; do not assume the migration is complete.

## Setup
1. Create a Google Sheet named `Sakura Database`.
2. Extensions → Apps Script. Paste `SakuraBackend.gs` into the script editor and save.
3. Run `setupSakura()` once to create Products, Orders, OrderItems, InventoryMovements, Expenses, and OrderStatusHistory tabs.
4. In Project Settings → Script Properties, set `ADMIN_KEY` to a strong random secret. Do not place it in public storefront code, screenshots, or chat.
5. Deploy → New deployment → Web app. Execute as: Me. Access: Anyone (needed for storefront product reads and checkout). This endpoint accepts public product reads and order creation; every admin action requires the private ADMIN_KEY. The public API must never expose that key.
6. Copy the deployed `/exec` URL. It is not connected to the storefront until the frontend API adapter is migrated and tested end-to-end.

## API actions
- GET `?action=products`: public active/visible product list.
- GET `?action=health`: health response.
- POST `action=createOrder`: public checkout creates an order and snapshots item prices, but does not deduct stock.
- Admin POST actions (must include `adminKey`): `saveProduct`, `deleteProduct`, `adjustStock`, `saveExpense`, `updateOrderStatus`.

## Order status/inventory workflow
- New → Confirmed → Preparing → Out for Delivery → Delivered.
- Cancel is allowed before Delivered from any non-terminal status.
- Stock is deducted exactly once on transition to Confirmed; stock sufficiency is validated for all line items first.
- Cancellation restores stock only if the order previously had a recorded deduction.
- Every status transition and stock change is recorded in OrderStatusHistory / InventoryMovements.
- Delivered orders are terminal and sales reporting must use Delivered only, excluding shipping.

## Important security/operational limits
- Anyone-access is the Google Apps Script Web App access mode, not public admin authorization. Admin actions check the secret key. Never send that key to a browser storefront.
- Apps Script is not a full authentication provider; this preview uses a shared secret for server-side admin requests. Production admin UI needs a secure server-side proxy/session and must not embed the secret in client code.
- Product size validation rejects 5ml; Mini size must be 10ml. Product edits preserve stock; stock is changed through `adjustStock`.
- Deleting a product referenced by order history is refused; hide/archive it instead.
- This source is a migration foundation, not a live deployment. Before wiring checkout/admin, verify Apps Script deployment, CORS behavior, authorization, backups, concurrency, and end-to-end order handling.
