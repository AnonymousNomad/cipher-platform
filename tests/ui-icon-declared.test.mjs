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
  // RETARGETED 2026-12-24 (operator: ModelScope moved out of the main face into Settings):
  // the approved face ships EXACTLY three pages (01 LOCAL index.html / 02 CLOUD cloud.html /
  // SETTINGS settings.html). 2026-12-26 (H5 SCHEDULED slot): the slots page slots.html
  // joins as a fourth page, reached from the left-rail SLOTS card, never a top nav tab.
  // The icon law is unchanged and applies to every shipped page; the count is locked in
  // both directions.
  assert.equal(files.length, 4, 'the approved face ships exactly four pages (01 LOCAL / 02 CLOUD / SETTINGS / SLOTS), found ' + files.length);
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
    // Browser semantics: a RELATIVE href resolves against the PAGE's own directory; an
    // ABSOLUTE href resolves against the served UI root. (The old check joined every
    // target onto UI_ROOT, which false-failed cloud.html's correct relative icon link -
    // a contract defect found by the retarget, 2026-12-20.)
    const base = target.startsWith('/') ? UI_ROOT : path.dirname(file);
    const onDisk = path.join(base, target.replace(/^\//, '').split('/').join(path.sep));
    if (!fs.existsSync(onDisk)) offenders.push(rel + ': declared icon ' + target + ' does not exist on disk');
  }
  assert.deepEqual(offenders, [], 'icon defects: ' + offenders.join('; '));
});
