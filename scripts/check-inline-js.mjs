import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const files = ['index.html', 'admin.html', 'admin-access.html'];
let failures = 0;
for (const file of files) {
  const html = fs.readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (const match of scripts) {
    if (/\bsrc\s*=/.test(match[1]) || !match[2].trim()) continue;
    const temp = path.join(os.tmpdir(), 'sakura-inline-' + process.pid + '-' + checked + '.js');
    fs.writeFileSync(temp, match[2], 'utf8');
    const result = spawnSync(process.execPath, ['--check', temp], { encoding: 'utf8' });
    fs.unlinkSync(temp);
    checked++;
    if (result.status !== 0) {
      failures++;
      console.error('✗ ' + file + ' inline script #' + checked + '\n' + (result.stderr || result.stdout));
    }
  }
  if (!checked) { failures++; console.error('✗ No inline scripts found in ' + file); }
  else console.log('✓ ' + file + ': checked ' + checked + ' inline script(s)');
}
const storefront = fs.readFileSync('index.html', 'utf8');
if (!storefront.includes('create-order')) { failures++; console.error('✗ checkout create-order endpoint missing'); }
if (!storefront.includes('sakura_routines')) { failures++; console.error('✗ routine data connection missing'); }
if (!storefront.includes('product_id:x.product_id||x.key')) { failures++; console.error('✗ checkout product id mapping missing'); }
const admin = fs.readFileSync('admin.html', 'utf8');
if (!admin.includes('save_sakura_routine')) { failures++; console.error('✗ routine save RPC missing'); }
if (!admin.includes('10ml') || !admin.includes('Full Size')) { failures++; console.error('✗ mini/full size options missing'); }
if (failures) process.exit(1);
console.log('Sakura static checks passed.');
