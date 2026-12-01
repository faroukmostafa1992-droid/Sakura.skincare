import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync('google-backend/SakuraBackend.gs','utf8');
const checks=[
 ['admin actions guarded by key',src.includes('requireAdmin_(b.adminKey);')],
 ['admin product read endpoint',src.includes("a==='getAdminProducts'")],
 ['admin order read endpoint',src.includes("a==='getAdminOrders'")],
 ['delivered sales report endpoint',src.includes("a==='getDeliveredReport'")],
 ['5ml rejection regex',src.includes("/5\\s*ml/i")],
 ['Mini 10ml validation',src.includes("Mini must be 10ml")],
 ['deduction on confirmation',src.includes("if(to==='confirmed'){deductOrderStock_(id)")],
 ['restore only after recorded deduction',src.includes("if(to==='cancelled'&&orderStockWasDeducted_(id))")],
 ['inventory movement logging',src.includes("SHEETS.MOVES")],
 ['order status history logging',src.includes("SHEETS.HISTORY")],
 ['public products filtered by active and visibility',src.includes("filter(p=>truthy_(p.active)&&truthy_(p.store_visible))")],
 ['delivered-only report excludes shipping',src.includes("status).toLowerCase()==='delivered'") || src.includes("status).toLowerCase()==='delivered'")]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log('PASS',name)}
console.log('Google backend static smoke checks passed:',checks.length);
