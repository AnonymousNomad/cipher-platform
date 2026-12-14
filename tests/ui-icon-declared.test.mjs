// Every shipped page must declare its own icon. A page that declares none makes
// the browser request /favicon.ico; the daemon serves no such file, so every load
// of that page logs a 404 - a console error the product causes and can remove.
// The declared icon must also exist on disk, because a broken icon path is the
// same defect wearing a different hat.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const UI_ROOT = path.join(REPO, 'src', 'ui');

function htmlFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) out.push(full);
  }
  return out;
}

test('every shipped UI page declares an icon that exists on disk', () => {
  const files = htmlFiles(UI_ROOT);
  assert.ok(files.length >= 5, 'expected several shipped UI pages, found ' + files.length);
  const offenders = [];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(REPO, file).split(path.sep).join('/');
    const link = source.match(/<link\b[^>]*rel=["']?icon["']?[^>]*>/i);
    if (!link) {
      offenders.push(rel + ': no icon declared, so the browser requests /favicon.ico and gets a 404');
      continue;
    }
    const href = link[0].match(/href=["']([^"']+)["']/i);
    if (!href) {
      offenders.push(rel + ': the icon link carries no href');
      continue;
    }
    const target = href[1];
    if (/^(data:|https?:)/i.test(target)) continue;
    const onDisk = path.join(UI_ROOT, target.replace(/^\//, '').split('/').join(path.sep));
    if (!fs.existsSync(onDisk)) offenders.push(rel + ': declared icon ' + target + ' does not exist on disk');
  }
  assert.deepEqual(offenders, [], 'icon defects: ' + offenders.join('; '));
});
