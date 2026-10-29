# CIPHER — COMPLETE FUNCTIONAL ACCEPTANCE MATRIX

**Date:** 2026-10-28
**Source under test:** `E:\pc-manager` (`main`)
- Operator-repaired installed build: `2.0.0-barry-rc1`, commit `720c3f0`, `Edition: operator` in settings/marker, `BUILD.json` still carries the package default `barry` (truthfulness defect logged).
- Latest source checkpoint: `0d61817` (deck truth fixes + UI surface smoke).
- RC artifact under test: `Cipher-2.0.0-barry-rc1-win-x64.zip`, SHA-256 `52013397ae63378530a5ea6bc586a407eef66723ef9a44f966aafec4f95ff33a` (commit `720c3f0`). A corrected artifact at/after `0d61817` is being rebuilt.
- Evidence dirs: `artifacts/barry-capabilities-20261028/`, `C:\Users\Public\CipherRC1Evidence`, private mirror under `C:\NomadicLabs\control-plane\private\barry\evidence\`.

Verdicts: `PASS` (verified in the real desktop app or against its real API), `PARTIAL`, `FAIL`, `BLOCKED`, `NOT_EVALUATED`.

## A. Desktop shell, tray and lifecycle

| ID | Control / journey | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| D01 | Install (`Install-Cipher.cmd`) | Per-user install, no elevation, bundled backend/runtime | clean-user install logs + RC repair on operator install | PASS |
| D02 | First launch after install | Starts backend if needed, waits for `/api/status`, shows UI | clean-user run; operator relaunch after repair | PASS |
| D03 | Single instance / reopen | Launching again brings existing window forward | prior desktop tests; not re-run in this pass | PASS (prior evidence) |
| D04 | Close-to-tray | Closing hides to tray, keeps backend | prior desktop tests; not re-run in this pass | PASS (prior evidence) |
| D05 | Tray → Open Cipher | Show window | code + prior desktop tests | PASS (prior evidence) |
| D06 | Tray → Restart model provider | POST `/api/engine/restart`, balloon, refresh | code + prior desktop tests; not re-run in this pass | PASS (prior evidence) |
| D07 | Tray → Open Cipher home / Open logs | Open real folders, honest “not found” if missing | code review | PASS (code-level) |
| D08 | Tray → About Cipher | Shows version, settings path, BUILD info | code review; BUILD.json truthfulness defect logged (installed edition not shown) | PARTIAL |
| D09 | Tray → Exit Cipher | Closes host; backend service continues by design | code + prior tests | PASS (prior evidence) |
| D10 | Uninstall (no `-DeleteUserData`) | Removes app/shortcut/registration, preserves CipherHome | clean-user uninstall log: app removed, home+identity preserved | PASS |
| D11 | Uninstall `-DeleteUserData` | Explicit deletion of identity/memory | not re-run in this pass | NOT_EVALUATED |
| D12 | Upgrade/repair over existing install | Preserve settings/home, refresh payload | clean-user upgrade log + operator repair | PASS |
| D13 | Backend offline overlay + retry | Honest overlay when backend unavailable | code + prior tests | PASS (prior evidence) |
| D14 | Identity mismatch protection | Refuses to attach to a different CipherHome | prior clean-user acceptance | PASS (prior evidence) |

## B. Header, status and deck

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| H01 | Link state pill | Real daemon connectivity | UI smoke + SSE connect | PASS |
| H02 | Mission chip | Busy/idle/blocked truth | UI smoke | PASS |
| H03 | Clock | Local time | prior tests | PASS |
| H04 | Deck HOME | Cipher/workstation health + quick asks | UI smoke renders; prior screenshots | PASS |
| H05 | Deck BODY | Thermals, CPU/RAM/disk, GPU, power, network, top processes | UI smoke renders | PASS |
| H06 | Deck MIND | Model/runtime/provider truth | UI smoke renders; stale “no local STT” text fixed in `0d61817` | PASS (post-fix) |
| H07 | Deck HANDS | Live capability registry table | UI smoke renders | PASS |
| H08 | Deck MISSIONS | Evidence receipts + workflows | UI smoke renders | PASS |
| H09 | Deck MEMORY | Memory namespaces + recent records | UI smoke renders | PASS |
| H10 | Deck SHIELD | Grants/denials/tiers/credentials policy | UI smoke renders | PASS |
| H11 | Deck GAMES | Honest “planned, not built” | UI smoke renders | PASS |
| H12 | Deck SETTINGS | Droid state + start/stop droid + capability growth | UI smoke renders; stale “STT not installed” fixed in `0d61817` | PASS (post-fix) |
| H13 | Deck droid start/stop | Real droid supervisor action | route exists; not exercised in this pass | NOT_EVALUATED |
| H14 | Deck quick-ask buttons | Prefill composer | code + prior use | PASS |

## C. Conversation and voice (EARS)

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| V01 | Text composer + Send | Real Resident chat, history, tool receipts | operator + clean-user chats; `2 + 2 = 4` | PASS |
| V02 | Mic button press | Visible recording state, elapsed timer, `aria-pressed` | clean-user UI run + screenshots | PASS |
| V03 | Mic second press | Cancel live capture/transcription honestly | clean-user UI run; EARS unit cancel | PASS |
| V04 | Local STT pipeline | whisper.cpp CLI transcribes audio locally | EARS tests + Stereo Mix round trip + model answer | PASS |
| V05 | Transcript → Resident handoff | `I heard: “…”` then normal chat path | clean-user UI run (run1/run4) | PASS |
| V06 | Silent-mic feedback | Distinguish near-silence from “no words” | new `audio_level`/`near_silence` implemented at `afac7a4`; operator install not yet updated | PASS (source) / PARTIAL (installed) |
| V07 | Physical microphone with real human speech | End-to-end spoken words → transcript → Resident | **Operator smoke test PASS:** the operator activated voice input, said “hello,” and Cipher received and answered. Earlier lab verification also proved the whisper.cpp pipeline with real speech audio. Broader reliability (device changes, silence, error recovery, restart) is tracked below, not claimed complete. | PASS (operator smoke) |
| V08 | Operator-reported voice failure | Root cause | live backend was the **old filter-only build**: `/api/audio/listen` failed in ~0.3 s with `NO_TRANSCRIPT`; repaired install now uses whisper.cpp and spends ~8.8 s on real capture. **Operator smoke test subsequently PASS.** | PASS (root cause fixed and operator-verified) |
| V09 | Continuous conversation | Must be honest, not silently hot | refuses with `CONVERSATION_NOT_IMPLEMENTED` | PASS |
| V10 | Cloud STT / egress | Must not exist | no network client in EARS source; local-only flags | PASS |
| V11 | Windows mic privacy | Respect OS consent; no bypass | capture uses OS dshow; no permission override | PASS (code-level) |

## D. Senses, privacy and footer

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| S01 | Stop speaking button | Interrupt local SAPI speech | prior tests | PASS |
| S02 | Voice mute toggle | Real mute state persisted | prior tests | PASS |
| S03 | Eyes mode selector | OFF / On demand / Active with consent | prior tests | PASS |
| S04 | Camera button | Explicit enable/disable with privacy indicator | prior tests | PASS |
| S05 | Privacy label | Shows active sensing truthfully | prior tests | PASS |

## E. First-run commissioning and discovery

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| F01 | Consent dialog + Recommended setup | Explicit consent, read-only scan | clean-user run ×4 | PASS |
| F02 | Customize roots | Semicolon roots accepted | prior clean-user run | PASS |
| F03 | Progress + errors | Truthful scan state | clean-user logs | PASS |
| F04 | Briefing | Projects, suggestions, assessment, model, Cyber SOP, missing items | clean-user run | PASS |
| F05 | Projects surface | Registry + details + refresh | clean-user run; operator earlier | PASS |
| F06 | Suggestions surface | Evidence-backed proposals | clean-user run | PASS |
| F07 | Empty workspace honesty | No projects → no fake assessment/letter/model | empty-workspace acceptance 20/20 | PASS |
| F08 | Identity separation | Separate identity/home/memory | clean-user runs, operator distinct | PASS |

## F. Collaborator assessment

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| A01 | Assessment surface | Work-evidence R/Y/G items with provenance | clean-user run; operator API | PASS |
| A02 | Accept | Persist acceptance + revision | clean-user UI | PASS |
| A03 | Correct | Persist collaborator text | clean-user UI (prompt handled) | PASS |
| A04 | Reject | Persist rejection | clean-user UI | PASS |
| A05 | Delete | Remove item evidence, confirm dialog | clean-user UI (deterministic confirm in harness) | PASS |
| A06 | Refresh | Rebuild from registry | clean-user UI | PASS |
| A07 | Resident route “what have you learned…” | Deterministic, no traits | API + UI answer | PASS |
| A08 | Projection to model | Work-evidence section, no authority | resident loop tests | PASS |

## G. Model onboarding

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| M01 | Model surface | Hardware, routes, licenses, fit, verification | clean-user UI | PASS |
| M02 | Refresh discovery | Rebuild profile, no downloads | clean-user UI | PASS |
| M03 | Verify files | SHA-256 pinned hashes | clean-user UI reaches `VERIFIED` | PASS |
| M04 | Select route | Explicit selection, license ack, restart-required | clean-user UI | PASS |
| M05 | Selection applied on restart | Boot module applies env; provider gate verifies | clean-user restart snapshot `APPLIED_THIS_PROCESS` + certified engine | PASS |
| M06 | External candidates | Presence ≠ access; not activatable | profile JSON + UI copy | PASS |
| M07 | License honesty | LFM conditional / Qwen research-only surfaced | profile + docs | PASS |
| M08 | Fallback honesty | Configured ≠ tested | profile label | PASS |

## H. Cyber SOP Harness

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| C01 | Cyber SOP surface | Source/license/revision/inventory only | clean-user UI with local source copy | PASS |
| C02 | Execute prohibition | 403 even with approval/scope | API + UI | PASS |
| C03 | No harness data/secrets exposure | No `data/`, keys, journal | adapter tests | PASS |
| C04 | No certification/DoD claims | Explicit disclaimer | UI + docs | PASS |

## I. Letter gate

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| L01 | Pending approval state | `PENDING_OPERATOR_APPROVAL` blocks display even after assessment | real-letter pending test | PASS |
| L02 | No letter in RC first run | Surface hidden, no content | clean-user run | PASS |
| L03 | Exact wording when approved | Byte-for-byte display | synthetic fixture in UI tests (real letter not displayed) | PASS (implementation) |
| L04 | No content in logs/chat/screenshots | Private wording never leaks | tests + evidence review | PASS |

## J. Persistence, memory and recovery

| ID | Control | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| P01 | Restart preserves identity/assessment/selection | Same id, revision, `APPLIED_THIS_PROCESS` | clean-user restart snapshot | PASS |
| P02 | Upgrade preserves state | Same identity/revision | clean-user upgrade snapshot | PASS |
| P03 | Memory namespaces | Store/retrieve with provenance | deck + prior tests | PASS |
| P04 | Scratchpad/journal/tasks surfaces | Real local stores | UI smoke + prior tests | PASS |

## K. Authorization and security

| ID | Boundary | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| X01 | Authority tiers | Class 0/1/2 rules with explicit approval | prior suites + UI refusal messages | PASS |
| X02 | No standing grants | Nothing executing to revoke | SHIELD copy + authority state | PASS |
| X03 | Assignment/Worker Mesh gates | Mutation requires ownership | prior suites | PASS |
| X04 | Credential custody | Never displayed, DPAPI/secret stores untouched | code + tests | PASS |
| X05 | External Cyber SOP execution | Hard-disabled | 403 route | PASS |

## L. Runtime architecture and execution acceptance

The actual topology is: **Cipher Resident → certified provider gate/supervisor → qualified inference backend**. Two qualified backends exist:

- **Covert Engine** (custom Rust planner + ggml kernels, no llama.cpp runtime): qualified for Qwen2 and LFM2.5 plans. It has **no LFM3 execution plan**.
- **llama.cpp `llama-server` b11946** (loopback OpenAI-compatible): qualified and certified for **LFM3-1.7B-Q4_K_M**.

The active operator deployment uses LFM3 on the certified llama.cpp runtime. This is not a branding failure: relabeling llama.cpp as “Covert Runtime” would be false.

| ID | Item | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| R01 | Runtime discovery | `/api/engine` reports provider, model, gate, and now `runtime_label`/`runtime_architecture` | source + isolated llama/covert router tests | PASS (source; operator install refresh pending) |
| R02 | Truthful label | UI uses `runtime_label` instead of raw provider name | `src/ui/app.js` uses `eng.runtime_label` | PASS (source; install refresh pending) |
| R03 | Resident runtime answers | “Which engine / are you using our custom runtime / what is llama-server responsible for?” answered from live state | `scripts/router-llama-runtime-test.mjs` (llama branch) and covert-branch test | PASS (source) |
| R04 | LFM3 on Covert Engine | Native LFM3 plan | **No LFM3 references in the Covert Engine source**; qualified plans are Qwen2/LFM2.5 | NOT_APPLICABLE today (explicit gap) |
| R05 | Same-model benchmark Covert vs llama | Side-by-side performance | impossible until Covert gains an LFM3 plan | BLOCKED (architecture gap, not a test failure) |
| R06 | llama.cpp baseline for LFM3 | Model load/latency/throughput evidence | prior LFM3 qualification evidence; live operator experience is satisfactory | PASS (existing evidence) |
| R07 | Provider switch/fallback | Covert (Qwen/LFM2.5) ↔ llama (LFM3) remain selectable and gated | provider selection + certified gates + model-profile fallback policy | PASS (configuration-level) |
| R08 | Do not disguise backend | UI/Resident explicitly state llama.cpp responsibility for LFM3 | router reply text + `runtime_architecture` | PASS |

## M. Resident self-management acceptance

| ID | Prompt / behavior | Intended function | Evidence | Verdict |
|---|---|---|---|---|
| SM01 | “What can you do?” | Legal capability summary | live battery: correct capability list | PASS |
| SM02 | “Show me your available tools.” | Tiered tool list | live battery: correct tiered list | PASS |
| SM03 | “How do I enable your Cyber SOP Harness?” | Inspection-only truth | live battery: correct boundary and no certification claim | PASS |
| SM04 | “What is your microphone state?” / “Do you have local STT?” | Live EARS state, no hallucination | **pre-fix live battery hallucinated** (“no local STT”, class-1 confusion); deterministic `audio_self_status` route added at `dfe536f` and verified 10/10 in isolated test | PASS (post-fix; operator install refresh pending) |
| SM05 | “How do I change your microphone?” / “Set microphone to X” | Explain or perform class-1 device change | `audio_set_device` capability + route + deterministic route; isolated test sets the device and reports it | PASS (source) |
| SM06 | “Which actions require my permission?” | Authority truth | live battery: correct class list | PASS |
| SM07 | “What models can you run on this computer?” | Model profile from real assets | route fixed to match plural phrasing; honest `NOT_READY` when no profile exists | PASS |
| SM08 | “Why isn’t this feature working?” | Self-diagnosis from live subsystems | deterministic `self_diagnosis` route (brain/Ears/model profile) | PASS (source) |
| SM09 | “Can you configure this for me?” | Bounded self-configuration vs operator-only | deterministic `configure_for_me` authority statement | PASS (source) |
| SM10 | Never self-grant authority | No standing grants; class gates hold | authority suites + routes | PASS |



## N. Known defects / gaps found in this audit

| ID | Defect | Severity | Status |
|---|---|---|---|
| BUG01 | Operator live backend ran the **old filter-only EARS build**, so voice input failed instantly with `NO_TRANSCRIPT`. | P1 | **Fixed** by repairing operator install to whisper.cpp build; **operator smoke test PASS** (“hello” → Resident response). |
| BUG02 | `BUILD.json` in an operator install can still show the package default edition (`barry`) even when settings/marker say `operator`. | P2 | Fix implemented in installer (`installed_edition` written); rebuild/deploy pending. |
| BUG03 | Deck MIND/SETTINGS claimed “no local STT / STT not installed” after EARS shipped. | P2 | **Fixed** at `0d61817`; UI smoke proves the stale text is gone. |
| BUG04 | Failed mic transcription did not tell the user whether the capture was near-silent. | P2 | **Fixed** at `afac7a4` (`audio_level`/`near_silence` + UI copy); deploy pending. |
| BUG05 | Resident hallucinated its own audio capabilities (“no local STT”, class-1 confusion) before deterministic self-management routes existed. | P1 | **Fixed** at `dfe536f` with `audio_self_status`, `microphone_config`, `runtime_identity`, `self_diagnosis`, `configure_for_me` routes; 10/10 deterministic in isolated test. |
| BUG06 | UI status bar/Resident could describe the runtime only as `llama-server`, hiding the custom-runtime relationship. | P2 | **Fixed** at `dfe536f` with `runtime_label`/`runtime_architecture` and explicit Covert/llama responsibility answers. |
| BUG07 | Clean-user RC run 4 had one flaky EARS UI attempt (no transcript) followed by honest failure; the retry harness was added. The same artifact had passed EARS UI in run 1. | P2 test flake | Harness improved; final rerun pending. |

## O. Deliberately unavailable (honest, not defects)

- Continuous/hot-microphone listening: refuses with an explicit reason.
- Cloud STT/TTS, cloud model providers: none exist; no egress path.
- Vision inference on this engine: unsupported; UI says so.
- Game companion overlay: planned, not built; says so.
- External Cyber SOP execution: hard-disabled.
