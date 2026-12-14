# Cipher + DeepSeek Harness Unification — MiniMax in ZCode Handoff

**Prepared:** 2026-11-24  
**Recipient:** MiniMax M3.1 Flash selected inside ZCode  
**Target ZCode session:** `sess_d42b66cb-8510-47c8-8bc2-bf52a0da2203`  
**ZCode provider/model recorded for that session:** `new-provider-5` / `minimaxai/minimax-m3.1-flash`  
**Session workspace:** `E:\pc-manager-thinking-review-20261106`  
**Session branch from its recorded start context:** `fix/thinking-evidence-review-20261106`  
**Session last outcome:** `completed`; do not assume current worktree state without refreshing it.

## 1. Mission

Perform an evidence-based, read-only architecture and integration review for bringing the existing DeepSeek Harness (DSH) workbench and agent capabilities into the existing Cipher desktop application. Produce a concrete, dependency-ordered design and implementation plan that preserves the current application, DSH runtime, model routes, skills, sessions, project context, and existing worker ownership.

This is a **CONSULT / REVIEW handoff only**. Do not start implementation or change project ownership.

## 2. Strict identity and ownership boundaries

There are three separate identities. Do not conflate them:

1. **MiniMax Code desktop application** remains on its separate first-party neural-programming assignment `cipher-programmed-intelligence`, owned ACTIVE by Worker Mesh worker `minimax`. That project is not this DSH/Cipher platform integration.
2. **MiniMax M3.1 Flash selected inside ZCode** is the intended recipient of this review handoff. The target session ID is recorded above. The session is idle/completed according to its latest database state; confirm before interacting.
3. **Worker Mesh worker identity `glm-zcode` (Quinn / ZCode)** remains the ACTIVE primary owner of `pc-manager`, the canonical Cipher platform repository. No ownership transfer is authorized or requested. No parallel writes to the canonical repository.

Worker Mesh policy currently states `defaultMutation: DENY_UNLESS_ASSIGNED`, `promptDoesNotReassign: true`, and `onePrimaryBuilderPerRepo: true`. A handoff conveys context only; it does not confer mutation permission.

## 3. Canonical Cipher repository state — preserve exactly

Canonical platform repository: `E:\pc-manager`  
Last observed branch: `feature/plum-circuit-r5-hands`  
Last observed HEAD: `6b863961b93d87a5fd06d6e8a0bd907d165b7e0a`

Last observed dirty/uncommitted state (snapshot from 2026-11-24 review):

**Modified**
- `src/config.mjs`
- `src/delegation/broker.mjs`
- `src/delegation/dsh-adapter.mjs`
- `src/delegation/specialist-adapter.mjs`
- `src/http-access.mjs`
- `src/http-server.mjs`
- `src/server.mjs`

**Untracked**
- `.patched-b15/`
- `src/delegation/memory-lessons.mjs`
- `src/ui/desktop/`
- `tests/http-same-device-bootstrap.test.mjs`
- `tests/memory-lessons.test.mjs`

This inventory is historical, not a fresh status check. Re-ground branch, HEAD, remotes, ignored/untracked state, worktrees, sessions/leases, project instructions, and Resource Admission before any later mutation. Preserve all modified and untracked files, existing commits, branches, sessions, evidence, runtime/model identities, and credentials. Prohibited: reset, clean, stash, overwrite, broad staging, branch replacement, destructive cleanup, or concurrent source writes.

## 4. Current Cipher application baseline

Cipher desktop UI already has two work areas:
- **CHAT**
- **WORK**

Existing new desktop UI files observed:
- `src/ui/desktop/index.html`
- `src/ui/desktop/work.html`
- `src/ui/desktop/app.js`
- `src/ui/desktop/work.js`

The current UI contains an established design system. Preserve and extend it; do not redesign from scratch. The desired third tab is a complete DSH workbench surface, with an underwater Alaskan leviathan / mechanical-droid visual identity that fits the existing Cipher shell.

