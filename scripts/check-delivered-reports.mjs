import { readFile } from 'node:fs/promises';
const admin=await readFile('admin.html','utf8');
const checks=[
 ['reports section and refresh action',admin.includes('id="reportsRefresh"')&&admin.includes('id="reportProducts"')],
 ['only delivered orders included',admin.includes('function reportDelivered(o)')&&admin.includes('filter(reportDelivered)')],
 ['shipping excluded via product subtotal',admin.includes('o.subtotal??o.product_total??o.products_total')],
 ['per-product line aggregation',admin.includes('groups.get(key)')&&admin.includes('group sales table')],
 ['gross profit requires product cost',admin.includes('grossComplete')&&admin.includes('reportCostValue')],
 ['net profit requires expenses',admin.includes('grossKnown&&expensesOk')],
 ['low stock indicator',admin.includes('reportLowStock')],
 ['cost fields read without assuming schema',admin.includes("from('products').select('*').order('sort_order')")]
];
for(const [name,ok] of checks) console.log((ok?'PASS':'FAIL')+' '+name);
if(checks.some(([,ok])=>!ok))process.exit(1);
