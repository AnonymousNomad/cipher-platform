# Cipher → Covert Capability Compatibility Matrix

Generated from the live Cipher registry (107 capabilities) against Covert canonical contracts at `b79d2480498e446cff36b26dd4b4faef7745726b`.

Status meanings: `ALREADY_SUPPORTED` = no adapter needed; `REQUIRES_ADAPTATION` = destination exists but contract differs; `REQUIRES_PARITY_VERIFICATION` = overlapping service not yet proven equivalent; `NOT_YET_SUPPORTED` = no canonical destination identified.

Counts: REQUIRES_ADAPTATION=48, NOT_YET_SUPPORTED=38, REQUIRES_PARITY_VERIFICATION=21

## /api/agent + /api/system-map (partial)

| Capability | Class | Status | Note |
|---|---:|---|---|
| `worker_mesh_state` | 0 | REQUIRES_PARITY_VERIFICATION | Worker Mesh is Cipher/Nomadic infrastructure; no canonical Covert mesh route. |
| `worker_mesh_report` | 1 | REQUIRES_PARITY_VERIFICATION | Worker Mesh is Cipher/Nomadic infrastructure; no canonical Covert mesh route. |

## /api/agent + /api/worker-handoff

| Capability | Class | Status | Note |
|---|---:|---|---|
| `delegate_create` | 1 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |
| `delegate_status` | 0 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |
| `delegate_wait` | 0 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |
| `delegate_list` | 0 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |
| `delegate_summary` | 0 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |
| `delegate_cancel` | 1 | REQUIRES_PARITY_VERIFICATION | Covert agent/subagent contracts exist; Cipher child-task identity/attribution and external adapter are separate. |

## /api/audit + /api/artifacts + /api/replays

| Capability | Class | Status | Note |
|---|---:|---|---|
| `mission_receipt` | 1 | REQUIRES_ADAPTATION | Cipher receipt schema must map to Covert audit/artifact/provenance records. |

## /api/authority

| Capability | Class | Status | Note |
|---|---:|---|---|
| `authority_state` | 0 | REQUIRES_PARITY_VERIFICATION | Covert Execution Authority uses paired operations/opaque IDs; Cipher grant ledger is not equivalent. Do not run both. |

## /api/desktop (partial)

| Capability | Class | Status | Note |
|---|---:|---|---|
| `desktop_status` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_apps` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_inspect` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_find` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_read` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_wait` | 0 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_invoke` | 1 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_set_value` | 1 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |
| `desktop_capture` | 1 | REQUIRES_PARITY_VERIFICATION | Covert desktop control is experimental; Cipher has its own UIA/desktop adapter and policy. |

## /api/desktop + hardware (partial)

| Capability | Class | Status | Note |
|---|---:|---|---|
| `vision_mode` | 1 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_capture_screen` | 1 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_capture_window` | 1 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_inspect_screen` | 0 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_inspect_image` | 0 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_compare_frames` | 0 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |
| `vision_remember_observation` | 1 | REQUIRES_ADAPTATION | Covert has desktop/hardware surfaces, not Cipher R1 vision inspection/capture semantics. |

## /api/file + /api/editor + workspace

| Capability | Class | Status | Note |
|---|---:|---|---|
| `doc_find` | 0 | REQUIRES_ADAPTATION | Cipher document metadata + read/create; Covert file/workspace contracts use different shapes. |
| `doc_read` | 0 | REQUIRES_ADAPTATION | Cipher document metadata + read/create; Covert file/workspace contracts use different shapes. |
| `doc_create` | 1 | REQUIRES_ADAPTATION | Cipher document metadata + read/create; Covert file/workspace contracts use different shapes. |

## /api/file + /api/workspace

