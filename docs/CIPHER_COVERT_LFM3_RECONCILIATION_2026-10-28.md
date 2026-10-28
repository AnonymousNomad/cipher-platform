# CIPHER — COVERT ENGINE / LFM3 RUNTIME RECONCILIATION

Date: 2026-10-28
Worker: DeepSeek (Cipher / `E:\pc-manager`)
Verdict: **LFM3 is not running natively in Covert Engine. It is running on the separately certified llama.cpp provider. This is accurately labelled and must not be described as Covert inference.**

No engine worktree was modified. No provider was switched silently. Qwen2.5-Coder-3B on the certified Covert engine and LFM2.5 remain the fallback/recovery paths.

## 1. Actual inference path (observed)

| Layer | Component | Evidence |
|---|---|---|
| Resident inference | `L:\llama-cpp-lfm3\b11946\llama-server.exe` PID 19524, loopback `127.0.0.1:8800` | live process command; `/api/engine` provider `llama-server`, ready/certified true |
| Model | `E:\models\lfm3-1.7b\LFM3-1.7B-Q4_K_M.gguf`, SHA-256 `3793e1e6…c93c4` | llama identity + provider gate |
| Runtime build | `b11946-8ca4060b7`, binary SHA-256 `054b6b35…00db0` | `src/engine/llama-identity.mjs` |
| Cipher backend | `E:\pc-manager`, live home `E:\CipherHome`, loopback `127.0.0.1:8741` | `/api/status` |
| Covert Engine | Not active on 8788 at audit time | no listener/process; certified artifact remains on disk |

The UI reports `provider: llama-server` and the native status bar shows `llama-server` / LFM3. The Workstation surface labels the brain `llama-server ready`. Nothing in the accepted UI claims Covert Engine inference.

### Component boundary

- **Covert Engine-owned components:** `src/engine/covert-client.mjs`, `src/engine/certified-gate.mjs`, `src/engine/certified-identity.mjs`, `src/engine/supervisor.mjs`, and the frozen certified artifact `E:\covert-engine-first-inference\certified\covert-engine-afc9898d86ce.exe` (build `ea8080b575aafeb110bd99badad12a51147cdaac`, SHA-256 `afc9898d…34caf`).
- **llama.cpp-owned components:** `src/engine/llama-identity.mjs`, `llama-client.mjs`, `llama-gate.mjs`, `llama-supervisor.mjs`, `llama-admission.mjs`, and the pinned llama-server binary.
- **Cipher-owned, provider-independent governance:** `src/workstation/index.mjs` `invoke()` (assignment gate → Authority → Resource Admission → adapter → receipt), `src/resident.mjs` bounded tool loop, memory, tasks, journal, documents, Worker Mesh, and audit receipts. The provider supplies **tokens only**; it does not grant project ownership, tool permission, or mutation authority.

## 2. Why native LFM3 is unavailable

The frozen certified engine explicitly supports only `qwen2` and `lfm2`:

- `E:\covert-engine\crates\covert-engine\src\engine.rs:515` — fail-closed
  `unsupported architecture family … (supported: qwen2, lfm2)`.
- `probe.rs` publishes the same `supported_families()`.

LFM3-1.7B is architecture `lfm3`: 24 layers (13 gated short-convolution layers, 5 sliding-window
attention layers, 6 full-attention layers), partial rotary, sandwich norm, tied embeddings and a
128k vocabulary. The certified engine has no `lfm3` model plan, state/KV+conv sizing, template
renderer or certification record. The detailed, testable implementation handoff already exists at
`docs/CIPHER_LFM3_ENGINE_HANDOFF_2026-10-28.md`.

## 3. Ownership and authorization (read-only)

| Worktree | Branch / HEAD | Dirty | Current authority |
|---|---|---|---|
| `E:\covert-engine` | `r0-android-jni` / `3020b7f` | yes | `saul-codex` — ACTIVE R0/ToolNeuron provenance only; no general engine development |
| `E:\covert-engine-qwen35-candidate` | `qwen35-candidate-b6` / `9ace4fe` | untracked docs only | `glm-zcode` — ACTIVE Qwen35 qualification only |
| `E:\covert-engine-first-inference` | `post-b5-first-inference` / `3d42bfa` | untracked certified/out artifacts | frozen certified artifact; re-certification required |

DeepSeek owns `E:\pc-manager`, not the engine worktrees. The exact native-LFM3 slice requires the
engine owner and a clean authorized worktree; it must not be implemented in another worker's dirty
tree.

## 4. Engineering tradeoff