Cipher's identity, memory, project/task state, permissions/approvals, orchestration and audit/evidence layer are distinct from the selected LLM. The local model/runtime project (Covert Engine) is not the same thing as Cipher the desktop assistant/platform.

Current DSH delegation in Cipher is partial: `src/delegation/dsh-adapter.mjs` currently handles a single specialist route (`ds-41`) using DeepSeek V4.1 Flash through AMD Token Plan 2. It pins a DSH session and working directory and invokes a one-shot/headless CLI path. It is not yet a full multi-provider model router or a full embedded DSH workbench.

## 5. Desired user experience

One Cipher desktop application with:

- Existing **CHAT** tab.
- Existing **WORK** tab.
- New full **DSH** tab containing the actual DSH workbench, not a mockup or a visual clone.
- A model selector available in CHAT for local Cipher / Covert Engine models and these hosted routes:
  1. DeepSeek V4.1 Flash via AMD Token Plan 2.
  2. GLM 5.3 Flash via NVIDIA NIM.
  3. MiniMax M3.1 Flash via NVIDIA NIM.
- Shared project context, memory, skills/tools where appropriately scoped, approvals, delegation, and evidence between Cipher and DSH.
- The user must be able to ask one model to plan/review and another agent/model to execute; local models may execute work planned by hosted models, and workers may delegate to one another under explicit policy and approval.
- Standalone ZCode is only a future retirement candidate after equivalent models, sessions, workbench features, skills, and workflows are proven available inside Cipher. Do not remove or disrupt ZCode now.

## 6. DSH runtime and provider findings

Desktop DSH profile observed at:
`C:\Users\Grey_\.dsh\profiles\desktop\cordis.patch.yml`

Existing provider definitions observed:

- AMD Token Plan provider and AMD Token Plan 2 provider are already configured, with credential references stored in DSH's own credential store.
- AMD Token Plan 2 includes `DeepSeek-V4.1-Flash`.
- NVIDIA NIM exists at `https://integrate.api.nvidia.com/v1` and currently lists `z-ai/glm-5.3-flash`.
- NVIDIA MiniMax M3.1 Flash is not yet registered in the DSH profile.
- DSH `agent-default-model` is still set to a different provider/model (`zro/deepseek-v4-flash-0731`); provider existence does not imply it is the current default.

The DSH ACP profile at `C:\Users\Grey_\.dsh\profiles\acp\package.json` includes the ACP packages, but its `cordis.patch.yml` was empty. The headless overlay at `C:\NomadicLabs\crew-mesh\data\dsh-headless-overlay.yml` currently exposes AMD Token Plan and Plan 2 only, and defaults to AMD Plan 2 / DeepSeek. It does not yet expose NVIDIA GLM or NVIDIA MiniMax through that overlay.

Never read secrets into the handoff, logs, model prompts, chat, source code, or evidence. Do not copy MiniMax Code, ZCode, AMD or NVIDIA credentials between applications. Preserve each provider's existing credential store and reference mechanism. No credential value is included here.

## 7. Correct architecture direction

### Full DSH workbench: reuse DSH Web App + Host

The third DSH tab must surface the **actual DSH Web App / Host-client architecture** and retain DSH's workbench features, skills, configuration, sessions, presentation, and workflow semantics. Do not rebuild a clone of the workbench in Cipher. Do not assume ACP alone provides the UI.

Investigate a supported embedded composition mechanism in the desktop shell (for Electron, assess the supported Host / `WebContentsView` path and its lifecycle/security constraints). Do not use deprecated Electron `<webview>` as a shortcut. Verify how the DSH Host serves the Web Client, authentication, origin isolation, session routing, filesystem authority, permissions, tool surfaces, and shutdown lifecycle.

Test and document whether the same DSH Host process can serve both:
- the embedded full Web App client, and
- ACP programmatic sessions used by Cipher Chat/delegation,

or whether distinct processes are required. Do not presume the answer.

### ACP: programmatic agent sessions and delegation