| Capability | Class | Status | Note |
|---|---:|---|---|
| `workspace_list` | 0 | REQUIRES_ADAPTATION | Cipher workspace_list/read/write maps to Covert file/workspace services; roots and receipts differ. |
| `workspace_write` | 1 | REQUIRES_ADAPTATION | Cipher workspace_list/read/write maps to Covert file/workspace services; roots and receipts differ. |
| `workspace_read` | 0 | REQUIRES_ADAPTATION | Cipher workspace_list/read/write maps to Covert file/workspace services; roots and receipts differ. |
| `fs_read` | 0 | REQUIRES_ADAPTATION | Cipher governed fs_* is close to Covert file routes; path-boundary and receipt contract need parity. |
| `fs_hash` | 0 | REQUIRES_ADAPTATION | Cipher governed fs_* is close to Covert file routes; path-boundary and receipt contract need parity. |
| `fs_write` | 1 | REQUIRES_ADAPTATION | Cipher governed fs_* is close to Covert file routes; path-boundary and receipt contract need parity. |

## /api/git

| Capability | Class | Status | Note |
|---|---:|---|---|
| `git_status` | 0 | REQUIRES_ADAPTATION | Both expose git operations; Cipher receipts/assignment gates are additional. |
| `git_diff` | 0 | REQUIRES_ADAPTATION | Both expose git operations; Cipher receipts/assignment gates are additional. |
| `git_log` | 0 | REQUIRES_ADAPTATION | Both expose git operations; Cipher receipts/assignment gates are additional. |
| `git_commit` | 2 | REQUIRES_ADAPTATION | Both expose git operations; Cipher receipts/assignment gates are additional. |

## /api/hardware + /api/models + /api/system-map

| Capability | Class | Status | Note |
|---|---:|---|---|
| `process_inspect` | 0 | REQUIRES_ADAPTATION | Read-only process/port/engine truth has no single Covert route. |
| `port_inspect` | 0 | REQUIRES_ADAPTATION | Read-only process/port/engine truth has no single Covert route. |
| `engine_inspect` | 0 | REQUIRES_ADAPTATION | Read-only process/port/engine truth has no single Covert route. |

## /api/hardware + /api/system-map + /api/readiness

