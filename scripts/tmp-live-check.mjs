import { createClient } from 'file:///E:/pc-manager/src/tui/client.mjs';
const c = createClient();
const models = await c.get('/api/models');
const a3d = await c.get('/api/assets3d/state', { timeoutMs: 90000 });
const caps = await c.get('/api/capabilities');
const out = {
  base: c.baseUrl,
  models_ok: models.ok,
  active_tier: models.data?.active_tier,
  live_tier: models.data?.live_tier,
  tiers: (models.data?.tiers || []).map(t => ({ id: t.id, arch: t.arch, ready: t.ready, verification: t.verification })),
  considered: (models.data?.considered || []).filter(x => x.present).map(x => x.id),
  assets3d_ok: a3d.ok,
  assets3d_ready: a3d.data?.ready,
  assets3d_gpu: a3d.data?.components?.gpu,
  assets3d_models: (a3d.data?.models || []).map(m => m.id),
  caps_count: (caps.data?.capabilities || []).length,
};
console.log(JSON.stringify(out, null, 1));