Use ACP as the programmatic session interface for Cipher Chat and delegated DSH tasks, not as the third-tab workbench. Confirm the current ACP specification and DSH implementation. Design the full lifecycle: initialize, create/new, load/resume, list/read, model and reasoning configuration, prompt/send, streaming events, cancellation/stop, tool/MCP registration, session persistence, and permission/approval handling.

An existing experimental runner is at:
`C:\NomadicLabs\crew-mesh\src\dsh-acp-runner.mjs`

Observed gaps in that experiment:
- It uses `mcpServers: []`, so no Cipher bridge/tools are shared.
- It attempts legacy load/resume and prompt paths but lacks complete lifecycle coverage.
- No confirmed session/new + list + model/reasoning configuration pathway.
- Incomplete streaming/cancel/permission approval lifecycle.
- Credential environment resolution is overbroad and must be reduced to provider/session-scoped minimum necessary access.
- Existing probe: `C:\NomadicLabs\crew-mesh\test\acp-probe.mjs`.

Do not promote that runner as production-ready without ACP conformance tests, least-privilege checks, isolated fixtures, cancellation/recovery tests and runtime evidence.

### Separation of responsibilities

- **Cipher owns:** app shell, user identity, overarching project context, memory selection, approvals/authorization, orchestration policy, provider routing policy, project/task state, audit/evidence and the shared operator experience.
- **DSH owns:** its established agent workbench, workbench-specific sessions/configuration, Cordis plugins/skills, model-provider execution and its own runtime semantics.
- **ACP bridge:** controlled programmatic interaction with DSH sessions, exposed through scoped Cipher tools and explicit approvals.
- **Context bridge:** share only selected project-scoped context and memory records; do not dump the entire user memory or all projects into every agent.
- **Credential bridge:** provider-specific reference resolution at the point of execution; never expose raw credentials to the model or unrelated workers.

Consolidate with the existing parked read/ask bridge at:
`C:\NomadicLabs\crew-mesh\dsh-bridge\parked-dsh-cipher-bridge`

Its existing read-only capabilities include Cipher status, ask, history, goals and memory search. Avoid creating duplicate bridge implementations or duplicate authorities.

## 8. MiniMax M3.1 reasoning configuration work — separate app, separate result

A targeted MiniMax Code desktop configuration edit was made separately from this ZCode work:

- Config: `C:\MiniMaxData\config.yaml`
- Backup: `C:\MiniMaxData\config.yaml.pre-nvidia-m31-max-reasoning-20261124.bak`
- NVIDIA model: `minimaxai/minimax-m3.1-flash`
- Existing `reasoning: true` retained.
- `compat.supportsReasoningEffort: true` added for the NVIDIA model.
- Effort list: `low`, `medium`, `high`, `xhigh`, `max`.
- Default effort: `high`.
- Exact byte readback passed; all other bytes were preserved.

NVIDIA `/v1/models` returned HTTP 200 through the configured local proxy and listed the target model. However, bounded chat-completion probes using `reasoning_effort: "max"` timed out both through the local proxy and directly against NVIDIA NIM. Therefore UI dropdown refresh and actual Max generation are **not verified**; inference verification remains BLOCKED by the observed timeout. This work is not permission to edit this ZCode session's provider configuration, and no ZCode provider/credential change is requested as part of this review.

## 9. Existing integration surface to inspect