| | A. Current certified llama.cpp / LFM3 | B. Native Covert Engine / LFM3 | C. Certified Covert Engine / Qwen |
|---|---|---|---|
| Status | **ACTIVE / certified** | **NOT IMPLEMENTED** | certified fallback, stopped at audit |
| Runtime | separate llama.cpp process on loopback | would be inside Covert process | Covert engine |
| Measured performance | 65–78 tok/s generation, 467–629 tok/s prompt, ~1.85–2.04 GB VRAM, 3.3–5.6 GB free RAM | **not measurable until built**; do not assume faster | ~0.1–0.8 tok/s under contention, ~2.48 GB RSS, CPU-canonical |
| Capability | LFM3 passed six-task + extended battery, timeout/recovery, memory/identity | unknown; architecture/ops/template work required | passed earlier Cipher battery; slower |
| Maintenance | separate provider, pinned binary/model/template | one engine/runtime vocabulary, but substantial model-plan work | existing certified path |
| Certification | separately certified provider gate; exact build/model/template/admission | full engine re-certification required | existing certified basis |
| Current role | primary Resident | architecture goal / tracked milestone | fallback; recovery baseline LFM2.5 |

The measured LFM3 advantage is real (roughly 4.4× Qwen CPU on the earlier battery, ~13× faster with
GPU on the same tasks), but it does **not** prove that a native Covert LFM3 implementation would
match it. Native performance must be measured after implementation.

## 5. Recommendation

1. **Can LFM3 be supported natively in Covert Engine?** Yes, technically, by adding the `lfm3`
   architecture family and a dedicated model plan. It is not supported today, and launching
   llama.cpp as a subprocess is **not** native Covert inference.
2. **What is missing?** Architecture registration, GGUF/tensor loader, conv+sliding/full-attention
   graph and state, KV/conv admission sizing, ChatML/thinking/template identity, tokenizer hashes,
   API/run-store identity, load-error classification, tests, and re-certification. See handoff §3.
3. **Who owns the changes?** The engine worktree owners above, not DeepSeek. `saul-codex` is the
   current authority on `E:\covert-engine`; the frozen artifact must go through the engine owner's
   certification process.
4. **Required execution:** implement in a clean owned worktree; build with a recorded commit and
   binary hash; run load/state/template/admission/identity/negative tests; update
   `CERTIFICATION.json`; update Cipher's pins; run `s3-regression` 72/72 plus the full LFM3
   production battery; keep llama.cpp and Qwen/LFM2.5 rollback until it passes.
5. **Performance comparison:** not available for B until implementation. Current A vs C is measured
   above; do not claim Covert is faster or better without the same battery.
6. **Release classification:** for Cipher desktop / first-run / Barry clean-install acceptance, the
   separately certified llama.cpp provider is not a blocker **provided the operator accepts it as a
   certified bridge and the UI keeps the distinction explicit**. For the stated architecture goal
   that Covert must remain first-class rather than permanently bypassed, native LFM3 is a
   **separately tracked engine-certification milestone**, not something to fake or silently switch.
   If the operator requires Covert to be the only LFM3 inference runtime before Barry's edition,
   then Barry's distribution is blocked on that engine milestone.

## 6. Preserved state

- LFM3 is operational and certified; Qwen Covert fallback and LFM2.5 recovery remain configured.
- Identity `97288b21-a1d6-420a-8388-db097cba1846`, `E:\CipherHome`, memory/documents/journal were
  preserved through the provider restart/recovery and installer upgrade.
- Provider gates, Authority, Resource Admission and the one-provider policy remain in force. An
  orphaned test script (PID 21800) was found holding a second llama server after recovery testing
  and was stopped; the live provider is again a single PID (19524) on 8800.
- No engine worktree was edited, reset, cleaned or committed by this worker.

## Evidence

- Live process/provider: `/api/engine`, `Get-CimInstance Win32_Process`, port 8800 owner.
- Model/runtime pins: `src/engine/llama-identity.mjs`; certification:
  `docs/CIPHER_LFM3_PRODUCTION_CERTIFICATION_2026-10-28.md`.
- Engine compatibility: `E:\covert-engine\crates\covert-engine\src\engine.rs:515`,
  `docs/CIPHER_LFM3_ENGINE_HANDOFF_2026-10-28.md`.
- Governance independence: `src/workstation/index.mjs`, `src/resident.mjs`.
- Recovery: `artifacts/model-crash-recovery-20261028.json` (killed 7616, replacement 19524,
  READY in ~24 s, chat `2 + 2 = 4`).
