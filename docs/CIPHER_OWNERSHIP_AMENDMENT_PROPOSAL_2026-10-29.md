# CIPHER — OWNERSHIP AMENDMENT PROPOSAL

**Date:** 2026-10-29
**Status:** proposal only — no Worker Mesh state was edited
**Reason:** the master completion directive names GLM/ZCode as owner of `E:\pc-manager`, but the live ledger still assigns `pc-manager` to `deepseek`. Native LFM3 work also needs a lane distinct from `saul-codex`'s active `covert-engine` ToolNeuron provenance assignment.

## 1. Current observed state

```text
pc-manager
  owner: deepseek
  status: ACTIVE
  updated: 2026-10-28T01:46:38Z

covert-engine
  owner: saul-codex
  status: ACTIVE
  mission: ToolNeuron supporting R0 provenance only
  updated: 2026-10-27T11:36:29Z
```

The currently accepted Cipher HEAD is `3d8ee25`; the working tree is clean and all Cipher work is in `E:\pc-manager`. This proposal does not alter either assignment above.

## 2. Smallest amendment — Cipher completion lane

Proposed replacement for the existing `pc-manager` assignment (same project entry, one owner change):

```json
{
  "project": "pc-manager",
  "owner": "glm-zcode",
  "status": "ACTIVE",
  "mission": "Complete and verify the private Cipher product: Resident, EARS, workstation control, assessment, model onboarding, Helix adapter, Cyber Ops workspace, gaming fixtures, mission lifecycle, desktop acceptance and private Barry edition. Preserve CipherHome, Authority, Resource Admission and Worker Mesh boundaries. No public release or distribution without operator approval.",
  "source": "operator-directive-20261029-master-completion",
  "updatedAt": "2026-10-29T00:00:00Z"
}
```

This changes only `pc-manager` ownership. It does not touch `covert-engine`, `covert-engine-qwen35-candidate`, or any other project.

## 3. Proposed separate Covert LFM3 lane

Create a **new project entry and worktree**, not an edit to the existing `covert-engine` worktree:

```json
{
  "project": "covert-engine-lfm3",
  "owner": "glm-zcode",
  "status": "ACTIVE",
  "mission": "Implement and qualify a native LFM3 execution plan in Covert Engine: architecture/plan, KV/conv geometry, tokenizer/template, correctness/equivalence, Resident integration, and same-model benchmark against certified llama.cpp. Preserve llama.cpp as the explicit fallback until qualification passes. Do not modify the dirty E:\\covert-engine worktree.",
  "source": "operator-directive-20261029-master-completion",
  "updatedAt": "2026-10-29T00:00:00Z"
}
```

Recommended worktree setup, for operator execution only:

```powershell
git -C E:\covert-engine worktree add E:\covert-engine-lfm3 -b lfm3-native 9ace4fe
```

Base `9ace4fe` is the current `covert-engine-qwen35-candidate` branch, which already contains the newer multi-architecture planner set (`plan_qwen35.rs`, `plan_chatglm.rs`, `plan_glm4.rs`). If the operator prefers the conservative first-inference base, use `3d42bfa` (`post-b5-first-inference`) instead. This choice is an operator architecture decision; no worktree was created by this proposal.

## 4. Why this is the smallest safe amendment

- The Cipher product work continues under a single owner.
- `saul-codex`'s ToolNeuron provenance assignment and the dirty `E:\covert-engine` worktree remain untouched.
- The LFM3 lane is a distinct project/worktree with its own mission and evidence, so it cannot overwrite or silently reuse the existing assignment.
- No prompt-based reassignment is being treated as ledger authority.

## 5. Required operator action

Apply the two assignment changes through the established Worker Mesh control surface (for example `Set-WorkerAssignment.ps1` or the operator MCP tool), then confirm with `team.status`/`assignment.mine`. Until then:

- Cipher work already completed is preserved.
- No cross-project Covert Engine mutation will be started by GLM/ZCode.
- Independent Cipher work continues under the operator's direct authorization.
