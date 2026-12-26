const fs = require('node:fs');
const dl = 'E:/cipher-platform/decisions/DECISION_LOG.md';
const notes = 'E:/cipher-platform/AGENT_NOTES.md';
const d = fs.readFileSync(dl, 'utf8');
const add = [
'', '',
'## D210 - NVIDIA CLOUD ECONNRESET ROOT-CAUSED + CLOUD MODEL SELECTION IN THE TERMINAL CLIENT (2026-12-23 ~01:00 local, operator asleep)',
'',
'**Root cause of the NVIDIA failures (owner said: stop calling NVIDIA broken - raise timeouts).** The daemon transport was not timing out: Node default keep-alive agent reused a pooled socket that NVIDIA resets at ~39 s (read ECONNRESET, 0 tokens) for every model tried (qwen/qwen4-35b-a3b, nvidia/nemotron-3.5-bolt-e4b); global fetch and native https.request with agent:false both answered HTTP 200 (40-90 s). Fix: src/cloud/transport.mjs nativeFetch now passes agent:false (fresh connection per request). Live proof: /api/cloud/mission nvidia qwen/qwen4-35b-a3b -> ok true, text pong, model_result REAL_MODEL_RESULT in 58 s. Cloud tests 33/33.',
'',
'**Cloud models in the terminal client (/model covers local + cloud).** New src/tui/selection.mjs persists the choice in CipherHome/state/tui-selection.json. /model <tier-id> still swaps the local engine and clears any cloud choice. /model cloud:<provider>:<model> validates provider enabled + model in discovered catalogue, persists, and plain messages go to POST /api/cloud/mission; /model cloud:<provider> lists the catalogue; /model cloud lists all. cloudMissionToTurn in main.mjs maps REAL_MODEL_RESULT to a reply marked cloud:<provider>/<model> with elapsed + tokens and any refusal/NOT_A_MODEL_RESULT to an honest failure. refreshContext shows the cloud choice in the prompt. Live: /model cloud:nvidia:qwen/qwen4-35b-a3b then -p pong -> pong (exit 0). Selection returned to cipher-omni (READY certified).',
'',
'Tests: tests/terminal-cloud-selection.test.mjs 8/8. Commits c42c801 (cloud fix + selection) and README note pushed feature/plum-circuit-r5-hands. Full suite evidence full-suite-20261223-post-cloud.log (expected 1,735).',
''
].join('\n');
if (!d.includes('## D210 - NVIDIA CLOUD ECONNRESET')) { fs.writeFileSync(dl, d.replace(/\s*$/, '') + add); console.log('D210 appended'); } else console.log('D210 present');
const n = fs.readFileSync(notes, 'utf8');
if (!n.includes('CLOUD FIX DONE')) {
  const chk = ['', '---', '', '## [2026-12-23 01:05] Actor: minimax (overnight, operator asleep)', '**Type:** checkpoint', '**Status:** CLOUD FIX DONE (D210): NVIDIA ECONNRESET root-caused (default keep-alive agent reuses a socket NVIDIA resets ~39 s; nativeFetch now agent:false) -> /api/cloud/mission nvidia lives again (pong, REAL_MODEL_RESULT, 58 s). Terminal client /model now accepts cloud:<provider>:<model> (persisted selection, routes plain messages to /api/cloud/mission; cloud:<provider> lists catalogue); local tier still swaps and clears cloud. Tests terminal-cloud-selection 8/8; commits c42c801; README updated.', '**Next:** full suite result; register GLM/Swift/Inkling/Gemma-26B/Qwen4 tickets; z-image-turbo; TRELLIS.2.', ''].join('\n');
  fs.writeFileSync(notes, n.replace(/\s*$/, '') + '\n' + chk);
  console.log('notes appended');
} else console.log('notes present');
