# Audit 2026-12-23 — Cloud adapter, Voice/LIVE, Plugins, Asset generation, MCP

Area owner: one area among eight. Repo: E:\pc-manager @ 7ad176c (feature/plum-circuit-r5-hands). Read-only audit; no daemon, engine, provider, test suite or probe was run.
Evidence is file-based only.

## Goal item status

- Cloud adapter + four slots: **PARTIAL**. Four slots declared (minimax, nvidia, amd-token-plan, amd-token-plan2); enable/ceiling/discover/mission routes exist and are operator-gated; parity of the evidence object is proven only at the harness seam with mocked transport/local chat (tests/cloud-provider-parity.test.mjs), not in the UI and not per live provider.
- "a local turn and a cloud turn emit the same evidence schema in the same UI": **NOT MET in the UI**. Server-side mission shapes match (/api/local/mission and /api/cloud/mission return the same seven keys); the desktop chat renders cloud as run.text only and local as reply only; no shared turn-evidence normaliser exists.
- LIVE: **MOSTLY MET, one functional bug and one display gap**. Visible operator control bound to always-ready mode exists; push-to-talk default and mic OFF until LIVE on are structural; spoken turn is local-only (whisper.cpp STT, local resident, local TTS) unless Delegation Mode D1/ASK is on; every stage timing is recorded in the receipt but shown nowhere in UI or TUI; LIVE off-then-on leaves the voice session muted and the next wake turn fails MUTED.
- Advisor (second model reviews whole conversation, own effort/context, no main-model switch): **PARTIAL**. Mechanism and cloud reviewer exist; main model is never switched; effort/context fields exist but are never set by any caller (always null) and are not sent to the provider.
- Plugins: **PRESENT, bounded headless sandbox**; network capability unusable on current Node.
- Assets: **TripoSR bridge works and is honest**; z-image-turbo and TRELLIS.2 have no bridge (TRELLIS.2 has zero code or model entry).
- MCP: **ABSENT** (zero matches for mcp in src/).

## Cloud: local vs cloud response shape

