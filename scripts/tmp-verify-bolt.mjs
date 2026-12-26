import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
const eng = await c.get('/api/engine');
const models = await c.get('/api/models');
const e = eng.data || {};
const m = models.data || {};
console.log(JSON.stringify({
  engine_ready: e.ready, certified: e.certified, reason: e.reason,
  model: e.system?.engine?.model, arch: e.system?.engine?.arch_family, build: e.system?.engine?.build_id,
  load_ms: e.system?.engine?.load_ms, ctx: e.system?.config?.ctx_len, ngl: e.system?.config?.n_gpu_layers,
  tier_override: e.system?.config?.tier_id ?? null,
  active_tier: m.active_tier, live_tier: m.live_tier, live_model: m.live_model, live_ctx: m.live_ctx,
  tiers: (m.tiers || []).map(t => ({ id: t.id, ready: t.ready, verification: t.verification, battery: t.battery, active: t.active, certified_at: t.certified_at })),
  history: (m.history || []).slice(0, 2),
}, null, 1));