- Cipher DSH specialist adapter: `E:\pc-manager\src\delegation\dsh-adapter.mjs`
- Cipher specialist route map: `E:\pc-manager\src\delegation\specialist-adapter.mjs`
- Cipher broker: `E:\pc-manager\src\delegation\broker.mjs`
- Cipher app shell and existing UI: `E:\pc-manager\src\ui\desktop\`
- DSH installed profiles: `C:\Users\Grey_\.dsh\profiles\`
- DSH ACP package profile: `C:\Users\Grey_\.dsh\profiles\acp\`
- DSH ACP experiment: `C:\NomadicLabs\crew-mesh\src\dsh-acp-runner.mjs`
- DSH ACP probe: `C:\NomadicLabs\crew-mesh\test\acp-probe.mjs`
- DSH headless overlay: `C:\NomadicLabs\crew-mesh\data\dsh-headless-overlay.yml`
- Existing Cipher/DSH bridge registration record: `C:\NomadicLabs\crew-mesh\dsh-bridge\CIPHER-MCP-DSH-REGISTRATION.md`
- Parked read-only bridge: `C:\NomadicLabs\crew-mesh\dsh-bridge\parked-dsh-cipher-bridge\`

Paths are supplied for targeted inspection; check they still exist before use. Do not treat previous findings as proof of current runtime state.

## 10. Required review deliverables

Return one concise but technically complete architecture review with:

1. **Repository and runtime truth:** fresh branch/HEAD/dirty-state snapshots for the review worktree and relevant canonical repository; clearly distinguish these roots.
2. **DSH component map:** exact Host, Web App, ACP, profile and session entry points; identify supported and unsupported integration boundaries.
3. **Model-route matrix:** AMD DeepSeek V4.1 Flash, NVIDIA GLM 5.3 Flash, NVIDIA MiniMax M3.1 Flash; exact provider/model identifiers, config source, reasoning support and known gaps. Do not invent IDs.
4. **Unified application architecture:** process topology, IPC/API boundaries, embedded DSH workbench model, ACP lifecycle, session identity, and persistence.
5. **Shared context design:** project-scoped memory/context/tool exposure, consent/approval surfaces, and privacy boundaries.
6. **Security analysis:** credential isolation, least privilege, IPC boundaries, WebContents isolation, MCP allowlists, tool approvals, audit trail, and local-only access assumptions.
7. **Implementation sequence:** dependency-ordered phases with prerequisites and explicit gates; distinguish research-ready work from implementation requiring reassignment/approval.
8. **Test matrix:** session lifecycle, model/reasoning selection, provider failover/error handling, stream/cancel, DSH workbench embedding, project-context isolation, permission denial, credential non-disclosure, recovery/restart, and acceptance evidence.
9. **Risks and blockers:** especially DSH ACP incompleteness, missing NVIDIA MiniMax DSH model registration, ACP overlay mismatch, and unverified shared Host lifecycle.
10. **Exact next step:** the smallest justified follow-up after this review. Do not start it until operator authorization is available.

Label each finding `VERIFIED`, `INFERRED`, `ASSUMED`, `NOT_TESTED`, or `BLOCKED`. Cite exact file paths, config keys and test artifacts. Do not report plans or documentation as implementation.

## 11. Explicit non-goals and stop conditions

Until further operator authorization:

- No edits to `E:\pc-manager` or any active worktree.
- No Worker Mesh assignment transfer or owner change.
- No concurrent writes with GLM/Quinn or another builder.
- No edits to ZCode model/provider configuration or stored credentials.
- No edits to MiniMax Code's neural-programming project.
- No DSH provider changes, credential copying, token disclosure or API-key requests.
- No DSH/Cipher service restart, app restart, model reload, model/weight load, deployment, release or production cutover.
- No branch changes, merges, cherry-picks, resets, stashes, cleanups or destructive operations.
- No assumption that the review worktree is canonical or clean.
- Stop and report if storage/I/O errors occur, if the target session is active, if assignment/admission checks fail, or if current repository state differs materially from this snapshot.

## 12. First action on receipt

Acknowledge receipt by summarizing:
- the three separate identities and ownership boundaries;
- the target objective and the fact this is read-only CONSULT/REVIEW;
- the exact first investigation target (DSH Host/Web App/ACP runtime boundaries and the existing Cipher adapter surface).

Then perform only a bounded read-only intake and produce the review deliverables in Section 10. **Do not implement until the operator explicitly approves the implementation phase and the applicable Worker Mesh assignment check and Resource Admission gates pass.**
