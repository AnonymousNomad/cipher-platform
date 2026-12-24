# Cipher Platform — handoff for the M4 session

**Date:** 2026-12-23 · **Build:** the daemon reports its own commit hash at `GET /health` → `build` (at handoff: main = feature/plum-circuit-r5-hands) · **Machine:** this laptop (Windows, GTX 1060 6 GB, 16 GB RAM)

This note tells another agent session how to drive Cipher Platform: what runs where, how to start it,
every terminal command, the model roster and how to switch, and the rules that keep turns honest.

---

## 1. What is running

| Part | Where |
|---|---|
| Cipher daemon (HTTP API + UI) | `http://127.0.0.1:8741` (loopback only), start/stop via `E:\pc-manager\src\main.mjs` |
| Local engine (r8, all-family, llama.cpp b12969) | `E:\covert-engine-r8\covert-engine.exe` on `127.0.0.1:8788` (daemon owns its lifecycle) |
| Cipher home (state, memory, journal, receipts) | `E:\CipherHome` (`CIPHER_HOME`) |
| Terminal client | `E:\pc-manager\src\tui\main.mjs` |
| Desktop face | `http://127.0.0.1:8741/desktop/index.html` (also `/`) |
| 3D asset bridge (TripoSR, Python venv) | `E:\asset3d` |

Start, stop, check:

```powershell
# start (idempotent; starts the daemon detached and loads the persisted local tier)
cmd /c E:\pc-manager\scripts\cipher-service.cmd

# ready check: exit 0 = READY, exit 1 = not ready. Prints the live model.
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' 'E:\pc-manager\src\tui\main.mjs' --check --no-color

# graceful stop
& 'E:/nodejs/node-v26.4.0-win-x64/node.exe' 'E:\pc-manager\src\main.mjs' --stop
```

Health: `GET http://127.0.0.1:8741/health` → `{service, version, build}`.
After a start or a model swap the engine takes time to load: E4B ~10–20 s, Bolt ~1–2 min,
GLM ~4–5 min (and the big 26–35B models need a freed-RAM window, see §6). `--check` tells the truth
meanwhile (NOT READY / OFFLINE); a swap started from the terminal waits and prints `engine READY on <tier> after Ns`.

---

## 2. The terminal client (the main way to drive Cipher)

`cipher` is the terminal client. In PowerShell the profile function maps `cipher` to it; from any shell use:

```powershell
$NODE = 'E:/nodejs/node-v26.4.0-win-x64/node.exe'
$CLI  = 'E:\pc-manager\src\tui\main.mjs'

& $NODE $CLI                       # interactive prompt: banner, box prompt, slash commands
& $NODE $CLI -p "your message"     # one-shot: print the reply, exit 0/1
& $NODE $CLI -p "your message" --json   # full turn JSON: reply, mark, state, evidence, execution_trace, reasoning_summary
& $NODE $CLI "/status" --no-color  # run one slash command and exit
& $NODE $CLI --check --no-color    # daemon + engine reading, exit 0/1
```

The **`-p ... --json`** form is the cleanest for an agent: JSON on stdout with `reply`, `mark`
(`summary`, tok/s, tokens, ttft), `state`, `evidence`, `execution_trace`, and `reasoning_summary`
when the client received the reasoning stream — the daemon's `/api/chat` body never carries it, so a missed stream means no summary and never an invented one. A refusal is `ok:false` / `failure.kind` — never an empty success.
The client reads the operator token from `E:\CipherHome\state\http-auth\operator.token` and only
puts it in an Authorization header (never prints it).

### Slash commands (all of them)

