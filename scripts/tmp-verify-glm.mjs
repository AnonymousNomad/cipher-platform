import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
const e = (await c.get('/api/engine')).data || {};
const m = (await c.get('/api/models')).data || {};
console.log(JSON.stringify({ ready: e.ready, certified: e.certified, model: e.system?.engine?.model, arch: e.system?.engine?.arch_family, ctx: e.system?.config?.ctx_len, ngl: e.system?.config?.n_gpu_layers, load_ms: e.system?.engine?.load_ms, active: m.active_tier, live: m.live_tier, tiers: (m.tiers || []).map(t => t.id + ':' + t.verification + ':' + t.battery + ':' + (t.active ? 'ACTIVE' : '')) }));
