const fs = require('node:fs');
const p = 'E:/pc-manager/src/models/registry.mjs';
let s = fs.readFileSync(p, 'utf8');
const old = "    role: 'planning_debug_alternate_candidate', qualification_scope: 'ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED',";
const neu = "    role: 'planning_debug_alternate', qualification_scope: 'R8_ADMITTED_MEASURED',";
if (!s.includes(old)) { console.log('glm role anchor missing'); process.exit(1); }
s = s.replace(old, neu);
const old2 = "    runtime_scope: 'arch deepseek2 - LOADED AND RAN on b11960-vulkan llama-bench (r7 lineage) 2026-12-21: deepseek2 30B.A3B 23.00 B, ngl 0 CPU-only pp8 1.43 t/s / tg2 1.39 t/s; r7/covert-engine family gate for deepseek2 and placement/batteries NOT RUN. licence MIT.',";
const neu2 = "    runtime_scope: 'deepseek2 admitted by the r8 engine (build covert-engine-inprocess-b12969-allfam-r8-20261222): LOADED READY on r8 at ngl 23 / ctx 2048 in 141.5 s (warmup 56.9 s); chat HTTP 200 in 22.8 s (reply pong). Admission: free_ram 7.88 GB (needs ~6.53 GB: resident 5,976,281,696 + state 16,777,216 + 512 MiB), gpu_bytes 5,483,426,944. Earlier b11960-vulkan llama-bench 2026-12-21: deepseek2 30B.A3B 23.00 B, ngl 0 CPU-only pp8 1.43 t/s / tg2 1.39 t/s. licence MIT.',";
if (s.includes(old2)) s = s.replace(old2, neu2);
const old3 = "    evidence_refs: ['E:/cipher-platform/evidence/lineup-v2-downloads-20261221.log', 'E:/cipher-platform/evidence/loadtests-20261221-inkling-glm.txt'],";
const neu3 = "    evidence_refs: ['E:/cipher-platform/evidence/lineup-v2-downloads-20261221.log', 'E:/cipher-platform/evidence/loadtests-20261221-inkling-glm.txt', 'E:/cipher-platform/evidence/r8b-glm-ngl23-ctx2048.json', 'E:/cipher-platform/evidence/offload-probe-glm-ngl23-r8.json'],";
if (s.includes(old3)) s = s.replace(old3, neu3);
fs.writeFileSync(p, s);
console.log('glm registry updated');
