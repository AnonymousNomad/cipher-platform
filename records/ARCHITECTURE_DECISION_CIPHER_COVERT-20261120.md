# ARCHITECTURE DECISION - CIPHER / COVERT CODER RELATIONSHIP (2026-11-20)

**Decision authority:** the operator (decision document received and accepted into the record).
**Status:** direction approved conceptually. Cipher's release completion (L3 -> suite -> L4) is the immediate priority. No Covert modifications or integration work until release gates pass AND the operator explicitly authorizes the next phase.

---

## THE DECISION (operator's five points, verbatim intent)

1. **Cipher remains the primary Synthetic Intelligence platform.**
2. **DeepSeek Harness** remains an expanding agent, model, plugin and collaboration ecosystem connected to the larger Cipher platform.
3. **Covert Coder** remains an independent developer-workstation system.
4. Covert capabilities will eventually be exposed to Cipher through **controlled interfaces and explicit contracts**.
5. Cipher's existing intelligence, orchestration, memory and product authority remain **intact**.

Immediate priority: **finish Cipher** - L3 scenarios, release suite, L4 gates, then North Phase B + mesh design per the existing plan. Post-release: the workstation vertical per the approved three-phase sequence (surface cohabitation -> selective LSP/DAP/Monaco -> separate governance decision), with authority boundaries preserved and subsystem source/runtime status confirmed before any reuse.

---

## EVIDENCE CLASSIFICATION - every claim in the assessment, tagged

Classification levels: **OPERATIONAL** (implemented + wired + test-verified live) / **SOURCE-PRESENT** (real code, not live-verified this session) / **DOCUMENTED** (record exists; not independently verified) / **EXPERIMENTAL** / **UNVERIFIED**.

### Covert Coder subsystems (canonical @ 5bef8f8, audit 2026-11-20)
| Subsystem | Class | Basis |
|---|---|---|
| AgentLoop (1,664 lines, bounded 25/3/8) | SOURCE-PRESENT | read: bounded loop + tool dispatch + inline Veritas gate at :1044 |
| Veritas (thresholds 0.90/0.98 + real checks) | SOURCE-PRESENT | read: checks.mjs execFile npm test/git diff --check/secret-scan |
| Execution Authority (ECDSA P-256) | SOURCE-PRESENT | read: 661 lines, challenge-response, TTLs |
| Resource admission (probes, 1024 MB reserve) | SOURCE-PRESENT | read: os.freemem/nvidia-smi/commit-charge |
| Attempt journals (660 lines, fail-closed) | SOURCE-PRESENT | read: sealed JSON + journal.jsonl |
| Monaco editor | SOURCE-PRESENT | npm dep 0.56.0 + LSP bridge + undo tests |
| Terminal (node-pty ConPTY) | SOURCE-PRESENT | read: runtime-providers + terminal-sessions 393 lines |
| Git service | SOURCE-PRESENT | read: porcelain=v2 + checkout/push/diff/add/commit/log |
| LSP (JSON-RPC stdio) | SOURCE-PRESENT, narrow | read: typescript-language-server only |
| DAP | SOURCE-PRESENT, narrow | read: debugpy + node --inspect-brk |
| Model router (798 lines, loopback contract) | SOURCE-PRESENT | read: egress pinning, digest-only credentials |
| Plugins (trust/manifest) | SOURCE-PRESENT, PARTIAL | 3 bundled; modest execution surface |
| Provenance ledger | SOURCE-PRESENT | append-only ledger.jsonl, contract-validated |
| Replay | STUB (documented) | ~20 lines metadata-only, no re-execution |
| MCP | MISSING (confirmed) | zero code |
| Resident | SOURCE-PRESENT, advisory-only | zero mutating routes by design |
| Desktop Tauri 2 shell | SOURCE-PRESENT | main.rs 2,631 lines + owner_device 1,409 |
| Test mass (261 files, ~52.6k lines) | SOURCE-PRESENT | counted |
| Wiring ledger self-audit (12/38 FULLY_WIRED; shadowed dispatcher; egress auto-approve; in-memory sessions) | DOCUMENTED (their own honest audit, not independently re-verified) | docs/release/CAPABILITY-WIRING-LEDGER.md |
| Installed-app equivalence to source | UNVERIFIED (owner-disclosed gap) | H3 certification/promotion unresolved |