- INFO · src/cloud/providers.mjs:12-77 · Four slots: minimax, nvidia, amd-token-plan, amd-token-plan2; every one default_enabled:false, OpenAI-compatible base_url + /models + /chat/completions.
- OK · src/cloud/providers.mjs:83-112 · Credentials read by NAME only from CIPHER_CLOUD_<SLOT>_KEY env; credentialState returns {present, env_name, source} and no function in the module returns a key value.
- OK · src/cloud/transport.mjs:1-20, nativeFetch block · Only module that opens a socket; native node:http(s) with agent:false (measured NVIDIA socket reset workaround and 300 s undici timeout note in comments); key goes into one header; outputs redacted.
- OK · src/cloud/routes.mjs:108-121 · gateSlot order: slot exists → operator-enabled → credential present; then cloud-mission additionally requires a discovery receipt containing the model (routes.mjs:200-217). Ceiling is checked before every provider call by the meter (src/cloud/meter.mjs checkBeforeCall).
- OK · src/cloud/routes.mjs:247-280 + src/harness/local-routes.mjs:111-146 · /api/cloud/mission and /api/local/mission return the same keys: {ok, run, receipts, mission, honesty, longitudinal, error}. Cloud route wraps the call in turnState.open({source:'cloud'})/close (routes.mjs:220-241, 259-274); local-mission opens no turnState at all (grep: turnState only in cloud/routes.mjs, router.mjs, resident.mjs, server.mjs) → a local mission yields no pulse/turn state.
- HIGH · src/ui/desktop/app.js:468-490 (cloud branch) vs 496-512 (local branch) · Cloud turn posts /api/cloud/mission and renders appendTurn({reply: run.text, model:'cloud:provider/model'}); honesty, mission, receipts, run evidence and cost are dropped. Local turn posts /api/chat and renders body.reply. Two different endpoints, two different shapes, neither shows evidence. Fix: one turn-evidence normaliser producing the same displayed fields (schema, provider/model, honesty.model_result, egress, cost_state, receipt id) for both branches in the same chat log.
- HIGH · src/ (grep normalis|evidence_schema|turnEvidence) · No shared turn-evidence normaliser exists; only harness EVIDENCE_SCHEMA (src/harness/evidence.mjs:6) and context path normalisation. The parity claim is a server-seam test only. Fix: a single normaliseTurnEvidence(localOrCloudResult) used by the route and both UI branches.
- HIGH · tests/cloud-provider-parity.test.mjs (whole file) · The only parity proof mocks fetchImpl and local chat and compares the harness receipt; it never exercises the UI, and no test proves each of the four named providers produces the same schema. Fix: per-provider contract fixtures at the transport seam plus a UI-level assertion that both branches render the same evidence fields.
- MEDIUM · src/cloud/routes.mjs:247-278 + src/harness/service.mjs (runMission: input.provider || createFixtureProvider(plan)) · A cloud mission body without `provider` runs the deterministic fixture; if the fixture run returns ok:true the route returns ok:true with NOT_A_MODEL_RESULT in honesty, and app.js/cloud UI only show error when `ok` is false. cloud.js run() sends provider:S.provider which can be empty. Fix: refuse provider-less missions on /api/cloud/mission (or make the UI badge the fixture result as NOT A MODEL RESULT, never as a reply).
- OK · src/cloud/provider.mjs:150-178 + src/harness/service.mjs (~providerReading, mission assembly) · A provider refusal sets provider.refusal, forces mission.state FAILED, result.ok false, error = refusal code; answered count 0 keeps model_result NOT_A_MODEL_RESULT. No error→success conversion found.
- OK · src/cloud/state.mjs + projection.mjs · Provider enable/ceiling state written atomically with read-back verify; projection shows credential presence only; honesty is derived from receipts.
- LOW · src/cloud/state.mjs:92-96 · Provider-state writes funnel through "actor === 'operator'" passed in-process; the projection/route layer is the only caller, acceptable, but state changes are not written to the evidence ledger (only discovery receipts are, routes.mjs:174-184).

## Advisor / delegation reviewer

- OK · src/harness/advisor.mjs:1-120 · consultAdvisor refuses unknown trigger / missing reviewer / empty conversation; reviewer failure yields ADVISOR_REVIEW_FAILED, never a silent pass; main_model_unchanged is reported.
- OK · src/harness/cloud-delegation-reviewer.mjs:316-349 · Reviewer is a cloud slot+model chosen by selectCloudReviewTarget (slot enabled, credential present, model in latest discovery; preference list DELEGATION_MODEL_PREFERENCE lines ~50-59; env CIPHER_DELEGATION_SLOT / CIPHER_DELEGATION_MODEL); whole conversation travels inside the prompt; receipt objective stays generic.
- HIGH · src/harness/delegation-turn.mjs:1-3 vs 102-129 · File header still says "D1 uses ONLY the declared no-egress fixture. No hosted model is invoked". Actual defaultDelegationReviewer auto-selects any enabled+credentialed+discovered cloud slot even when no target was named; comments at 95-101 admit it. Fix: correct the header and make auto-selection an explicit operator env/flag or confirm it is the intended default and document it in README.
- HIGH · src/harness/advisor.mjs:61-66, 104-112 + src/harness/delegation-turn.mjs:157-158 · Advisor request carries reviewer.effort and reviewer.context, sourced from ctx.delegationEffort / ctx.delegationContext, but grep shows no producer anywhere in src (router.mjs only sets delegationRelevant). Both are always null; runCloudPrompt also sends no max_tokens/reasoning-effort to transport.chat. So "own effort and context" is a recorded field with no implementation. Fix: define the reviewer's effort/context (env or per-turn config) and pass them into the cloud chat request parameters; or drop the claim.
- MEDIUM · src/harness/delegation-turn.mjs:60-68 · With no cloud target the fixture reviewer returns verdict 'FIXTURE_VERDICT'; consultAdvisor accepts any non-empty string as a verdict (advisor.mjs:81-108) — it is not one of APPROVE/CONCERN/BLOCK. Fix: normalise fixture verdicts to a declared value and tag the review as fixture/no-model.
- OK · src/harness/cloud-delegation-reviewer.mjs:257-320 · Cloud review runs with tools:[] (line 272, no tool calls possible); budgetCloudConversation archives oversized tool outputs to CipherHome state/compaction/cloud-prompts; empty answer or refusal throws and becomes a failed review. No issue beyond the effort/context gap above.

