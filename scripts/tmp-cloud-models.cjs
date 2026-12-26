import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
const r = await c.get('/api/cloud/state', { timeoutMs: 60000 });
const d = r.data || {};
for (const disc of (d.discovery || [])) {
  console.log('== ' + disc.provider + ' (' + disc.count + ')');
  console.log((disc.models || []).join(', '));
}
