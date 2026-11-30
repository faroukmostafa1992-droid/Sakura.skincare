import { readFile } from 'node:fs/promises';
const admin = await readFile('admin.html','utf8');
const migration = await readFile('supabase/migrations/20261201_sakura_routines_shipping_rls.sql','utf8');
const checks = [
 ['shipping editor exists',admin.includes('shippingRatesEditor')],
 ['settings tab loads shipping settings',admin.includes("b.dataset.tab==='settings'" )],
 ['save and reload controls',admin.includes('saveShippingBtn')&&admin.includes('reloadShippingBtn')],
 ['settings table read/write adapter',admin.includes('sakura_shipping_settings')&&admin.includes('upsert(records,{onConflict:"setting_key"})')],
 ['all eight rate zones and prices',[
  ['القاهرة / الجيزة',70],['الدلتا / مدن القناة / الإسكندرية',85],['بني سويف / الفيوم / المنيا / سوهاج',85],['أسيوط / سوهاج / قنا',95],['الأقصر / أسوان',100],['الساحل / مطروح',130],['شرم الشيخ / الغردقة / الوادي الجديد',130],['شمال سيناء',160]
 ].every(([zone,fee])=>admin.includes(zone)&&admin.includes('"fee":'+fee))],
 ['ETA options',admin.includes('48 hours')&&admin.includes('72 hours')&&admin.includes('5 business days')],
 ['shipping policy controls', ['policyReturn','policyCollection','policyPartial','policyInspect','policyPickup'].every(x=>admin.includes(x))],
 ['10ml mini and Full Size only',admin.includes('<option>10ml</option><option>Full Size</option>')&&!admin.includes('<option>5ml</option>')],
 ['shipping table RLS enabled',migration.includes('alter table public.sakura_shipping_settings enable row level security;')],
 ['admin-only write policy',migration.includes('sakura_shipping_admin_all')&&migration.includes("lower(coalesce(auth.jwt()->>'email',''))='farouk.mostafa1992@gmail.com'")],
 ['public direct writes revoked',migration.includes('revoke insert, update, delete on public.sakura_routines, public.sakura_routine_items, public.sakura_shipping_settings, public.sakura_inventory_movements, public.sakura_expenses from anon;')]
];
for (const [name,ok] of checks) console.log((ok?'PASS':'FAIL')+' '+name);
const failed=checks.filter(([,ok])=>!ok);
if(failed.length)process.exitCode=1;