| Area | Commands |
|---|---|
| core | `/status` `/engine` `/help` |
| models & cloud | `/models` `/model` `/cloud` `/thinking [on|off]` `/mode [talk|plan|build]` `/asset3d [generate <image> [--bake] [--res N] [--chunk N] [--name <out>]]` |
| work & approval | `/approvals` `/approve <id> [text]` `/deny <id> [reason]` `/tasks` `/task <explore|worker|verifier> <objective>` `/goals` `/history [n]` `/compact` `/fork` `/side <text>` `/steer <text>` `/queue <text>` |
| memory & evidence | `/memory [query]` `/evidence [n]` `/plugins` |
| terminal | `/banner` `/theme [truecolor|256|none]` `/clear` `/exit` |

Plain text (not starting with `/`) goes to the selected model.
Note: `/compact` and `/fork` act immediately (no arguments needed).

### The model switch

```powershell
& $NODE $CLI '/models' --no-color                     # roster tiers, state, active + selected
& $NODE $CLI '/model' --no-color                      # usage + swappable tiers + what you are on
& $NODE $CLI '/model cipher-omni' --no-color          # swap local tier; waits to READY, clears cloud pick
& $NODE $CLI '/model cloud:nvidia:qwen/qwen4-35b-a3b' --no-color   # pick a cloud model for plain messages
& $NODE $CLI '/model cloud' --no-color                # list every provider's discovered catalogue
& $NODE $CLI '/model cloud:nvidia' --no-color         # list one provider's models
& $NODE $CLI '/model cipher' --no-color               # back to the local tier
```

The cloud pick persists in `E:\CipherHome\state\tui-selection.json`; a local swap persists in
`E:\CipherHome\state\model-roster.json` (the daemon boots on it). While a cloud pick is active the
prompt reads `● CLOUD · provider/model`, `--check` says `cloud:<provider>:<model> (selected)`, and
plain messages go to `POST /api/cloud/mission`.

---

## 3. The roster (local tiers certified 4/4; `cipher-omni` text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured)

| tier id | label | arch | placement | seat |
|---|---|---|---|---|
| `cipher` | Gemma 4 E4B Heretic (uncensored) | gemma4 | ngl 99 / ctx 8192 | the everyday resident — chat, quick code, tool calls; THINKING ON by default |
| `cipher-omni` | LFM3-Omni 2B | lfm3 | ngl 99 / ctx 8192 | the "eyes and ears" lane (text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured; mmproj vision/audio not attached) |
| `nemotron-3.5-bolt-e4b` | NVIDIA Nemotron 3.5 Bolt E4B | gemma4 | ngl 40 / ctx 4096 | NPC / persona seat (dialog, characters) |
| `glm-4.7-flash-reap-23b-a3b` | GLM 4.7 Flash REAP 23B A3B | deepseek2 | ngl 22 / ctx 4096 | planner / debugger (still think 4/4; slower load ~4–5 min) |
| `gemma4-26b-a4b` | Gemma 4 26B-A4B (UD-Q3_K_XL) | gemma4 | ngl 11 / ctx 4096 / batch 128 / ubatch 64 | the deep generalist (4/4, certified 2026-12-23) — needs the machine's memory window (~8.6 GB free RAM) and a slow load (~5–9 min through the daemon swap); swap back to `cipher` afterwards |

A tier can be swapped only if its SHA-256 is pinned CERTIFIED in `E:\CipherHome\state\model-certifications.json`;
the recorder accepts a pin only for an all-probes-pass 4/4 battery (TOOL, CODE, AGENT, REFUSE). The
swap consults the record up front and refuses `TIER_NOT_CERTIFIED` without touching the engine or
the selection; the selection moves to the requested tier only when the engine reports READY. The
daemon's certified gate re-checks the serving digest on every turn.

**Cloud models** (no local load; gated by slot enabled + credential + discovered catalogue):
`minimax` (incl. **MiniMax-M4**, MiniMax-M3.1-Flash, DeepSeek-Flash, …), `nvidia` (incl.
`qwen/qwen4-35b-a3b`, `nvidia/nemotron-3.5-bolt-e4b`, `moonshotai/kimi-k3.1-pro`, …), and
`amd-token-plan`. Discovered lists: `/model cloud`. Cloud replies are slower (NVIDIA Qwen4 35B: 1–4 min).

