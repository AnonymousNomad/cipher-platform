const fs = require('node:fs');
let p = 'E:/pc-manager/src/models/roster.mjs';
let s = fs.readFileSync(p, 'utf8');
const a1 = "    placement: {\n      n_gpu_layers: 23,\n      cpu_tensor: '',\n      ctx: 2048,\n      threads: 8,\n      swa_full: false,\n    },";
const b1 = "    placement: {\n      n_gpu_layers: 22,\n      cpu_tensor: '',\n      ctx: 4096,\n      threads: 8,\n      swa_full: false,\n    },";
if (!s.includes(a1)) { console.log('placement anchor missing'); process.exit(1); }
s = s.replace(a1, b1);
const a2 = "      load_ms: 141504,\n      warmup_ms: 56922,\n      ask_ms: 22780,\n      measured_placement: 'n_gpu_layers 23, ctx 2048, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',\n      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-23: admission free_ram 7.88 GB, resident 5,976,281,696 B, gpu_bytes 5,483,426,944 B, state_estimate 16,777,216 B (uniform:attention-kv; deepseek2 MLA KV is under-estimated by the ctx*8192 fallback - known limit); /v1/chat HTTP 200 in 22.8 s (reply \"pong\"); template_source model-api. ctx 2048 keeps prompt + battery tokens inside the window.',";
const b2 = "      load_ms: 261465,\n      warmup_ms: 31014,\n      ask_ms: 15018,\n      measured_placement: 'n_gpu_layers 22, ctx 4096, batch 256/ubatch 128, --no-swa-full, no cpu-tensor pin',\n      note: 'MEASURED on the certified r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222), isolated probe, 2026-12-23: admission free_ram 9.36 GB, resident 6,212,837,152 B, gpu_bytes 5,246,871,488 B, state_estimate 33,554,432 B (uniform:attention-kv; deepseek2 MLA KV is under-estimated by the ctx*8192 fallback - known limit); /v1/chat HTTP 200 in 15.0 s (reply \"pong\"). ctx 4096 because a real daemon chat turn needs ~2,000 prompt tokens (ctx 2048 failed CONTEXT_EXCEEDED); ngl 22 because 23/ctx 2048 left too little VRAM for the wider context. Earlier placement ngl 23 / ctx 2048 also loaded READY (141.5 s) and passed 4/4 battery, but could not serve a chat turn.',";
if (!s.includes(a2)) { console.log('measured anchor missing'); process.exit(1); }
s = s.replace(a2, b2);
fs.writeFileSync(p, s);
let q = 'E:/pc-manager/src/models/registry.mjs';
let t = fs.readFileSync(q, 'utf8');
t = t.replace('LOADED READY on r8 at ngl 23 / ctx 2048 in 141.5 s (warmup 56.9 s); chat HTTP 200 in 22.8 s (reply pong). Admission: free_ram 7.88 GB (needs ~6.53 GB: resident 5,976,281,696 + state 16,777,216 + 512 MiB), gpu_bytes 5,483,426,944.', 'LOADED READY on r8 at ngl 22 / ctx 4096 in 261.5 s (warmup 31 s); chat HTTP 200 in 15.0 s (reply pong). Admission: free_ram 9.36 GB (needs ~6.76 GB: resident 6,212,837,152 + state 33,554,432 + 512 MiB), gpu_bytes 5,246,871,488. Earlier ngl 23 / ctx 2048 loaded READY and passed 4/4 but failed a real chat turn CONTEXT_EXCEEDED (prompt 1997 > 2048).');
t = t.replace("'E:/cipher-platform/evidence/r8b-glm-ngl23-ctx2048.json',", "'E:/cipher-platform/evidence/r8b-glm-ngl23-ctx2048.json', 'E:/cipher-platform/evidence/r8b-glm-ngl22-ctx4096.json',");
fs.writeFileSync(q, t);
console.log('glm placement updated to ngl 22 / ctx 4096');