| Capability | Class | Status | Note |
|---|---:|---|---|
| `workstation_snapshot` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_toolchain` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_toolbus_reconcile` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_contract` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_capabilities` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_env` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |
| `workstation_hardware` | 0 | REQUIRES_ADAPTATION | Capability truth shapes differ; Covert readiness is not Cipher workload admission. |

## /api/hardware + /api/system-map

| Capability | Class | Status | Note |
|---|---:|---|---|
| `device_state` | 0 | REQUIRES_ADAPTATION | Cipher live machine state has no identical Covert payload. |
| `senses` | 0 | REQUIRES_ADAPTATION | Cipher organ availability is broader than Covert readiness projection. |

## /api/hardware + resource-admission

| Capability | Class | Status | Note |
|---|---:|---|---|
| `storage_health` | 0 | REQUIRES_ADAPTATION | Cipher has storage classification/preflight; Covert resource admission has no equivalent storage verdict. |
| `storage_admission` | 0 | REQUIRES_ADAPTATION | Cipher has storage classification/preflight; Covert resource admission has no equivalent storage verdict. |

## /api/memory (day digests only)

| Capability | Class | Status | Note |
|---|---:|---|---|
| `memory_add` | 1 | NOT_YET_SUPPORTED | Covert exposes day digests, not Cipher raw namespace records with provenance/confidence/supersession. |
| `memory_retrieve` | 0 | NOT_YET_SUPPORTED | Covert exposes day digests, not Cipher raw namespace records with provenance/confidence/supersession. |

## /api/tasks + /api/terminal + agent tools

| Capability | Class | Status | Note |
|---|---:|---|---|
| `build_execute` | 1 | REQUIRES_ADAPTATION | No single canonical build/test contract; Covert agent/task/terminal composition must be proven. |
| `test_execute` | 1 | REQUIRES_ADAPTATION | No single canonical build/test contract; Covert agent/task/terminal composition must be proven. |

## /api/tasks

| Capability | Class | Status | Note |
|---|---:|---|---|
| `task_add` | 1 | REQUIRES_ADAPTATION | Covert task manager exists; Cipher task payload/status model differs. |
| `task_list` | 0 | REQUIRES_ADAPTATION | Covert task manager exists; Cipher task payload/status model differs. |

## /api/terminal + /api/terminal-sessions

| Capability | Class | Status | Note |
|---|---:|---|---|
| `terminal_execute` | 1 | REQUIRES_ADAPTATION | Both govern argv execution; allowlists, sessions and admission differ. |
| `terminal_environments` | 0 | REQUIRES_ADAPTATION | Both govern argv execution; allowlists, sessions and admission differ. |

## /api/workspace

| Capability | Class | Status | Note |
|---|---:|---|---|
| `project_detect` | 0 | REQUIRES_ADAPTATION | Project detection is embedded in Cipher; Covert workspace projection differs. |

## harness/cipher-state + audit trail

| Capability | Class | Status | Note |
|---|---:|---|---|
| `journal_write` | 1 | REQUIRES_ADAPTATION | Cipher daily journal records need a typed import into Covert audit/cipher-state. |

## harness/cipher-state

| Capability | Class | Status | Note |
|---|---:|---|---|
| `scratchpad_list` | 0 | REQUIRES_ADAPTATION | Cipher scratchpad is a working-note store; Covert has no matching API. |
| `scratchpad_read` | 0 | REQUIRES_ADAPTATION | Cipher scratchpad is a working-note store; Covert has no matching API. |
| `scratchpad_write` | 1 | REQUIRES_ADAPTATION | Cipher scratchpad is a working-note store; Covert has no matching API. |
| `scratchpad_append` | 1 | REQUIRES_ADAPTATION | Cipher scratchpad is a working-note store; Covert has no matching API. |
| `scratchpad_clear` | 1 | REQUIRES_ADAPTATION | Cipher scratchpad is a working-note store; Covert has no matching API. |

## harness/memory-spine + Helix

| Capability | Class | Status | Note |
|---|---:|---|---|
| `helix_status` | 0 | REQUIRES_PARITY_VERIFICATION | Covert memory/Helix is experimental; no parity proof for Cipher event/recall semantics. |
| `helix_recall` | 0 | REQUIRES_PARITY_VERIFICATION | Covert memory/Helix is experimental; no parity proof for Cipher event/recall semantics. |
| `helix_sync` | 1 | REQUIRES_PARITY_VERIFICATION | Covert memory/Helix is experimental; no parity proof for Cipher event/recall semantics. |

## none classified

| Capability | Class | Status | Note |
|---|---:|---|---|
| `voice_speak` | 1 | NOT_YET_SUPPORTED | No canonical Covert voice profile/speak/stop contract. |
| `voice_stop` | 0 | NOT_YET_SUPPORTED | No canonical Covert voice profile/speak/stop contract. |
| `voice_profile` | 1 | NOT_YET_SUPPORTED | No canonical Covert voice profile/speak/stop contract. |
| `audio_status` | 0 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_mode` | 1 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_devices` | 0 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_set_device` | 1 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_listen_once` | 1 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_cancel` | 0 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_conversation_start` | 1 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `audio_conversation_stop` | 0 | NOT_YET_SUPPORTED | No canonical Covert audio listen/device/conversation contract. |
| `camera_status` | 0 | NOT_YET_SUPPORTED | No canonical Covert camera contract. |
| `camera_enable` | 1 | NOT_YET_SUPPORTED | No canonical Covert camera contract. |
| `camera_disable` | 0 | NOT_YET_SUPPORTED | No canonical Covert camera contract. |
| `camera_snapshot` | 1 | NOT_YET_SUPPORTED | No canonical Covert camera contract. |
| `adb_status` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_devices` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `godot_version` | 0 | NOT_YET_SUPPORTED | Godot execution is Cipher workstation-specific. |
| `godot_run` | 1 | NOT_YET_SUPPORTED | Godot execution is Cipher workstation-specific. |
| `adb_shell` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_package_info` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_logcat` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_storage` | 0 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_screenshot` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_install_apk` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_uninstall` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_pull` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_push` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_open_activity` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `adb_reboot` | 1 | NOT_YET_SUPPORTED | Android/adb is Cipher workstation-specific. |
| `browser_status` | 0 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
| `browser_open` | 1 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
| `browser_search` | 1 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
| `browser_fetch` | 0 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
| `browser_links` | 0 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
| `browser_summarize_current` | 0 | NOT_YET_SUPPORTED | Cipher browser fetch/search tools have no canonical Covert capability equivalent. |
