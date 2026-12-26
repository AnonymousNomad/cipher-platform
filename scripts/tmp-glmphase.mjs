import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
for (let i = 0; i < 12; i++) {
  const e = (await c.get('/api/engine')).data || {};
  const t = (await c.get('/api/turn')).data || {};
  console.log(i, 'ready', e.ready, 'phase', e.system?.engine?.session_phase, 'reason', e.reason || null, 'turn.live', t.live, 'turn.phase', t.phase);
  if (e.ready && e.system?.engine?.session_phase === 'READY' && !t.live) break;
  await new Promise(r => setTimeout(r, 5000));
}