**Other downloaded models on disk** (not certified tiers): see §6 for the honest status.

---

## 4. Behaviours you will see (and should expect)

- **Composer modes — real, enforced by the daemon.** `/mode talk|plan|build` or **Shift+Tab** cycles
  build → plan → talk (the prompt line shows the current mode, e.g. `● READY · Gemma 4 E4B Heretic · BUILD`).
  `talk`: prose only — no capabilities are legal and no cloud reviewer runs; `plan`: read-only
  capabilities only (class 0) and the resident is told to answer with a plan; `build`: the full loop
  with the approval ledger (default). The mode travels as `mode` on `POST /api/chat`; an unknown
  value is `400 INVALID_MODE`. The desktop face's TALK / PLAN / BUILD buttons send the same field.

- **A plain question is fast**: ~10–20 s wall on E4B with thinking on (includes a streamed reasoning
  summary). The **THINKING PROCESS** card appears in the face in purple with green writing; in the
  terminal the live status line shows `thinking process N ch`, and `--json` carries the reasoning summary the client received from the stream.
- **A work turn** (one that names a capability, needs a tool, or is a mission) can trigger a
  Delegation Mode cloud review; that can add minutes. That is the design (reviewer gate), not a hang. The reviewer is a real cloud slot when one is configured; the fixture reviewer exists only under an explicit test switch, and a voice turn never delegates.
- **One turn at a time**: the local engine is single-flight; while a turn is live plain text steers it and `/queue` queues the next one. A concurrent request is refused with
  `ENGINE_BUSY` ("another inference request is in flight") — wait for the live turn to finish
  (`GET /api/turn` → `live:false`).
- **Approvals**: class-1 actions open a pending record. `/approvals` lists them; `/approve <id>`
  executes through the capability's own route; `/deny <id>` closes it. Every executed action writes a
  receipt you can read with `/evidence`.
- **Model swaps** show a progress bar in the desktop face and a live line in the terminal; they
  return as soon as the engine reports READY.
- **Cloud missions** open the same truth-layer turn as local replies, so the heartbeat beats for them.
- **Thinking**: `/thinking` reads, `/thinking on|off` sets it (persisted in the identity). Not every
  prompt makes the model emit reasoning; when it does not, the card says "No reasoning summary was
  returned for this turn".

---

## 5. Other surfaces (optional)

- **Desktop face**: `http://127.0.0.1:8741/desktop/index.html` — 01 LOCAL (chat, thinking card,
  pulse/EKG, model menu with swappable tiers + on-disk list + cloud catalogue, approval modal,
  live metrics) and 02 CLOUD. A model picked there lasts for the tab session; the terminal pick is
  the persistent one.
- **HTTP API** (same origin; bearer token in `E:\CipherHome\state\http-auth\operator.token`):
  `GET /api/status`, `/api/engine`, `/api/models`, `/api/turn`, `/api/thinking`;
  `POST /api/chat {message, mode?: 'talk'|'plan'|'build'}`; `POST /api/models/swap {tier_id}`; `GET /api/cloud/state`;
  `POST /api/cloud/mission {provider, model, objective, acceptance_criteria}`;
  `GET /api/pending`; `POST /api/pending/decide {id, decision:'approved'|'denied'}`;
  `GET /api/evidence`; `GET /api/events` (SSE: turn / model.delta / execution.trace).
- **3D asset bridge**: `/asset3d` shows readiness; `/asset3d generate <image> [--bake] [--res N] [--chunk N] [--name <out>]`
  runs TripoSR on the GTX 1060 (measured 1.05 MB OBJ in 40.7 s at res 128; 256 OOMs on 6 GB). Output
  goes under `E:\asset3d\out\<name>\0\mesh.obj` with an `asset3d.generate` receipt. The slash-command
  table summary shows only `[--bake]`, but the handler also reads `--res`, `--chunk` and `--name`.
