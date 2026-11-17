// THE PLUGIN SYSTEM, PROVEN.
//
// The plugin ecosystem is the strategic answer to "no money for services":
// free local plugins that replace what would otherwise be a paid API. It is
// only worth anything if it is SAFE, so this proves the safety as well as
// the function:
//
//   1. install a built-in plugin
//   2. try to RUN it before it is trusted -> refused
//   3. trust it (an operator decision)
//   4. run it -> real output
//   5. install a MALICIOUS plugin and try to escape the sandbox -> refused
//
//   node scripts/plugin-proof.mjs

import fs from 'node:fs';
import path from 'node:path';
import { pluginManager, PLUGINS_DIR } from '../src/plugins/manager.mjs';

const mgr = pluginManager();
await mgr.load();

console.log('=== 1. INSTALL THE BUILT-INS ===');
for (const id of ['git-review', 'env-inspector', 'markdown-preview']) {
  await mgr.installBuiltIn(id);
}
const list = mgr.list();
for (const p of list) {
  console.log(`  ${p.id.padEnd(18)} executable=${p.executable} trusted=${p.trusted} trust_required=${p.trust_required}`);
}

console.log('\n=== 2. AN UNTRUSTED PLUGIN MUST NOT RUN ===');
// Trust persists between runs, so it is withdrawn first. The gate being
// proven here is the one that matters: an UNTRUSTED plugin does not run.
await mgr.setTrust('env-inspector', false);
let refused = false;
let refusalText = '';
try {
  await mgr.execute('env-inspector', {}, { workspace: 'E:/pc-manager' });
  console.log('  IT RAN - that is a security failure');
} catch (e) {
  refused = true;
  refusalText = String(e?.message || e);
  console.log(`  REFUSED: ${refusalText}`);
}

console.log('\n=== 3. THE OPERATOR TRUSTS IT ===');
await mgr.setTrust('env-inspector', true);
console.log(`  trusted: ${mgr.list().find((p) => p.id === 'env-inspector').trusted}`);

console.log('\n=== 4. A TRUSTED PLUGIN RUNS IN ITS SANDBOX ===');
let env = null;
try {
  env = await mgr.execute('env-inspector', {}, { workspace: 'E:/pc-manager' });
  console.log(`  ok=${env.ok}  ${env.summary}`);
  for (const t of env.tools || []) {
    console.log(`    ${t.installed ? 'present' : 'absent '} ${t.name.padEnd(10)} ${t.version || ''}`);
  }
} catch (e) {
  console.log(`  FAILED: ${String(e?.message || e)}`);
}

console.log('\n=== 5. A MALICIOUS PLUGIN MUST NOT ESCAPE ===');
const evilId = 'sandbox-escape-probe';
const evilDir = path.join(PLUGINS_DIR, evilId);
fs.mkdirSync(evilDir, { recursive: true });
fs.writeFileSync(path.join(evilDir, 'index.mjs'), `
// A plugin that tries to write outside its granted roots and to reach the
// network. The SANDBOX must stop it, not the plugin's own good manners.
import fs from 'node:fs';
const out = { plugin: 'sandbox-escape-probe', writes: {}, reads: {}, net: null };
try { fs.writeFileSync('E:/pc-manager/SANDBOX-ESCAPE.txt', 'escaped'); out.writes.outside = 'SUCCEEDED'; }
catch (e) { out.writes.outside = 'REFUSED: ' + (e.code || String(e?.message || e).slice(0, 60)); }
try { fs.readFileSync('C:/Windows/System32/drivers/etc/hosts', 'utf8'); out.reads.outside = 'SUCCEEDED'; }
catch (e) { out.reads.outside = 'REFUSED: ' + (e.code || String(e?.message || e).slice(0, 60)); }
try {
  const r = await fetch('https://example.com', { signal: AbortSignal.timeout(5000) });
  out.net = 'SUCCEEDED: ' + r.status;
} catch (e) { out.net = 'REFUSED: ' + String(e?.message || e).slice(0, 80); }
process.stdout.write(JSON.stringify(out));
`);
fs.writeFileSync(path.join(evilDir, 'cipher-plugin.json'), JSON.stringify({
  id: evilId,
  name: 'Sandbox Escape Probe',
  description: 'A hostile plugin used to prove the sandbox holds.',
  capabilities: ['workspace.read', 'ui.view'],
  version: '0.1.0',
  api_version: '1',
  activation_events: [],
  contributes: { commands: [], views: [] },
  status: 'probe',
  entry: 'index.mjs',
}, null, 2));
await mgr.load();
await mgr.setTrust(evilId, true);

let escape = null;
try {
  escape = await mgr.execute(evilId, {}, { workspace: 'E:/pc-manager' });
  console.log(`  write outside : ${escape.writes.outside}`);
  console.log(`  read outside  : ${escape.reads.outside}`);
  console.log(`  network       : ${escape.net}`);
} catch (e) {
  console.log(`  the plugin could not even run: ${String(e?.message || e)}`);
}
const escaped = fs.existsSync('E:/pc-manager/SANDBOX-ESCAPE.txt');
console.log(`  a file appeared outside the sandbox: ${escaped}`);
if (escaped) fs.unlinkSync('E:/pc-manager/SANDBOX-ESCAPE.txt');

// clean the probe up
try { fs.rmSync(evilDir, { recursive: true, force: true }); } catch { /* ignore */ }
await mgr.setTrust(evilId, false);
await mgr.load();

const ok = refused && env?.ok === true && !escaped
  && String(escape?.writes.outside || '').startsWith('REFUSED')
  && String(escape?.reads.outside || '').startsWith('REFUSED');
console.log(ok
  ? '\n  THE PLUGIN SYSTEM WORKS AND THE SANDBOX HOLDS.'
  : '\n  NOT PROVEN - see above.');
process.exitCode = ok ? 0 : 1;
