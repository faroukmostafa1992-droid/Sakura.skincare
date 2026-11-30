import { readFile } from 'node:fs/promises';
const sqlPath='supabase/security/order-workflow-schema-audit.sql';
const docPath='supabase/security/ORDER_WORKFLOW_AUDIT.md';
const workflowPath='.github/workflows/sakura-preview-checks.yml';
const sql=await readFile(sqlPath,'utf8');
const doc=await readFile(docPath,'utf8');
const workflow=await readFile(workflowPath,'utf8');
const stripped=sql.split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n').trim();
const statements=stripped.split(';').map(x=>x.trim()).filter(Boolean);
const checks=[
 ['audit script is read-only SELECT metadata queries',statements.length>=7&&statements.every(x=>x.toLowerCase().startsWith('select '))],
 ['columns metadata inspected',sql.includes('information_schema.columns')],
 ['RLS flags inspected',sql.includes('relrowsecurity')&&sql.includes('relforcerowsecurity')],
 ['policy expressions inspected',sql.includes('pg_policies')&&sql.includes('with_check')],
 ['anon/authenticated grants inspected',sql.includes('information_schema.table_privileges')&&sql.includes("grantee in ('anon','authenticated','PUBLIC')")],
 ['foreign key links inspected',sql.includes('pg_constraint')&&sql.includes('pg_get_constraintdef')],
 ['trigger metadata inspected',sql.includes('information_schema.triggers')],
 ['function signatures without bodies inspected',sql.includes('pg_get_function_identity_arguments')&&sql.includes('p.prosecdef')&&!sql.includes('pg_get_functiondef')],
 ['operator instructions documented',doc.includes('SQL Editor')&&doc.includes('orders')&&doc.includes('RLS')],
 ['workflow safety gate documented',doc.includes('New')&&doc.includes('Confirmed')&&doc.includes('inventory')],
 ['read-only SQL audit is executed in CI',workflow.includes('Run read-only schema audit against isolated fixture')&&workflow.includes('order-workflow-schema-audit.sql')]
];
for(const [name,ok] of checks) console.log((ok?'PASS':'FAIL')+' '+name);
const failed=checks.filter(([,ok])=>!ok);
if(failed.length)process.exit(1);
console.log('Order workflow schema audit checks passed.');
