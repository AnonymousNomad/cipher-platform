# Cloud tab: corrected design

Date: 2026-12-05
Status: DESIGNED, CORRECTED, and BUILT on 2026-12-05 (sections 8 and 9). Nothing
downloaded. No commit.
Supersedes the first draft of this file, which was wrong in three ways.

## 0. The three corrections

The first draft was written without reading AGENT_NOTES.md or the repository. It was
wrong on three points, each measured:

1. It treated the cloud tab as greenfield. It is not. CIPHER / CLOUD already exists
   and is verified.
2. It proposed vendoring DSH packages/llm and packages/credentials. That contradicts
   the recorded decision of 2026-12-02, which is reimplement-not-vendor, and it was
   proposed from a package NAME, not from reading the package.
3. It did not use the product name CIPHER / CLOUD, which is a branding law: DSH is
   DeepSeek's mark and must not appear on our surface.

## 1. What already exists (measured)

CIPHER / CLOUD is a third Cipher Platform surface, built and verified 2026-12-03:
- src/ui/desktop/cloud.html, cloud.js, cloud-task.mjs, design-cloud-ui.css
- src/delegation/cloud-adapter.mjs, src/engine/provider.mjs
- src/harness/service.mjs is the single execution seam
- src/cloud/routes.mjs owns route kinds; the harness never learns product routes
- nav reads 01 CHAT / 02 WORK / 03 CLOUD; the DSH mark is gone from the surface
- the legacy /api/dsh/state route is preserved deliberately as mined history

Phase 3 gate PASS with every sub-gate true, 9 of 9 negative controls refused,
delegation proven in both directions, replay with 0 model calls, and a live UI
capture at 22 of 22.

BUT the tab has never had a real model behind it:
- real_model_gate: NOT_RUN
- provider: FIXTURE
- model_result: NOT_A_MODEL_RESULT
- hosted ids: UNVERIFIED
- credits spent 0, network egress NONE

## 2. The one real cloud path that exists today

It is NOT the tab. It is the DS-41 delegation adapter:
- src/delegation/dsh-adapter.mjs routes specialist ds-41 to DeepSeek-V4.1-Flash
  through provider amd-token-plan2, gateway https://api.tokenlab.amd.com/v1
- credentials resolve from DSH_CREDENTIALS with two names:
  AMD_TOKEN_PLAN_API_KEY and AMD_TOKEN_PLAN2_API_KEY
- a live consult PASSED on 2026-11-28: reply DSH_LIVE_OK, status COMPLETE
- tests green: credential spawn 12/0, task polling 4/0, focused ui and work 25/0

The gap in that record: cost is NOT_REPORTED. A metered provider was called and no
cost was measured. AMD Token Lab is points-metered. That is the defect to fix first.

## 3. The decision: reimplement the patterns, do not vendor the code

Recommendation, for the operator to correct.

The operator's own recorded instruction of 2026-12-02 reads: take the parts that
matter, learn from it, make it ours, built to our own design, matching our local
platform, so the system is a genuine closed loop where every improvement compounds.

Reasons not to vendor packages/llm:
- DSH's kernel is @deepseek-ai/cordis with @deepseek-ai/schemastery. Vendoring the
  LLM layer imports their plugin container, not a transport.
- Their model packages are DeepSeek-branded (dsh-llm-deepseek and friends). Our own
  branding law discards them.
- A vendored dependency at acceptance time is exactly what the operator asked to avoid.
- An OpenAI-compatible chat-completions client is small. The hard parts - ceilings,
  metering, typed refusals, receipts, provenance - are ours regardless.

What we take from DSH is design, and it is already written down: the plugin bus with
schema-declared capabilities, the goal round driver, fs-observation-policy, atomic-write,
session-persistence-jsonl, compaction and tool-result pruning, llm-replay, token-meter,
time and launch context, one approval matrix, workflow-ptc, and the testkit.

## 4. Naming

The surface is CIPHER / CLOUD. Never DSH on our product surface.

