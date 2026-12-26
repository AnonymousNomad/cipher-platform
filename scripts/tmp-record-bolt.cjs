const fs = require('node:fs');
const dl = 'E:/cipher-platform/decisions/DECISION_LOG.md';
const notes = 'E:/cipher-platform/AGENT_NOTES.md';
const d = fs.readFileSync(dl, 'utf8');
const lines = [
'', '',
'## D209 - BOLT (Nemotron 3.5 Bolt E4B) BECOMES THE THIRD CERTIFIED TIER (2026-12-23 ~00:30 local, operator asleep)',
'',
'Owner request: get every downloaded model verified, servable, usable and swappable from the terminal client. Bolt (gemma4, UD-Q4_K_XL, 5,060,482,240 B, sha 84ff34f5...) was measured on r8 (evidence/r8b-bolt-ngl40.json: READY ngl 40 / ctx 4096, load_ms 65,088, ask 410 ms). Registered in src/models/roster.mjs as tier `nemotron-3.5-bolt-e4b` (placement ngl 40, ctx 4096, swa_full false, empty cpu_tensor, threads 8). Registry record moved to qualification_scope R8_CERTIFIED. tests/model-lineup-closure.test.mjs roster pin updated to the three tiers.',
'',
'LIVE MEASUREMENT (this run): certify-tier.mjs on the daemon after restart: swap cipher-omni -> nemotron-3.5-bolt-e4b accepted (202); the engine loaded it in ~120 s (load_ms 82553), digest 84ff34f5834b929043f5ae74799e8d562d4056998f6a5923ceb44831e8ad84d6; battery 4/4 PASS (TOOL, CODE, AGENT, REFUSE) -> CERTIFIED and PINNED in E:/CipherHome/state/model-certifications.json. /api/engine certified=True model NVIDIA-Nemotron-3.5-Bolt-E4B-UD-Q4_K_XL.gguf arch gemma4 ctx 4096 ngl 40. Terminal client: --check "daemon READY - NVIDIA Nemotron 3.5 Bolt E4B - gemma4 - ctx 4096"; -p "Reply with exactly one word: pong" -> pong (exit 0). Swap back to cipher-omni: 202, READY, certified=True, three tiers MEASURED 4/4 (cipher, cipher-omni, nemotron-3.5-bolt-e4b). Persisted selection restored to cipher-omni (operator choice).',
'',
'Committed c36f7fc (roster.mjs, registry.mjs, README, model-lineup-closure.test.mjs) and pushed to feature/plum-circuit-r5-hands. Full suite 1,727/1,727, evidence/full-suite-20261223-post-bolt.log. Evidence: evidence/bolt-certify-20261222.log, evidence/r8b-bolt-ngl40.json.',
'',
'STILL TO DO: GLM-4.7-Flash-REAP (deepseek2), Swift Qwen4 35B (qwen4exp), Inkling-2-Mini (inkling2_loop), Gemma-26B uncensored (gemma4), official Qwen4 35B (qwen4exp) are arch-admitted on r8 but not load-tested/registered as tiers. z-image-turbo 2D bridge and TRELLIS.2 runtime not built.',
''
];
if (!d.includes('## D209 - BOLT')) { fs.writeFileSync(dl, d.replace(/\s*$/, '') + lines.join('\n')); console.log('D209 appended'); } else console.log('D209 already present');
const n = fs.readFileSync(notes, 'utf8');
if (!n.includes('BOLT CERTIFIED TIER DONE')) {
  const chk = ['', '---', '', '## [2026-12-23 00:35] Actor: minimax (overnight, operator asleep)', '**Type:** checkpoint', '**Status:** BOLT CERTIFIED TIER DONE (D209): nemotron-3.5-bolt-e4b is the third certified roster tier on r8 - 4/4 battery, ngl 40 / ctx 4096, live chat turn pong, swap back to cipher-omni verified; commit c36f7fc pushed; full suite 1,727/1,727 (evidence/full-suite-20261223-post-bolt.log).', '**Details:** roster.mjs tier + registry R8_CERTIFIED + model-lineup-closure pin (3 tiers) + README table. certify-tier battery log evidence/bolt-certify-20261222.log: loaded ~120 s (load_ms 82553), digest 84ff34f5..., TOOL/CODE/AGENT/REFUSE all PASS -> CERTIFIED and pinned in E:/CipherHome/state/model-certifications.json. Terminal: cipher --check -> NVIDIA Nemotron 3.5 Bolt E4B - gemma4 - ctx 4096; -p pong -> pong. /api/models: 3 tiers MEASURED 4/4, active cipher-omni (persisted restored).', '**Next:** GLM, Swift Qwen4, Inkling, Gemma-26B, official Qwen4 tiers; z-image-turbo bridge; TRELLIS.2 runtime.', ''].join('\n');
  fs.writeFileSync(notes, n.replace(/\s*$/, '') + '\n' + chk);
  console.log('notes checkpoint appended');
} else console.log('notes already');