### Cipher subsystems (HEAD now 7f6a4f0)
| Subsystem | Class | Basis |
|---|---|---|
| L0-L1 gates, workstation tool surface | OPERATIONAL | L0 13/13, L1 26/26 recorded; tools tested |
| L2 deterministic delegation | OPERATIONAL | 20/20 + real dispatch receipt 2026-11-18 |
| Claw laws | OPERATIONAL | 23/23 tests (record + committed) |
| Reasoning streaming | OPERATIONAL | SSE-verified live + 5-PNG UI proof + 15/15 chain test |
| Catalog/roster | OPERATIONAL | 8 entries incl. 2 qualified+admitted models (live load-qual evidence) |
| Memory/continuity | OPERATIONAL | CipherHome + ledger + projections |
| Veritas bridge to Covert | **OPERATIONAL - SUBSTANTIATED 2026-11-20** | see below |
| Workstation authority (Covert ECDSA) | NOT part of Cipher (boundary preserved) | decision item 5 |

### The Veritas bridge - substantiated at three levels (the operator's specific ask)
1. **Adapter source** (read this session): `E:\pc-manager\src\covert\veritas-bridge.mjs` - read-only service-boundary adapter; imports ONLY the pure evidence evaluator; fail-closed on missing tree (COVERT_VERITAS_UNAVAILABLE), contract mismatch (evaluator exports), or import failure; never becomes a passing claim by itself.
2. **Target module** (read this session): `E:\covert-nightshift-integration\harness\veritas.mjs` (3,508 B) - exports `THRESHOLDS` (:1), `evaluateVeritas` (:33), `evaluateExecution` (:51) - the exact contract the bridge requires.
3. **Wiring** (read this session): imported at `src/workstation/index.mjs:41`, invoked at `:677` (`attachCovertVeritas(name, result)`).
4. **Live test** (run this session): `tests/claim-verification.test.mjs` - **15/15 pass, 636 ms**.
5. **Classification:** the BRIDGE is OPERATIONAL (tested live). The Veritas EVALUATOR it imports is SOURCE-PRESENT in the nightshift clone (not live-executed against real builds this session - its own tests live in that repo).

### Genealogy (DOCUMENTED, verified this session)
Two generations of one platform, separate histories: Covert Coder (parent workbench, 892 commits, github.com/AnonymousNomad/covert-coder) -> Cipher (pc-manager, `cipher`, downstream consumer of the Covert Engine). `CIPHER-QUALITY-GATE-2026-10-30.md` in the Covert repo audited Cipher's 69/160 duplicate-answer defect (40 canned routed + 25 resident failure strings = 94.2%) with fixes "delivered as proposals only" - those proposals have since been implemented in pc-manager. `E:\covert-nightshift-integration` = same-family clone on an earlier fork (Nov 6).

---

## THE APPROVED POST-RELEASE SEQUENCE (recorded verbatim)
Phase 1: Desktop work-surface cohabitation. Phase 2: Selective LSP/DAP and Monaco capabilities. Phase 3: Separate operator decision on any governance unification. Before implementation: preserve authority boundaries; confirm exact source and runtime status of every subsystem being reused.

## DISPOSITIONS
- Covert assessment + this record: archived (this file + COVERT_CODER_INTEGRATION_ASSESSMENT-20261120.md). DeepSeek v0.2 directive: issued separately (companion tablet).
- Q-27 (Discord bridge, stray-session additive): KEEP DORMANT (enabled:false, no credential exposure, not wired) - quarantine only on operator word.
- Covert integration work: NOT STARTED until release gates + explicit authorization.
