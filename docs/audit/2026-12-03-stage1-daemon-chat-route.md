# Stage 1 - the Cipher daemon route answers with a real model turn

Date: 2026-12-03, local offset -06:00. Actor: minimax (MiniMax Code). Stage: 1.
Status: ACTIVE. Label: VERIFIED for the daemon chat route against a scratch instance.
NOT_TESTED for the Covert facade, a real Covert shell, and streaming parity.

## 1. What was proven

POST /api/chat on a live Cipher daemon returned a real answer produced by the certified local
model, with a receipt that names the executing build and the run.

- HTTP 200 in 21,691 ms.
- reply: the resident answered with its Cipher persona, then 42, then CIPHER-CHAT-OK.
- engine.run_id run-gemma4-1796317855835,
  engine.build_id covert-engine-inprocess-b11946-gemma4-r7-20261117,
  engine.model gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf.
- engine.usage 1,985 prompt / 29 completion / 2,014 total tokens; 18.18 tokens/s; ttft 17,420 ms.
- engine_gate reported certified true, provider covert-engine, reason CERTIFIED.
- mark.fingerprint b2360615 with the summary 18.2 tok/s, 1985 to 29 tok, ttft 17.42s, turn 19.5s.
- execution_trace used schema cipher.execution-trace/1 with status completed, and its events
  include the stage that checks the certified local inference route before asking the model.
- private_reasoning_observed false, reasoning disclosure summary-only.
- GET /api/status answered with build 978e98141d7a+dirty, identity ea2b1714-4694-470e-977c-f79a0541ce53,
  home C:\CipherMissions\stage1-scratch-home, memory self 1 and every other namespace 0.
- GET /api/engine answered reachable, model_loaded true, lifecycle READY.

## 2. Evidence

| Artefact | Bytes | SHA-256 |
|---|---|---|
| artifacts/stage1-engine-2026-12-03/chat-01.response.json | see commit | recorded at commit time |

The turn response is the raw body returned by /api/chat. The engine logs in the same directory
are matched by a .gitignore rule and are not in version control; see the addendum in
2026-12-03-stage1-first-local-model-turn.md.

## 3. How this instance was run, and what that means

- Port 8791, host 127.0.0.1, home C:\CipherMissions\stage1-scratch-home. The production 8741
  daemon was NOT started and NOT touched; the ledger forbids restarting it.
- The daemon did NOT spawn a second engine. The supervisor's ownershipDecision returns refuse
  for a port held by a process it did not start, so it left the running certified engine alone.
- The chat route still worked, because providerHealth derives readiness and certification from
  the engine's own /v1/system plus a build-id match, not from supervisor ownership.
- The engine remains the hand-started process recorded in 2026-12-03-stage1-first-local-model-turn.md.
  The platform therefore still cannot recycle its own brain or swap the resident model by itself.

## 4. Honest readings that do not flatter the result

1. The answer did not follow all three instructions. Asked for the model family, the resident
   answered with its Cipher persona rather than Gemma 4. It did produce 42 and CIPHER-CHAT-OK.
   This is a prompt/projection behaviour, not an engine fault, and it is recorded as observed.
2. The turn carried 1,985 prompt tokens for a trivial question. The resident projection is the
   cost. That is the same shape as the earlier measured failure where a large unneeded registry
   in the prompt degraded a small model's answer, and it is worth measuring before Stage 2.
3. GET /api/status reports actor identity glm-zcode with production false, while src/config.mjs
   states that production identity and the lean projection are the DEFAULTS. This is unexplained
   by anything read so far and is recorded as an open defect, not explained away. A receipt that
   names the executing identity is only as good as this field.
4. GET /api/health returns 404. Cipher has no such route; the four-route read contract belongs
   to the Covert facade, which is a separate product and was not started.

## 5. What this changes in the Stage 1 gate

Gate (a) - a real model turn in CHAT with a receipt naming the requested model and the executing
identity - is now satisfied at the ENGINE level and at the DAEMON level, against a scratch
instance rather than the production daemon.

Still NOT_TESTED:
- the Covert facade's four routes (/api/health, /api/workspace, /api/git/status, /api/lsp/status);
- a real shell prompt in the Covert terminal window;
- the engine card reading a live state in the UI;
- streaming parity on the daemon path;
- any visual acceptance, which is the operator's decision and never a green gate.

## 6. Authority and law

- Local model load and run are authorised by the ledger amendment recorded in
  docs/audit/2026-12-03-mesh-amendment-receipt.md.
- No production restart, no model swap, no credential change, no download, no paid call, no
  network egress, no destructive operation, no git history rewrite. Loopback only.
- The excluded weights path was never read, listed or touched.
