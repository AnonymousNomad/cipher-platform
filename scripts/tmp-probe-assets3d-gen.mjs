import fs from 'node:fs';
import { generateAsset3D, assets3dState } from 'file:///E:/pc-manager/src/assets3d/routes.mjs';
const t0 = Date.now();
const r = await generateAsset3D({ image: 'E:/asset3d/TripoSR/examples/chair.png', output_name: 'bridge-chair', mc_resolution: 128, chunk_size: 4096 });
const out = { at: new Date().toISOString(), elapsed_ms: Date.now() - t0, ok: r.ok, error: r.error || null, mesh: r.mesh || null, placement: r.placement || null, receipt_id: r.receipt_id || null, log_tail: (r.log || '').slice(-600) };
fs.writeFileSync('E:/cipher-platform/evidence/asset3d-triposr-bridge-20261222.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out).slice(0, 1400));
