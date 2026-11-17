// THE MODEL PICKER, IN A REAL BROWSER.
//
// A picker that is proven only by its source code is not proven. This drives
// the real Edge: opens the real application, authenticates as the operator,
// opens the roster, reads what it actually rendered, and takes a picture of
// it. Every assertion is about the DOM the browser really produced.
//
//   node scripts/browser-model-picker.mjs

import fs from 'node:fs';
import path from 'node:path';
import { open, evaluate, click, screenshot, closeSession } from '../src/capabilities/browser-dev.mjs';

const APP = process.env.CIPHER_APP_URL || 'http://127.0.0.1:8741/constellation/index.html';
const TOKEN_FILE = process.env.CIPHER_OPERATOR_TOKEN || 'E:/CipherHome/state/http-auth/operator.token';
const SHOT_DIR = 'E:/CipherHome/state/screenshots';

const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();

console.log('\n=== OPEN THE REAL APPLICATION ===');
const opened = await open({ url: APP, waitUntil: 'load', timeoutMs: 30000 });
console.log(`  status ${opened.status}  title "${opened.title}"`);

// Authenticate from inside the page. The operator bearer is presented once,
// by the native bootstrap, exactly as the desktop application does it.
const auth = await evaluate({
  expression: `(async () => {
    const r = await fetch('/api/session/start', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ${token}', 'Content-Type': 'application/json' },
      body: '{}', credentials: 'same-origin'
    });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, role: j.role || null, csrf: Boolean(j.csrf) };
  })()`,
});
console.log(`  session: ${JSON.stringify(auth.value)}`);

// Reload so the chat boots with the session cookie in place.
await evaluate({ expression: 'location.reload()' });
await new Promise((r) => setTimeout(r, 4000));

const state = await evaluate({
  expression: `(() => ({
    auth: document.querySelector('#cipher-auth-state')?.textContent?.trim(),
    model: document.querySelector('#cipher-model-name')?.textContent?.trim(),
    connection: document.querySelector('#cipher-live-indicator')?.textContent?.trim(),
    hasToggle: Boolean(document.querySelector('#model-picker-toggle')),
    pickerHidden: document.querySelector('#model-picker')?.hidden
  }))()`,
});
console.log(`  ${JSON.stringify(state.value)}`);

console.log('\n=== OPEN THE ROSTER ===');
const clicked = await click({ selector: '#model-picker-toggle' });
console.log(`  clicked: ${clicked.ok}`);
await new Promise((r) => setTimeout(r, 2500));

const rendered = await evaluate({
  expression: `(() => {
    const panel = document.querySelector('#model-picker');
    const rows = [...document.querySelectorAll('.model-row')].map((row) => ({
      label: row.querySelector('.model-tier-label')?.textContent?.trim(),
      role: row.querySelector('.model-tier-role')?.textContent?.trim(),
      badge: row.querySelector('.model-badge')?.textContent?.trim(),
      live: Boolean(row.querySelector('.model-badge.live')),
      action: row.querySelector('.model-swap-btn')?.textContent?.trim() || row.querySelector('.model-current')?.textContent?.trim() || row.querySelector('.model-blocked')?.textContent?.trim() || null,
      facts: row.querySelector('.model-facts')?.textContent?.trim(),
    }));
    const considered = [...document.querySelectorAll('.model-considered-item')].map((i) => ({
      name: i.querySelector('.mc-name')?.textContent?.trim(),
      reason: i.querySelector('.mc-reason')?.textContent?.trim(),
    }));
    return {
      open: panel ? !panel.hidden : false,
      note: document.querySelector('#model-picker-note')?.textContent?.trim(),
      rows, considered,
      buttons: document.querySelectorAll('.model-swap-btn').length,
    };
  })()`,
});
const r = rendered.value;
console.log(`  panel open: ${r.open}`);
console.log(`  note: ${r.note}`);
console.log(`  tiers rendered: ${r.rows.length}`);
for (const row of r.rows) {
  console.log(`    ${row.live ? '*' : ' '} ${String(row.label).padEnd(13)} ${String(row.role).padEnd(10)} ${String(row.badge).padEnd(10)} ${row.action}`);
  console.log(`        ${row.facts}`);
}
console.log(`  considered and not offered: ${r.considered.length}`);
for (const c of r.considered) console.log(`    - ${c.name}: ${String(c.reason).slice(0, 100)}`);

const shot = await screenshot({ roots: [SHOT_DIR], path: 'model-roster-picker.png', fullPage: false });
console.log(`\n  screenshot: ${shot.path} (${shot.bytes} bytes)`);

await closeSession();

const ok = r.open && r.rows.length === 3 && r.considered.length > 0 && r.buttons >= 1 && shot.bytes > 2000;
console.log(ok ? '\n  PICKER PROVEN in a real browser.' : '\n  PICKER NOT PROVEN - see the output above.');
process.exitCode = ok ? 0 : 1;
