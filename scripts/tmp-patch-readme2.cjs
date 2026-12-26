const fs = require('node:fs');
const rp = 'E:/pc-manager/README.md';
let s = fs.readFileSync(rp, 'utf8');
const before = s;
const oldRow1 = '| **Serving on r7** (certified engine) | `cipher` Gemma 4 E4B heretic (resident); `cipher-omni` LFM3-Omni 2B (the live tier after the operator\'s persisted selection) |';
const newRow1 = '| **Serving on r8** (certified engine, llama.cpp b12969 all-family) | `cipher` Gemma 4 E4B heretic (resident); `cipher-omni` LFM3-Omni 2B (the live tier after the operator\'s persisted selection) |';
const oldRow2 = s.split('\n').find(l => l.startsWith('| **Blocked by the engine version / arch gate**'));
const newRow2 = '| **Admitted by the r8 engine, load-test pending** | `nemotron-3.5-bolt-e4b` (gemma4, 4.71 GB: loaded READY on r8 at ngl 40 / ctx 4096 in 65 s, chat HTTP 200 in 410 ms); `glm-4.7-flash-reap-23b-a3b` (deepseek2, 23B MoE), `swift-qwen4-35b-a3b` (qwen4exp, 35B MoE), `inkling-2-mini` (inkling2_loop, 26B MoE), `qwen4-35b-a3b` (qwen4exp, 2 shards) - arch admitted by r8, placement measurement pending |';
const oldRow3 = s.split('\n').find(l => l.startsWith('| **On disk, hardware-constrained (not yet served)**'));
const newRow3 = '| **On disk, hardware-constrained (not yet served)** | `gemma4-26b-a4b-uncensored-heretic` (13.29 GB, 30 layers: RAM admission passed in a freed-memory window on 2026-12-22 but the load was not completed) |';
if (oldRow2 && oldRow3) {
  s = s.split(oldRow1).join(newRow1);
  s = s.split(oldRow2).join(newRow2);
  s = s.split(oldRow3).join(newRow3);
}
s = s.split('The **Covert Engine (r7)** is a separate local runtime').join('The **Covert Engine (r8)** is a separate local runtime');
// 3D bridge section after the terminal client paragraph
const anchor = 'Configuration is environment-driven; nothing is required to boot:';
if (s.includes(anchor) && !s.includes('/api/assets3d/state')) {
  const add = '### Local 3D asset generation\n\nA separate Python/PyTorch bridge (not the Covert Engine) turns one image into a 3D mesh on the local GPU:\n`/api/assets3d/state` reports repo, weights, Python/torch and GPU honestly; `/api/assets3d/generate` runs TripoSR\n(`E:/asset3d`, torch 2.8.0+cu126 for Pascal) and records an `asset3d.generate` receipt. Terminal:\n`/asset3d` and `/asset3d generate <image> [--bake] [--res N]`. Measured placement on the 6 GB GTX 1060:\nmc-resolution 128 / chunk 4096 (256 raises CUDA OOM); one chair mesh in 40.7 s. Tests:\n`tests/assets3d-bridge.test.mjs`.\n\n' + anchor;
  s = s.replace(anchor, add);
}
if (s !== before) { fs.writeFileSync(rp, s); console.log('README r8 rows patched'); } else console.log('no change');
const rec = 'E:/pc-manager/docs/contest/M4_ENGINEERING_RECORD.md';
let t = fs.readFileSync(rec, 'utf8');
const tb = t;
t = t.split('npm test        # full suite: 1,692 tests, 0 failing (Node 26, Windows)').join('npm test        # full suite: 1,727 tests, 0 failing (Node 26, Windows)');
if (t !== tb) { fs.writeFileSync(rec, t); console.log('record patched'); } else console.log('record unchanged');