## Voice / LIVE

- OK · src/ui/desktop/index.html:59-66, 193 + src/ui/desktop/live-control.js:1-91 · Visible LIVE card ("LIVE /api/voice/live"), state, capture, note and a TURN LIVE ON button; polls GET /api/voice/live every 5 s; button disabled when not qualified; POST {on} with CSRF header.
- OK · src/voice/session.mjs:33-45 · Default session: state SLEEPING, mode OFF, listening false, muted false. Capture happens only via listen_once (push-to-talk) or the wake listener, which is started only by setLive(true) (src/voice/live.mjs:131-165). Microphone is OFF until LIVE is on.
- OK · src/voice/live.mjs:30-70, 150-159 + server.mjs:1287-1295 · Qualification requires stt_runnable && sherpa-onnx KWS available; missing list reported verbatim; setLive(true) refuses LIVE_NOT_QUALIFIED; both GET and POST are operator-gated (always-gate in src/http-server.mjs:187 plus opBody on POST).
- OK · src/voice/wake-listener.mjs:1-15, 80-96 · Listener captures 2 s windows, suspends while SPEAKING, runs detectKeyword locally, deletes each window; nothing in it transcribes, calls a model or touches the network.
- OK · src/voice/turn.mjs:15-170 · Spoken turn records a stage row per stage (CAPTURE, STT, THINK, TTS) with ran/ms/ok/reason; NOT RUN stages carry no timing; near-silence refused before STT; STT via capabilities/audio.mjs local whisper.cpp (audio.mjs:12, 253 local_only:true); THINK via submitText/handleMessage; TTS local (loop.mjs:6 SAPI).
- HIGH · src/voice/loop.mjs:122-128, 105-119, 142-145 + src/voice/live.mjs:150-165 · disableAlwaysReady() sets s.muted=true; setLive(true) calls enableAlwaysReady() which never clears muted; unmute() is exported but has zero callers in src. After turning LIVE OFF and back ON, wake turns call submitText which returns MUTED (loop.mjs:183-184) → LIVE appears armed but every spoken turn fails. Fix: enableAlwaysReady() (or setLive(true)) clears muted; add a test for OFF→ON→turn.
- MEDIUM · src/voice/turn.mjs (VOICE_TURN_SCHEMA receipt) + src/ui (grep stages|total_ms = 0 hits) + src/tui (no /voice command) · Stage timings are returned by POST /api/voice/turn and by the wake path, but nothing displays them: no UI element, no TUI command, no receipt written to the evidence ledger by turn.mjs. Goal "every stage timing is recorded" is satisfied only in the HTTP response of a manual call. Fix: surface stages (and a latest-turn receipt) in the LIVE card or the terminal, and/or record the receipt via evidence.record.
- MEDIUM · src/router.mjs:36-57 + src/voice/turn.mjs:97-109 + workstation/index.mjs:249-263 · The spoken turn's THINK stage calls router.handleMessage(normalized); for free-form text the router runs residentWithDelegation, so with CIPHER_DELEGATION_MODE=D1/ASK a work-like utterance triggers the cloud reviewer (network egress). Default is OFF so LIVE is network-free today, but nothing in the voice path pins it. Fix: pass delegationMode:'OFF' (no ctx) explicitly from the voice turn, or document that D1 adds egress to voice.
- LOW · src/voice/live.mjs:59-70 · KWS runtime location is C:/CipherModels/sherpa or E:/CipherModels/sherpa (kws-runtime.mjs:33-36) and is probed by running the binary; on this audit no probe was run, so LIVE qualification on the machine is unverified here.

