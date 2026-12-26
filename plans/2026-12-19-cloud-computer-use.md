# Cloud Computer Use — design (one lane)

**Date:** 2026-12-19 · **Owner:** nomad · **Status:** DESIGN FOR OWNER REVIEW

## 1. What the owner asked

Prove that Computer Use works inside Cipher Platform, using the CLOUD Qwen4 model (fast, and the owner's preferred model). If it works with the cloud model, the local seat inherits the same capability path. Separately: approve, admit, verify and test Qwen4-35B-A3B and North-Mini-Code as LOCAL models.

## 2. What is measured today (2026-12-19)

| Fact | Evidence |
|---|---|
| Cipher's cloud seam CAN execute tool calls: it sends `tools: schemas`, parses `result.tool_calls`, rejects non-JSON arguments, and feeds the tool result back as a `role:'tool'` message | src/cloud/provider.mjs:138-165; src/cloud/transport.mjs:291-317 |
| The seam's tool set has NO computer_* tool: `SERVICE_TOOLS` = context_observe, mission_manifest, registry_snapshot, review_mandate, challenge_mandate, file_write, terminal_execute, network_probe, credential_read | src/harness/service.mjs:77-90 |
| The kernel executes any registered tool through `invoke({binding, tool, args, approval})`, so the assignment gate, the Authority gate and the receipt ledger still apply | src/harness/kernel.mjs:53-114 |
| The workstation bus already exposes 14 computer_* capabilities (5 class-0 read, 9 class-1 action) | src/workstation/index.mjs:286-299 |
| `own-computer.mjs` is a READ-ONLY projection over the bus (workspace/git/process/resource), not GUI control | src/harness/own-computer.mjs |
| The local resident path works end-to-end: natural request -> approval -> real click -> neon purple cursor + pink edge glow, read by eye | D156, evidence/cu-live-approval-20261218.json |

**THE GAP, stated exactly:** the model side is ready and the capability side is ready; the SEAM does not offer GUI tools to a cloud model. A cloud Qwen4 can review, probe and write files, but it cannot drive the desktop.

## 3. The design

Add a `computer_*` tool group to the seam's tool set, bound to the workstation bus exactly like the local path:

- TOOLS: `computer_desktop_state`, `computer_window_list`, `computer_app_list` (class 0 read) and `computer_click`, `computer_type`, `computer_key`, `computer_app_launch`, `computer_app_activate` (class 1 action).
- BINDING: `kind:'capability'` -> the product's own `invoke()` in src/workstation/index.mjs. The assignment gate, the Authority gate and the receipt ledger all still apply. A cloud model therefore gets NO door the local model does not have.
- ARGUMENTS: the computer capabilities declare their own argument schema, so the cloud model is shown the real argument names (x/y, text, keys, path) instead of a generic blob.
- AUTHORITY: class-1 tools require the operator's standing grant (the owner's decision tonight) or per-call approval. A cloud model is under the SAME gate as the local one - the cloud tier does not get a wider envelope.
- SIGNAL: the neon purple cursor and the pink edge glow already fire inside the capability (`signalCursor`/`signalOverlay` in src/capabilities/computer.mjs), so a CLOUD-driven click shows the same visible signal to the operator.

## 4. Why this is the right first build

1. It closes the owner's request with the model they are impressed by.
2. It reuses every existing gate; it adds no new authority path.
3. It is the exact same seam the local model uses, so the local seat inherits it for free - which is the owner's stated reasoning.
4. The local admission of Qwen4 and North-Mini-Code is a SEPARATE, LARGER lane (engine advance + gate widening + renderer) and must not be tangled with it.

## 5. Acceptance gate for this lane

1. A cloud Qwen4 mission is offered the computer_* tools and its tool call is EXECUTED by the product bus (a real receipt, a real ledger entry).
2. The executed action is the desktop one the owner watches: Edge opens, `google` is typed in the address bar, the Google page loads.
3. The neon purple cursor and the pink edge glow are visible during the cloud-driven action (frames read by eye, like D156).
4. The receipt names the model that actually ran (cloud:<slot>/<model>) and the capability that actually executed.
5. A class-1 action WITHOUT a grant is refused by the Authority gate, and the refusal is recorded - proving the cloud tier has no wider envelope.
6. Nothing is left running: engine, overlay host, cursor host, leases.

## 6. Explicitly out of scope for this lane

- Local admission of Qwen4-35B-A3B (llama.cpp b12969+ runtime advance, gate widening, byte-exact renderer, recertification) and North-Mini-Code (cohere2moe not in the vendored llama.cpp arch list).
- The 26B-A4B placement measurement (gemma4 arch, admitted - a separate candidate lane).
- CIRA (R10).
- Any change to the Authority model, the receipt format, or the operator surface.

## 7. Open items for the owner

- Q1: cloud slot for the proof - NVIDIA (`qwen/qwen4-35b-a3b`, discovered on that endpoint) or AMD Token Lab (also lists Qwen4-35B-A3B)?
- Q2: the computer_* tool group is offered to a cloud model only when the operator has granted the capability. Should the cloud lane require the SAME standing grants as the local lane (recommended), or a separate cloud grant set?
- Q3: for the proof, is the target the Google homepage loaded in Edge (visible), or the Google search results page?
