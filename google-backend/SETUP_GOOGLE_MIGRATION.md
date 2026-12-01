# Sakura Google Backend - direct setup
This source is **not yet deployed or connected to the live storefront**. It is the backend foundation.

## Create the Google database
1. Create a Google Sheet named `Sakura Database`.
2. Open Extensions → Apps Script.
3. Replace the editor contents with `google-backend/SakuraGoogleBackend.gs` from this repository and save.
4. Select and run `setupSakuraGoogle`. Approve Google permissions. This creates the tabs (headers only; existing populated tabs are not overwritten).
5. Apps Script → Project Settings → Script Properties. Add `ADMIN_KEY` with a strong random secret. Never paste it in storefront JavaScript or share it in chat.
6. Deploy → New deployment → Web app. Execute as **Me**. Access **Anyone** for public product reads and order creation. Admin read/write calls still require the secret.
7. Copy the `/exec` URL. The storefront is **not connected yet**; its frontend adapter must be changed and tested before taking orders through this endpoint.

## Public endpoints
- GET `?action=health`
- GET `?action=products` (active + visible only)
- GET `?action=routines` (active + visible only)
- POST `{action:"createOrder", ...}` saves the order and item price snapshots; it does not deduct inventory.

## Admin POST actions
All admin requests require `adminKey` and must be sent from a protected server-side proxy/session, **not from public frontend code**:
`getAdminProducts`, `getAdminOrders`, `getExpenses`, `getRoutines`, `getSettings`, `saveProduct`, `deleteProduct`, `adjustStock`, `saveExpense`, `updateOrderStatus`, `saveRoutine`, `deleteRoutine`, `saveSettings`, `getDeliveredReport`.

## Order logic
New → Confirmed → Preparing → Out for Delivery → Delivered / Cancelled. Confirmation deducts stock; cancellation restores only if a deduction is recorded. Sales report only counts Delivered orders and excludes shipping. Mini is restricted to 10ml; 5ml is rejected.

## Still required before live use
- Deploy Apps Script and supply the Web App URL for integration.
- Secure admin through a server-side proxy; do not embed `ADMIN_KEY` in the public client.
- Frontend connection and end-to-end test (order saved before WhatsApp handoff).
- Configure product cost data and verify gross/net profit accounting.
- Back up existing data before migration; setup does not overwrite non-empty tabs.
