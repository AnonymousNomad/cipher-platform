import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
for (let i = 0; i < 60; i++) {
  const e = (await c.get('/api/engine')).data || {};
  const ph = e.system?.engine?.session_phase;
  console.log(i, 'phase', ph, 'ready', e.ready);
  if (ph === 'READY') break;
  await new Promise(r => setTimeout(r, 5000));
}
