import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
import { runCommand } from 'file:///E:/pc-manager/src/tui/commands.mjs';
const client = createClient();
const a = await runCommand({ type: 'command', name: 'asset3d', args: '', known: true }, { client, mode: 'none', width: 100 });
console.log(a.lines.join('\n').slice(0, 1500));
console.log('==== cloud state ====');
const c = await client.get('/api/cloud/state', { timeoutMs: 60000 });
const d = c.data || {};
console.log(JSON.stringify({ ok: c.ok, providers: (d.providers || []).map(p => ({ id: p.id, enabled: p.enabled, key: p.credential && p.credential.present })), discovery: (d.discovery || []).map(x => ({ provider: x.provider, count: x.count })), mission_route: d.mission_route }, null, 1).slice(0, 1800));