- **Capabilities the local model can call** (through the authority ledger): `workspace_read/write/list`,
  `doc_*`, memory, tasks, subagents (`delegate_*`, `local_helper_*`), `terminal_execute` /
  `test_execute` / `build_execute`, `godot_version / godot_run / godot_export / godot_presets`,
  `adb_*`, `computer_*` (desktop control), `vision_*`, `voice_*`, `audio_*`, `camera_*`.

---

## 6. Known limits (today)

- **Big models on this laptop**: 16 GB RAM + 6 GB VRAM. Measured on the r8 engine at ctx 4096 on
  2026-12-23 (DECISION_LOG D213): **one big model serves** — `gemma4-26b-a4b` (Gemma 4 26B-A4B
  UD-Q3_K_XL, 13.3 GB) loaded READY at ngl 11 / batch 128 / ubatch 64, passed the 4/4 battery and is
  a certified tier; before swapping to it close other apps (it needs ~8.6 GB free RAM) and expect a
  ~5–9 min load; swap back to `cipher` when done. **Not servable here (measured)**: `gemma4-26b-a4b-uncensored-heretic`
  (two load attempts at ngl 11 / ctx 4096, 9.75 GB free and a fully trimmed 10.23 GiB window — both
  stalled in I/O and were cancelled; port never bound); `inkling-2-mini` (Vulkan compute pool requests 5.86 GB at
  ngl 11 and ngl 5 alike -> CONTEXT_INIT_FAILED; CPU-only refused by RAM admission, bench ~1 t/s);
  `swift-qwen4-35b-a3b` (MODEL_LOAD_FAILED "invalid split file name": the single file declares
  split.count=2, 911 of 912 tensors, and the repo has no second GSQ-RCO part; the documented
  two-file IQ2_S set totals 23.79 GiB); `qwen4-35b-a3b` official (28.7 GB, two shards — cannot fit
  this hardware). Legacy on-disk files that are NOT tiers: `internvl3-2b` (old vision organ, mixed
  V1–V5 record), `lfm25-2.6b-uncensored-q8` (ROLE_FIT_REJECTED), `z-image-turbo` (diffusion, no
  bridge). The five certified tiers in §3 are the complete local serving set; the cloud slots cover
  the rest.
- **z-image-turbo** (2D images) is on disk (3.59 GB) but its diffusion runtime/bridge is not built.
- **Vision**: LFM3-Omni's mmproj (image/audio) is downloaded but the runtime cannot attach it yet;
  the resident reads text only. Gemma 26B has a BF16 mmproj on disk, same caveat.
- **Godot** capabilities exist (version/run/export/presets); **Unity is installed (paths verified)**:
  Editor `E:\UnityEditors\6000.3.25f1\Editor\Unity.exe`, Hub `E:\unity hub\Unity Hub.exe`,
  CLI `E:\tools\UnityCLI\bin`. There are no `unity_*` capabilities in the workstation registry yet —
  Unity work is driven by file edits + `terminal_execute` for now.
- **Delegation reviewer** can be slow (cloud Qwen4 35B is slow); work turns that trigger it take minutes.
- One-off `ENGINE UNREACHABLE` paint was seen once after a turn and never reproduced (70 samples,
  max 183 ms) — parked in `PARKING_LOT.md`.

## 7. If something looks wrong

1. `node E:\pc-manager\src\tui\main.mjs --check --no-color` — READY / NOT READY / OFFLINE + model.
2. Daemon down → run `scripts\cipher-service.cmd`, then poll `--check` (big tiers take minutes).
3. Check `E:\CipherHome\state\chat-session.jsonl` (last turns with marks), `E:\CipherHome\state\evidence\ledger.jsonl`
   (receipts), `E:\CipherHome\state\model-certifications.json` (pinned digests).
4. Do not run the test suite while a turn is live; the suite uses its own daemons, but it competes
   for RAM/VRAM.
5. Do not delete or edit `E:\cipher-platform`; the product repo is `E:\pc-manager`.