## 5. The three endpoints, measured from this machine

MiniMax
- Base https://api.minimax.io/v1, OpenAI-compatible; also /anthropic and /v1/responses
- Model MiniMax-M4, 1,000,000 token context, reasoning_effort
- Key: M Plan API key. Reachable: 401 unauthenticated, so the host is up.
- M Plan publishes usage rules and off-peak pricing, so it is metered.

NVIDIA
- Base https://integrate.api.nvidia.com/v1, OpenAI-compatible, Bearer
- Reachable: 200 unauthenticated. Live catalogue read 2026-12-05: 31 models.
- Terms: free for prototyping, trial and evaluation only. About 40 requests/minute.
- Drift is measured, not theoretical: deepseek-ai/deepseek-v4.1-flash and gemma-4-31b
  appear on third-party free lists and are NOT in the live catalogue. Live discovery
  from /v1/models is therefore mandatory and no free list may be hardcoded.
- CORRECTED 2026-12-05: the operator's own DSH profile does NOT call NVIDIA directly.
  His nvidia-nim provider's base URL is http://127.0.0.1:17865/v1, a LOCAL
  compatibility proxy, and a backup named pre-nvidia-local-proxy-20261125.bak
  confirms the repoint. That proxy's behaviour has not been inspected. Cipher's own
  slot therefore defaults to the public endpoint and may be repointed per slot with
  CIPHER_CLOUD_NVIDIA_BASE_URL; a loopback gateway is reported as egress NONE, and
  anything else as DECLARED, so a repoint can never silently hide an egress.

AMD Token Lab
- Base https://api.tokenlab.amd.com/v1, OpenAI-compatible. Reachable: 401 unauthenticated.
- Already wired for ds-41 and already proven live once.
- Cost: POINTS. AMD's own page states eligible AI Developer Program members receive
  5 complimentary points with 30 day validity, consumption depending on the model
  and its rate. Third-party trackers say 10; the vendor page wins.
- Two keys already exist: AMD_TOKEN_PLAN_API_KEY and AMD_TOKEN_PLAN2_API_KEY.

## 6. What is actually left on the cloud tier

1. Point CIPHER / CLOUD at real providers instead of fixtures: MiniMax, NVIDIA, and
   both AMD plans.
2. Run real_model_gate. No real model has ever answered the cloud tab.
3. Cost metering on every call. cost must stop being NOT_REPORTED. Per-provider
   ceiling, operator-only enable, OFF by default.
4. Live model discovery from /v1/models. Hosted ids are UNVERIFIED and drift is proven.
5. Local and cloud working the same project through the one seam, with receipts.

## 7. Not done

- No product code changed. Nothing downloaded. No commit.
- No key was read, requested, printed or stored.
- CORRECTED 2026-12-05: the DSH install and its plugins are now LOCATED and read.
  Install E:\DEEPSEEK HARNESS\DeepSeek Harness.exe (Electron 44.7.0 carrying DSH
  0.2.2-rc.5). Home C:\Users\Grey_\.dsh. Plugins: dsh-nomadic-collaboration-suite
  v0.1.0 (five tools; memories.jsonl and decisions.jsonl are both 0 bytes; its own
  STATUS.md says not yet runtime-verified) and @nomadic-labs/dsh-nomadic-creed-studio
  v1.0.1 (a configuration-only Agent Preset written for MiniMax plus Kimi before M4).
  CORRECTED AGAIN: that preset is NOT a copy under plugins/. It is a pnpm link: declared
  in C:\Users\Grey_\.dsh\profiles\desktop\package.json and readable at the junction
  ...\profiles\desktop\node_modules\@nomadic-labs\dsh-nomadic-creed-studio, pointing into
  his OneDrive handoff folder. The full catalogue and the port decisions are in
  docs/design/2026-12-05-phase-d-dsh-capabilities.md.
  The DSH plugin slot inside THIS app is still empty and was not installed.

