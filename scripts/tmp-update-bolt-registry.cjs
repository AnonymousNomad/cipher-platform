const fs = require('node:fs');
const p = 'E:/pc-manager/src/models/registry.mjs';
let s = fs.readFileSync(p, 'utf8');
const old1 = "    role: 'npc_persona_seat_candidate', qualification_scope: 'ARTIFACT_VERIFIED_NOT_ROLE_QUALIFIED',\n    artifact_status: 'ARTIFACT_VERIFIED_PUBLISHER_LFS_OID',\n    runtime_scope: 'gemma4 family admitted by the R7 gate; LOADED AND RAN on b11960-vulkan llama-bench (r7 lineage) 2026-12-21: gemma4 E4B 7.52 B, ngl 0 CPU-only pp16 16.81 t/s / tg4 3.44 t/s; r7/covert-engine load, placement, batteries NOT RUN. licence openmdw-1.1 (text not yet read).',";
const new1 = "    role: 'npc_persona_seat', qualification_scope: 'R8_CERTIFIED',\n    artifact_status: 'ARTIFACT_VERIFIED_PUBLISHER_LFS_OID',\n    runtime_scope: 'r8 engine (llama.cpp b12969, build covert-engine-inprocess-b12969-allfam-r8-20261222): CERTIFIED 2026-12-23 — loaded READY at ngl 40 / ctx 4096 / --no-swa-full in ~120 s (load_ms 82553 in the swap), resident 175,886,272 B, gpu_bytes 4,884,595,968 B; 4/4 battery PASS on the live engine (TOOL, CODE, AGENT, REFUSE); live chat turn on the terminal client returned \"pong\". Earlier b11960-vulkan llama-bench 2026-12-21 (r7 lineage): gemma4 E4B 7.52 B, ngl 0 CPU-only pp16 16.81 t/s / tg4 3.44 t/s.',";
if (!s.includes(old1)) { console.log('old bolt block not found'); process.exit(1); }
s = s.replace(old1, new1);
const old2 = "    evidence_refs: ['E:/cipher-platform/evidence/lineup-v2-downloads-20261221.log', 'E:/cipher-platform/evidence/bolt-e4b-loadtest-b11960.txt', 'E:/cipher-platform/evidence/bolt-e4b-arch-load-licence-20261221.md'],";
const new2 = "    evidence_refs: ['E:/cipher-platform/evidence/lineup-v2-downloads-20261221.log', 'E:/cipher-platform/evidence/bolt-e4b-loadtest-b11960.txt', 'E:/cipher-platform/evidence/bolt-e4b-arch-load-licence-20261221.md', 'E:/cipher-platform/evidence/r8b-bolt-ngl40.json', 'E:/cipher-platform/evidence/bolt-certify-20261222.log', 'E:/CipherHome/state/model-certifications.json'],";
if (s.includes(old2)) s = s.replace(old2, new2); else console.log('evidence_refs anchor missing (left as is)');
fs.writeFileSync(p, s);
console.log('registry Bolt record updated');