## Plugins

- OK · src/plugins/manager.mjs:29-39, 245-282 · Capability allow-list: workspace.read, workspace.write, terminal.run, ui.view, command.register, network.localhost; manifest id must equal folder, entry must stay inside the plugin dir, api_version '1'.
- OK · src/plugins/manager.mjs:252-320 · execute() requires trusted===true, entry present, Node --permission; child gets --allow-fs-read(pluginDir, workspace) and ONLY declared flags; env reduced to PATH only (no credentials); 30 s timeout; stdin/stdout one JSON object.
- MEDIUM · src/plugins/manager.mjs:271-275 · network.localhost throws unless Node supports --allow-net ("use Node 26+"), and even then --allow-net is not host-scoped, so the capability is either unusable or wider than its name. Fix: state the required Node floor in README or implement a loopback-only egress guard.
- MEDIUM · src/plugins/manager.mjs:29-39 · No credential capability and no network egress beyond the above — by design; any plugin needing a hosted API cannot work. Fix/decision: document this limit beside the plugin list so the gap is explicit.
- LOW · src/plugins/builtin/computer-use/index.mjs:1-30 · The computer-use builtin only advertises a capability list; it does not drive the desktop (comment says so). Not broken, but README/HANDOFF should not imply plugin-driven computer use.
- LOW · tests/ (glob tests/*plugin* = 0 files) · Only tests/containment-policy.test.mjs:278-292 touches PluginManager (workspace resolution); trust gate, sandbox flags and execute() have no dedicated tests. Fix: add plugin sandbox contract tests (trust required, flag set per capability, env has no secrets).
- INFO · src/plugins/presets.json (20 presets) + 4 builtin entry points (markdown-preview, computer-use, env-inspector, git-review) · Preset ids align with builtins; /api/plugins, /install, /scaffold, /trust, /execute wired in server.mjs:816-869 (operator-gated by the global gate + opBody).

## Assets (asset3d, z-image-turbo, TRELLIS.2)

- OK · src/assets3d/routes.mjs:34-55, 72-147 · Two routes: GET /api/assets3d/state and POST /api/assets3d/generate; ASSET_MODELS declares only triposr; state reports repo/weights/python/torch/GPU from a real python probe, ready = repo && weights && python && cuda, with a refusals map.
- OK · src/assets3d/routes.mjs:149-232 · generate validates model id, image existence, repo, weights, python; clamps mc_resolution 64..256 and chunk_size 1024..16384; spawns run.py on cuda:0 with HF_HOME/TEMP redirected; timeout 30 s..30 min with kill; failure shapes PYTHON_MISSING/REPO_MISSING/WEIGHTS_MISSING/SPAWN_FAILED/RUN_FAILED/TIMEOUT/OUTPUT_MISSING; writes asset3d.generate receipt via evidence record(); returns elapsed_ms, mesh bytes, out_dir, log tail.
- MEDIUM · src/assets3d/routes.mjs:117 vs 154 · State counts weights present if model.ckpt OR config.yaml exists; generate requires config.yaml only. A weights dir with only model.ckpt reads ready:true in state and then refuses WEIGHTS_MISSING on generate. Fix: one weights predicate used by both.
- MEDIUM · src/assets3d/routes.mjs:166, 44-53 · mc_resolution is clamped to 256, and the module's own note says 256 OOMs on the 6 GB card; state reports vram_mb but generate never uses it to refuse or warn. Fix: when reported vram_mb is below the measured need, refuse >128 with a named reason (or return a warning) instead of failing inside torch.
- LOW · src/assets3d/routes.mjs:115-133 · GET state spawns python each call (up to 60 s probe timeout); the page/CLI reading state pays a fresh torch import each time. Fix: cache the probe result per process with an explicit refresh.
- LOW · tests/assets3d-bridge.test.mjs · Good route/refusal coverage with an injected fake run; the real spawnRun timeout path and the state/generate weights asymmetry are untested.
- INFO z-image-turbo · src/models/registry.mjs:406-408 + src/models/roster.mjs:296 + README.md:204 + docs/HANDOFF_FOR_M4.md:186 · On disk: E:/models/z-image-turbo/z-image-turbo-Q4_K_M.gguf (3,850,130,496 bytes), arch 'diffusion-z-image'. Nothing in src/ can execute it: zero code references beyond the registry/roster comments. What is missing: a diffusion runtime that speaks the Z-Image Turbo diffusion GGUF (the Covert Engine is a text llama.cpp engine and cannot run it; raster/asset work is deferred to a separate diffusion runtime per E:\cipher-platform\plans\CREW_ROSTER_v2_20261221.md:43-48) and a bridge module shaped like src/assets3d/routes.mjs (route table + spawn + model/weights paths + receipt + refusal shapes) plus a venv or standalone binary installed for that runtime. Call shape cannot be derived from files because no route, no runtime path, no venv and no model directory convention for z-image is declared anywhere in the repo. README and HANDOFF say so honestly ("no runtime bridge", "diffusion runtime/bridge is not built").
- INFO TRELLIS.2 · grep -i trellis over E:\pc-manager = 0 hits · No route, no model registry entry, no weights path, no runtime reference. Nothing exists to extend; an executor starts from zero for TRELLIS.2 (unlike z-image which at least has a registry entry and a file on disk).

## MCP

- CONFIRMED ABSENT · grep -i mcp over src/ = 0 matches; server.mjs has no /mcp route; README.md:313 lists "MCP server support" as a known gap; docs/CIPHER_MASTER_HANDOFF_20261126.md:90 "MCP: MISSING (confirmed, zero code)". docs/CONTEXT-PACKET-SPEC-20261122.md:27-34 and DSH-CIPHER-INTEGRATION-DESIGN_20261122.md mention a 5-tool Cipher MCP stdio server and cipher_context tool, but none of that code lives in this repo (grep confirms).
- INFO minimal useful surface (from existing routes) · src/server.mjs (all /api/* routes) + src/cloud/contract.mjs + src/harness/local-routes.mjs + src/assets3d/routes.mjs · A stdio/streamable-http MCP server would need: an operator-auth binding equivalent to the HTTP operator token (ensureHttpToken / HttpAccess in http-server.mjs, binding req principal) and tools wrapping the existing operator routes — reads: GET /api/status, /api/models, /api/cloud/state, /api/assets3d/state, /api/voice/live, /api/evidence, /api/plugins; acts: POST /api/local/mission, /api/cloud/mission (requires provider+model+objective+acceptance_criteria), /api/assets3d/generate, /api/chat. Each tool would need capability-class metadata matching the harness classes; nothing in the repo currently models MCP transport or JSON-RPC. Whether any of this is in the goal is a lead decision.

## Verified working

- Cloud slots, gate order, atomic provider state with read-back, typed provider limit states (RATE_LIMITED / USAGE_LIMIT_REACHED / INSUFFICIENT_BALANCE / MODEL_UNAVAILABLE), meter with MEASURED/NOT_REPORTED/PARTIAL and CEILING_NOT_EVALUABLE refusal.
- Credential handling by name only everywhere checked (providers.mjs, transport.mjs, projection.mjs); tests/cloud-key-never-read.test.mjs exists.
- Local vs cloud mission route shapes identical at the seam; turnState opens for cloud chats and /api/chat.
- Cloud reviewer: whole conversation, generic persisted objective, no tools, no main-model switch.
- LIVE UI control, default-off mic, qualification refusal, wake listener local-only, voice turn stage receipt with NOT RUN semantics, near-silence refusal, local whisper.cpp and local TTS.
- Plugin manager sandbox built from declared capabilities in the node permission model, trust separate and persisted.
- asset3d TripoSR bridge: honest readiness, measured defaults (res 128), refusal shapes, receipts; /api/assets3d/state reflects real GPU facts.
- /api/cyber-sop: GET status inspection only; POST /api/cyber-sop/execute always returns 403 (inspection-only, no execution). /api/games/catalog and /api/games/adapter/* are read-only projections (server.mjs:1255-1261).

## Broken

- HIGH · LIVE OFF→ON: voice session stays muted; wake turns refuse MUTED (src/voice/loop.mjs:126 + live.mjs:160 + loop.mjs:183).
- HIGH · Delegation Mode D1 header/behaviour mismatch: file claims fixture-only, code auto-selects a real cloud slot when one is ready (src/harness/delegation-turn.mjs:1-3 vs 102-129) → whole conversation egresses to a cloud provider without an explicit target (only if operator set CIPHER_DELEGATION_MODE=D1/ASK).
- MEDIUM · asset3d weights predicate mismatch between state and generate (routes.mjs:117 vs 154).
- Medium/low: none else confirmed broken; build/test state was not re-run per rules.

## Half-wired or left behind

- HIGH · No shared turn-evidence normaliser / UI evidence for cloud vs local (two endpoints, two render branches, evidence dropped).
- HIGH · Advisor effort/context plumbed as fields but never set or transmitted.
- MEDIUM · Voice turn stage timings returned but displayed nowhere; not written to evidence ledger.
- MEDIUM · z-image-turbo: registry entry + file on disk, zero runtime/bridge.
- MEDIUM · TRELLIS.2: zero presence in repo.
- MEDIUM · MCP: zero code; docs reference an MCP server that is not in this repo.
- MEDIUM · plugin network.localhost blocked by Node version gate.
- LOW · voice callers: local-mission does not open turnState (pulse never beats for /api/local/mission); only cloud-mission and /api/chat do.

## Stale claims

- README.md:308 "cloud adapter with three provider slots" — four slots are declared (amd-token-plan2 included); docs/HANDOFF_FOR_M4.md:108-111 lists three providers too.
- src/harness/delegation-turn.mjs:1-3 "D1 uses ONLY the declared no-egress fixture. No hosted model is invoked" — contradicted by defaultDelegationReviewer.
- README.md:16 and HANDOFF "Cloud missions open the same truth-layer turn as local replies" — true only for /api/chat vs /api/cloud/mission; /api/local/mission opens no turn, and the UI shows no evidence for either tier.
- Goal text "a local turn and a cloud turn emit the same evidence schema in the same UI" — at audit date it is a seam-level test, not a UI behaviour.
- README.md:308-311 "local voice capability rails (whisper.cpp ASR, Piper TTS, sherpa KWS)" — code prefers SAPI TTS (loop.mjs:6); piper not visible in voice files read here; KWS is a standalone sherpa-onnx binary, not an npm module.

## Traps for the executor

- Turning LIVE off and on again in one daemon lifetime leaves the session muted; restart hides it. Test both orders before claiming LIVE works.
- A cloud mission without `provider` can run the deterministic fixture and return ok:true; the desktop cloud branch would print fixture text as a reply. Always send provider and check honesty.model_result.
- Delegation Mode ASK auto-picks the first ready slot in slot order (minimax → nvidia → amd-token-plan → amd-token-plan2) and a model from DELEGATION_MODEL_PREFERENCE — turning on cloud slots changes delegation reviewer behaviour with no other config change.
- The reviewer prompt carries the whole durable conversation; cloud prompt budget archives oversized tool outputs to CipherHome state/compaction/cloud-prompts.
- /api/voice/live GET returns an invoke envelope; the UI reads body.result (live-control.js:7). A raw handler test must wrap/unwrap accordingly.
- asset3d: requesting mc_resolution >128 on the 6 GB card is accepted by the clamp and fails as RUN_FAILED after loading; keep 128.
- Public route handlers assume HTTP operator auth is already enforced globally in src/http-server.mjs:187 (guests only reach POST /api/chat); do not copy route handlers into another server without that gate.
- All provider slots share one OpenAI-compatible call shape (transport.chat) with tools; a new provider only needs a slot entry plus discovery, but per-provider accuracy of the evidence schema has not been individually tested.
- src/cloud/routes.mjs cloud-state GET and assets3d-state GET rely on the global gate; the per-route requireOperator is absent there by design of the wrapper.