## 8. What was built on 2026-12-05 (IMPLEMENTED and TESTED, not yet live)

Four new modules under src/cloud, each written after its own contract was measured
RED:

- providers.mjs - the four slots (minimax, nvidia, amd-token-plan, amd-token-plan2).
  Every slot defaults OFF, declares itself metered, and reports a credential as
  PRESENCE only.
- state.mjs - the operator's enable and ceiling state. A slot cannot be enabled
  without a ceiling, only the operator may change either, and every write is atomic
  and read back before it is reported as written.
- meter.mjs - the cost meter. MEASURED, NOT_REPORTED or PARTIAL, never a silent zero.
  A ceiling that cannot be evaluated refuses the call instead of guessing.
- transport.mjs - GET /models and POST /chat/completions. No credential means no
  call. Every returned string is redacted, so a provider that echoes the key back
  cannot put it in a receipt. Typed refusals; a hanging call is refused by timeout.
- provider.mjs - a real hosted model driving the seam. The machine's context payload
  never travels; the model is handed the result of the tool it asked for.
- routes.mjs - POST /api/cloud/provider and POST /api/cloud/discover, both OPERATOR.
  A mission names its provider and is refused unless the slot is enabled, a credential
  is present and the model appears in that provider's own discovered catalogue.

THE DEFECT THIS FIXED: the seam recorded network_egress NONE, credits_spent 0 and
real_model_gate NOT_RUN as CONSTANTS for every provider. A real metered model would
have produced a receipt that lied in three fields. All three are now read from the
provider that ran, and the projection derives its honesty block from the receipts.

MEASURED: 49 new tests, all green. Full canonical suite 1169 tests, 1164 pass, 0
fail, 5 skipped, 221,510 ms.

NOT DONE: the real gate. No key was read. No network call was made. No credits were
spent. real_model_gate is still NOT_RUN. The rate table is empty, so a real call would
record its tokens and report the cost as NOT_REPORTED until the operator supplies
verified rates.

## 9. The CLOUD providers panel, built 2026-12-05 (IMPLEMENTED, TESTED, VERIFIED LIVE)

The panel lives in the mission seat, not in the centre grid. Measured reason: the
centre is a one-screen instrument of six cards at 1440x900 (pane 809 px, two 407 px
columns), the left rail clips because it is overflow:hidden, and the right rail
scrolls at 306 px. A seventh card in the centre would have broken the one-screen law
the live verifier enforces.

What it shows, all read from the projection and never invented:
- every slot, ON or OFF, credential PRESENT or ABSENT with the environment variable
  NAME only, the ceiling, the egress state and host, the billing unit, and
  NOT DISCOVERED until that provider's own catalogue has been read.
- the operator acts: name a slot, set a token and/or cost ceiling, enable, disable,
  discover. Every act goes through the operator route with the CSRF header; the
  surface never writes provider state itself.
- the mission's provider choice. A slot that is OFF, has no credential or has no
  catalogue is offered as a disabled option that says why, so a lane the server
  would refuse is never silently selectable.
- the model list follows the lane: on a provider lane only an id that provider's own
  catalogue returned may be named.
- the warning paragraph is derived from the selection. The old static paragraph,
  which called every provider a fixture, is gone.

TWO THINGS THE SCREENSHOTS SETTLED:
- the act answer is scrolled into view. The panel is taller than the rail, so an
  answer written below the fold would be a result the operator never sees.
- the 7 px labels on this surface rasterise with a soft top edge at 1x. Measured
  against the shipped PROVIDER and MODEL labels at 4x: same height, same style, so
  it is the house type scale and not a clipped element. Changing it is a design
  decision for the operator, not a defect fix.

MEASURED: 9 surface laws green; 191 of 191 across the cloud, harness and surface
neighbours; the live verifier passes 30 of 30 checks on the isolated scratch daemon
(port 8799, its own CIPHER_HOME, and every Cipher cloud credential and base-url
variable deleted before the server starts, so the run cannot make a real call).
