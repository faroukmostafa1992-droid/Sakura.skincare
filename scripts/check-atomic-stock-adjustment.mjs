import { readFile } from 'node:fs/promises';
const migration=await readFile('supabase/migrations/20261201_sakura_stock_adjustment_atomic.sql','utf8');
const admin=await readFile('admin.html','utf8');
const fixture=await readFile('scripts/sakura-migration-test-setup.sql','utf8');
const testSql=await readFile('scripts/sakura-migration-test-stock-adjustment.sql','utf8');
const workflow=await readFile('.github/workflows/sakura-preview-checks.yml','utf8');
const start=admin.indexOf("el('stockform').onsubmit=");
const end=admin.indexOf("el('productform').onsubmit=",start);
const stockHandler=start>=0&&end>start?admin.slice(start,end):'';
const checks=[
 ['RPC is SECURITY DEFINER with row_security disabled',migration.includes('security definer')&&migration.includes('set row_security = off')],
 ['RPC has a fixed admin email allowlist',migration.includes("farouk.mostafa1992@gmail.com")&&migration.includes("Admin authorization required")],
 ['product row is locked during adjustment',migration.includes('for update')],
 ['RPC validates action and finite quantities',migration.includes("p_action not in ('add','remove','set')")&&migration.includes("p_quantity::text in ('NaN','Infinity','-Infinity')")],
 ['RPC rejects unsupported legacy variant sizes',migration.includes("v_size not in ('10ml','Full Size')")],
 ['stock update and movement insert are part of one RPC transaction',migration.includes('update public.products set stock = v_after')&&migration.includes('insert into public.sakura_inventory_movements')],
 ['RPC execute is revoked from public/anon and granted only to authenticated',migration.includes('revoke all on function public.sakura_adjust_stock')&&migration.includes('grant execute on function public.sakura_adjust_stock')&&migration.includes('to authenticated')],
 ['admin stock form uses atomic RPC and no direct product update',stockHandler.includes("client.rpc('sakura_adjust_stock'")&&!stockHandler.includes(".from('products').update")&&!stockHandler.includes(".from('sakura_inventory_movements').insert")],
 ['CI fixture includes stock and legacy 5ml test variant',fixture.includes('stock numeric')&&fixture.includes("'Legacy 5ml','5ml'")],
 ['SQL integration tests add/remove/set, no-op, insufficient stock, 5ml rejection and rollback',testSql.includes("'add',2")&&testSql.includes("'remove',1")&&testSql.includes("'set',3.5")&&testSql.includes('Insufficient stock')&&testSql.includes('Only 10ml and Full Size variants can be adjusted')&&testSql.includes('CI movement log failure')],
 ['workflow applies atomic migration twice and runs stock RPC tests',workflow.includes('20261201_sakura_stock_adjustment_atomic.sql')&&workflow.includes('sakura-migration-test-stock-adjustment.sql')&&workflow.includes('sakura_adjust_stock')]
];
for(const [name,ok] of checks)console.log((ok?'PASS':'FAIL')+' '+name);
checks.push(['fixture authenticated role can verify stock after RPC',fixture.includes('grant select on public.products to authenticated;')]);
const productStart=admin.indexOf("el('productform').onsubmit=");
const productEnd=admin.indexOf('const DEFAULT_EASYBOX_RATES=',productStart);
const productHandler=productStart>=0&&productEnd>productStart?admin.slice(productStart,productEnd):'';
checks.push(['product stock field is read-only and edits cannot overwrite stock',admin.includes('id="stock"')&&admin.includes('readonly')&&productHandler.includes('stock:id?undefined:0')&&!productHandler.includes("stock:Number(el('stock').value)")]);
const failures=checks.filter(([,ok])=>!ok);
if(failures.length)process.exit(1);
console.log('Atomic stock adjustment static checks passed.');
