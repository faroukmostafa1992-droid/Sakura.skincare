# Sakura Google Sheets backend (preview)
1. Create a Google Sheet (blank).
2. Extensions > Apps Script. Replace the editor contents with `SakuraBackend.gs` from this repo and Save.
3. Select `setupSakura` and Run. Authorize. It creates tabs Products, Orders, OrderItems, InventoryMovements, Expenses.
4. In Apps Script: Project Settings > Script Properties add `ADMIN_KEY` with a long random value. Keep it private.
5. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Deploy and copy the URL ending in /exec.
6. The URL exposes public product reads and order creation; admin POST actions require ADMIN_KEY. Do not put the key in public storefront source. This backend is NOT connected to the existing storefront yet; frontend adapter migration and end-to-end test are next.
