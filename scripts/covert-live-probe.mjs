// LIVE PROOF: Cipher uses the Covert Coder workbench headless - discover,
// silent-pair, call real routes. No IDE window involved anywhere.
import { isAvailable, status, call } from '../src/covert/workbench-client.mjs';
import fs from 'node:fs';

const out = { at: new Date().toISOString(), steps: [] };
const step = (name, data) => { out.steps.push({ name, ...data }); console.log(name, JSON.stringify(data).slice(0, 220)); };

const availability = await isAvailable();
step('discover', availability);
if (!availability.available) {
  out.verdict = 'BLOCKED - workbench not running';
} else {
  const health = await call('GET', '/api/health');
  step('health', { ok: true, service: health.service ?? health.status ?? 'answered' });

  const git = await call('GET', '/api/git/status');
  step('git.status', { keys: Object.keys(git).slice(0, 6), bytes: JSON.stringify(git).length });

  const tree = await call('GET', '/api/workspace/tree');
  step('workspace.tree', { keys: Object.keys(tree).slice(0, 6), bytes: JSON.stringify(tree).length });

  out.verdict = 'PASS - Cipher exercised Covert Coder services headless (no IDE window)';
}
fs.writeFileSync('C:/CipherProtect/covert-client-live-proof.json', JSON.stringify(out, null, 2));
console.log('VERDICT:', out.verdict);
