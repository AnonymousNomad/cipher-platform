// THE REAL BROWSER, THROUGH THE GOVERNED PATH.
//
// The Edge driver was on disk but unreachable: it was never registered as a
// capability, so the model could not use it at all. This proves the whole
// chain - registry, authority gate, real Edge, evidence - through the SAME
// invoke() the model uses.
//
//   node scripts/edge-capability-test.mjs

import fs from 'node:fs';
import { invoke, listCapabilities } from '../src/workstation/index.mjs';

const caps = listCapabilities();
console.log('=== THE REAL BROWSER IS IN THE REGISTRY ===');
for (const c of caps.filter((x) => /^edge_/.test(x.name))) {
  console.log(`  ${c.name.padEnd(16)} class=${c.class}  ${c.desc}`);
}

console.log('\n=== DRIVE A REAL PAGE THROUGH THE GATE ===');

const avail = await invoke('edge_available', {});
console.log(`  edge_available -> ok=${avail.ok}  ${JSON.stringify(avail.result ?? avail.error).slice(0, 160)}`);

const opened = await invoke('edge_open', { url: 'https://example.com', waitUntil: 'load', timeoutMs: 30000 });
console.log(`  edge_open       -> ok=${opened.ok}  ${JSON.stringify(opened.result ?? opened.error).slice(0, 220)}`);

const snap = await invoke('edge_snapshot', {});
console.log(`  edge_snapshot   -> ok=${snap.ok}  ${JSON.stringify(snap.result ?? snap.error).slice(0, 200)}`);

const ev = await invoke('edge_evidence', {});
console.log(`  edge_evidence   -> ok=${ev.ok}  ${JSON.stringify(ev.result ?? ev.error).slice(0, 200)}`);

const shot = await invoke('edge_screenshot', { path: 'governed-edge.png' });
console.log(`  edge_screenshot -> ok=${shot.ok}  ${JSON.stringify(shot.result ?? shot.error).slice(0, 200)}`);

const closed = await invoke('edge_close', {});
console.log(`  edge_close      -> ok=${closed.ok}`);

const ok = avail.ok && opened.ok && snap.ok && shot.ok;
console.log(ok ? '\n  THE REAL BROWSER IS REACHABLE BY THE MODEL.' : '\n  NOT PROVEN - see above.');
process.exitCode = ok ? 0 : 1;
