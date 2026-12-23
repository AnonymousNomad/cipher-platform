# Cipher Platform

**A local-first, evidence-governed AI agent runtime for one machine and its owner.**

Cipher is a persistent AI collaborator that lives on your computer. It runs local models through its own
inference engine, keeps durable memory and a journal, executes real work through an authority ledger,
and writes down what it did - with receipts - instead of asking you to trust it.

![Cipher desktop - 01 LOCAL tab](docs/screenshots/model-menu-open-1440x900.png)

- **Local and offline-first.** The core daemon needs no network and no cloud account.
- **Governed by design.** Every action is classified, approved, executed at most once per durable
  record, and receipted. Nothing is walked past the ledger.
- **Honest about the unknown.** Surfaces name the route they could not read instead of showing an
  empty panel or inventing a verdict.
- **Zero runtime dependencies.** Pure Node.js ESM. The repository ships no node_modules.

---

## What it does

- **Chat with a local model.** A two-tab desktop face: **01 LOCAL** for the resident model and the
  live instrument panel, **02 CLOUD** for the hosted-provider tier. Both are served by the local daemon.
- **Model management.** A roster of selectable model tiers; the composer's MODEL menu shows what is
  active, what is ready to swap to, what is on disk but not yet admitted, and which cloud models are
  discovered on your configured endpoints.
- **Tools, not just talk.** Built-in tool calling: the model emits a tool call in its reply and the
  harness executes it through its own capability bus and authority classes (class 0 read, class 1
  action, class 2 explicit), with approval records and receipts.
- **Computer use.** Drive the real Windows desktop - windows, mouse, keyboard, screen - with an
  on-screen cursor identity, while a visible overlay says the computer is in use.
- **Subagents.** A durable task service with explore / worker / verifier roles, a FIFO queue, a
  concurrency limit, and stop semantics.
- **Cloud delegation (optional).** Hosted providers (MiniMax, NVIDIA NIM, AMD Token Lab) behind the
  same evidence schema and a spend ceiling. Credentials are read by environment-variable name only and
  are never logged.
- **Memory, identity, goals, evidence.** Durable JSONL memory layers, a journal, goals and plans,
  an append-only evidence ledger, and replay.
- **Voice.** Local speech-to-text (whisper.cpp), neural text-to-speech (Piper) and wake-word
  detection (sherpa KWS) rails on your machine. The LIVE toggle is off by default - push-to-talk
  keeps the microphone closed until you turn LIVE on - and each voice route is operator-gated.

## What problem it solves

Most assistant stacks rent your context to a cloud service and ask for trust. Cipher is the opposite
trade: your brain, your files, your machine, and a paper trail. It is built for a person who wants an
AI that can *do* things on a real workstation - edit files, run commands, use the browser, operate the
desktop - without giving up ownership or auditability.

It is especially aimed at game development and software engineering workflows where a single machine
(including a modest laptop) must stay in control of the whole loop.

## How it is built

    CipherDesktop (WinForms + WebView2)      <- optional native window, loads the local face
        |
    src/ui/desktop/                          <- the face: index.html (01 LOCAL), cloud.html (02 CLOUD)
        |
    HTTP daemon 127.0.0.1:8741  (src/main.mjs, src/server.mjs, src/http-server.mjs)
        |
        +-- harness    (src/harness/)   turn loop, context contract, compaction, approvals,
        |                               subagents, delegation, evidence, replay, skills
        +-- models     (src/models/)    roster, registry, artifact identity, swap, boot selection
        +-- engine     (src/engine/)    supervisor + certified identity gate for the Covert Engine
        +-- cloud      (src/cloud/)     provider slots, discovery, missions, redaction
        +-- capabilities (src/capabilities/)  computer use, browser, voice, vision, audio, adb
        +-- memory, plan, workstation, plugins, workshop, sandbox, delegation, discovery, voice ...

Design rules enforced in code and tests:

| Rule | Where |
|---|---|
| The daemon binds loopback only and authenticates every `/api/` caller | `src/http-server.mjs`, `src/http-access.mjs` |
| Actions carry authority classes; class 1/2 need a grant or an approval record | `src/authority.mjs`, `src/harness/pending-approval.mjs` |
| An approval executes at most once per durable record, across processes | `src/harness/idempotency.mjs` |
| The model is verified against its pinned SHA-256 before it is served | `src/models/artifact-identity.mjs`, `src/engine/certified-gate.mjs` |
| Cloud credentials are read by name only; no value is logged or stored | `src/cloud/providers.mjs`, `src/cloud/transport.mjs` |
| A route that cannot be read is named in the visible render | `src/ui/desktop/command-centre.js` and its contracts |
| Nothing is claimed without evidence | `tests/` (1,727 tests) and `docs/` |

## Requirements

- **Windows 10/11 x64** (the desktop app and computer-use layer are Windows-native; the daemon is
  Node.js and largely portable).
- **Node.js 20 or newer** (developed on Node 26).
- **A Cipher home directory** - by default `E:\CipherHome` on the original machine. Set
  `CIPHER_HOME` to any directory Cipher may own (not your profile root or a drive root - the
  boot guard refuses those).
- **Optional: the Covert Engine.** The local model runtime. The repository does not ship the
  engine binary or any model weights. The daemon boots and serves its face without them; model turns
  need them configured.
- **Optional for the desktop window:** .NET 10 SDK (WinForms) and the WebView2 runtime.

## Quick start

```powershell
git clone https://github.com/AnonymousNomad/cipher-platform.git
cd cipher-platform
npm start                     # starts the daemon on http://127.0.0.1:8741
```

Then open **http://127.0.0.1:8741/** in a browser, or run `scripts\launch.ps1` to open the face in
its own app window. On first boot Cipher creates its home directory (identity, memory, journal,
tasks, and `state/` with the operator token) and prints the URL and its engine state.

Useful commands:

```powershell
node src/main.mjs --status    # one-shot status: identity, home, engine health
node src/main.mjs --stop      # graceful shutdown (the daemon records its own shutdown)
npm run tui                   # the Cipher terminal client (or: scripts\cipher.cmd)
npm test                      # the full test suite
```

### The Cipher terminal client

`cipher` (or `npm run tui`) opens a terminal client for the running daemon: a neon blue/purple/pink
CIPHER wordmark, a two-line box prompt, and slash commands that bind to the daemon's own routes.

```
cipher                      interactive terminal (banner, prompt, /commands)
cipher /status              run one slash command and exit
cipher -p "message"         one-shot: print the reply and exit (for scripts and other agents)
cipher -p "message" --json  the full turn object (reply, mark, evidence) on stdout
cipher --check              reachability + engine reading, exit 0/1
```

`/help` lists every command: `/status /engine /models /model /cloud /thinking /approvals /approve
/deny /tasks /task /goals /history /memory /evidence /plugins /compact /fork /side /steer /queue`.
A plain message goes to the live model through `POST /api/chat` and the reply is printed with the
turn's own measured mark (tok/s, tokens, ttft) — `NOT MEASURED` when the turn recorded none. The
client reads the operator token from CipherHome and only ever places it in an Authorization header;
it never prints it. Colour is truecolor on a modern terminal, 256 otherwise, and none when piped or
when `NO_COLOR` / `--no-color` is set. On Windows, `cipher.exe` in System32 is the NTFS EFS tool; in
PowerShell the profile function (see `scripts\cipher.cmd`) makes `cipher` open the terminal, and
`cipher.exe` still reaches EFS. Tests: `tests/terminal-client.test.mjs`.

`/model` targets both kinds of brain: a local tier id (e.g. `/model cipher-omni`) swaps the Covert Engine, 
and a cloud target (e.g. `/model cloud:nvidia:qwen/qwen4-35b-a3b`) routes plain messages to 
`POST /api/cloud/mission` for that provider + model until you switch back with a local tier id. 
`/model cloud:<provider>` lists the discovered catalogue, `/model cloud` lists every provider's. 
The choice persists in `CipherHome/state/tui-selection.json`, so `-p` one-shots follow it. A cloud 
refusal (NOT_A_MODEL_RESULT, transport error) is printed as a failure, never as an empty answer. 
Tests: `tests/terminal-cloud-selection.test.mjs`.

### Local 3D asset generation

A separate Python/PyTorch bridge (not the Covert Engine) turns one image into a 3D mesh on the local GPU:
`/api/assets3d/state` reports repo, weights, Python/torch and GPU honestly; `/api/assets3d/generate` runs TripoSR
(`E:/asset3d`, torch 2.8.0+cu126 for Pascal) and records an `asset3d.generate` receipt. Terminal:
`/asset3d` and `/asset3d generate <image> [--bake] [--res N]`. Measured placement on the 6 GB GTX 1060:
mc-resolution 128 / chunk 4096 (256 raises CUDA OOM); one chair mesh in 40.7 s. Tests:
`tests/assets3d-bridge.test.mjs`.

Configuration is environment-driven; nothing is required to boot:

| Variable | Default | Meaning |
|---|---|---|
| `CIPHER_HOME` | `E:\CipherHome` | Durable Cipher data root |
| `CIPHER_HOST` / `CIPHER_PORT` | `127.0.0.1` / `8741` | Daemon bind (loopback only) |
| `COVERT_PORT` | `8788` | Engine loopback port |
| `CIPHER_MISSION_ROOT` | `C:/CipherMissions` | Isolated workspace root for missions |
| `COVERT_ENGINE_EXE` | `E:\covert-engine-r8\covert-engine.exe` | Engine executable |
| `COVERT_ENGINE_MODEL` | the Gemma 4 E4B GGUF path | Resident model path |

The production launcher `scripts\cipher-service.cmd` starts the daemon detached with the resident
model pin and placement settings; read it for the full set of engine variables (context, batch,
GPU layers, pinned host tensor).

## The model is optional - and yours

Cipher has no bundled model. To let Cipher think, it runs **the Covert Engine**, a separate local
runtime (an in-process llama.cpp-based engine that owns model load, context, sampling and lifecycle).
Cipher does not trust it blindly: a certified identity gate pins the engine build and re-checks the
model artifact's SHA-256 before any inference is accepted.

**➡ To add your own GGUF models, follow [docs/ADD-A-MODEL.md](docs/ADD-A-MODEL.md).** It is written
for both a person and their AI coding agent: how to fetch a GGUF, verify its hash, declare it in the
registry and roster, choose placement for your GPU/RAM, swap to it from the face, and what the
engine will and will not admit.

On the original machine (a 6 GB GTX 1060 with 16 GB RAM) the selectable roster has three certified
tiers - a small resident (Gemma 4 E4B heretic), a small omni model (LFM3-Omni 2B) and an NPC/persona
model (NVIDIA Nemotron 3.5 Bolt E4B, measured at ngl 40 / ctx 4096) - and the registry keeps
the other on-disk models with their measured state. Listing a model is not a claim that it serves
here; every entry says which of these it is:

| State | Models (on the original machine, 2026-12-22) |
|---|---|
| **Serving on r8** (certified engine, llama.cpp b12969 all-family) | `cipher` Gemma 4 E4B heretic (resident); `cipher-omni` LFM3-Omni 2B (the live tier after the operator's persisted selection); `nemotron-3.5-bolt-e4b` NVIDIA Nemotron 3.5 Bolt E4B (certified 2026-12-23: 4/4 battery, ngl 40 / ctx 4096, chat turn live) |
| **Admitted by the r8 engine, load-test pending** | `glm-4.7-flash-reap-23b-a3b` (deepseek2, 23B MoE), `swift-qwen4-35b-a3b` (qwen4exp, 35B MoE), `inkling-2-mini` (inkling2_loop, 26B MoE), `qwen4-35b-a3b` (qwen4exp, 2 shards) - arch admitted by r8, placement measurement pending |
| **On disk, hardware-constrained (not yet served)** | `gemma4-26b-a4b-uncensored-heretic` (13.29 GB, 30 layers: RAM admission passed in a freed-memory window on 2026-12-22 but the load was not completed) |

The **Covert Engine (r8)** is a separate local runtime maintained and built outside this repository
(its source is not in this repository). What runs from a bare clone without the engine binary or
any model weights: the daemon, the HTTP surface, the desktop face, the tests, and the cloud adapter.
Model turns need the engine and a configured model.

## The desktop app

`desktop-app/` is a small WinForms + WebView2 window named **Cipher** (one process, one window, its
own icon). It checks the daemon's health and starts the installed launcher if the daemon is down.

```powershell
cd desktop-app
$env:NUGET_PACKAGES = 'E:\nuget-packages'
dotnet build -c Release
desktop-app\bin\Release\net10.0-windows\CipherDesktop.exe
```

The build outputs (`bin/`, `obj/`) are git-ignored; source files and the icon are in the repository.
There is no installer yet - see *Status* below.

## Repository layout

```
src/
  main.mjs, server.mjs, http-server.mjs   daemon entry + HTTP surface
  harness/      turn loop, context, compaction, approvals, subagents, delegation, evidence, replay
  models/       roster, registry, artifact identity, swap, boot selection, certification
  engine/       supervisor + certified gate for the local engine
  cloud/        provider slots, discovery, missions, redaction, projection
  capabilities/ computer use, browser, voice, vision, audio, adb
  memory/       layered memory + helix adapter
  plan/ goals/  goals, plans, evidence views
  workstation/  capability registry and workshop
  plugins/      plugin manager + builtin plugins
  ui/desktop/   the approved two-tab face (01 LOCAL / 02 CLOUD)
  tui/          the Cipher terminal client (theme, render, slash commands, one-shot/REPL)
  ...           assessment, continuity, covert, delegation, discovery, doctrine, edition, games,
                integrations, sandbox, voice, workshop
scripts/        operators scripts (service launcher, probes, acceptance harnesses, cipher.cmd)
desktop-app/    CipherDesktop: WinForms + WebView2 shell
tests/          1,727 node:test tests (245 test files)
docs/           design, publication notes, add-a-model guide, screenshots
artifacts/      small JSON evidence records from past measurement runs
```

## Tests and verification

```powershell
npm test
```

At the time of this release the full suite is **1,727 tests, 1,727 passing, 0 failing, 0 skipped**
(Node 26, Windows; 245 test files). The suite exercises the HTTP surface, the authority and approval
ledger, the model roster and artifact identity, the context contract, cloud gating and redaction,
the face contracts, the terminal client, and more. (1,692 after the cloud transport change; +26 from `tests/terminal-client.test.mjs`; +9 from `tests/assets3d-bridge.test.mjs`.)

Honest caveat for other machines: 60 of the 245 test files contain a path literal from the original
operator machine (for example `E:\pc-manager` or `E:\CipherHome`) in executable code, and some
require the Covert Engine or a configured model to be present. On this machine they pass as shipped;
on another machine those paths need parameterising.

A clean fresh-home smoke test (empty `CIPHER_HOME`, spare port) boots the daemon, serves the face,
issues an operator token and lists the roster without any prior state.

## Status (what is built, what is not yet)

Shipped and verified in the live system: the daemon and face, the Cipher terminal client (`cipher`),
composer model menu (swap, on-disk list, cloud pick), cloud adapter with three provider slots,
approval ledger and authority classes, computer use end to end, subagents (explore/worker/verifier),
context compaction (loss-aware, archive tool outputs), local voice capability rails (whisper.cpp ASR,
Piper TTS, sherpa KWS), and an Apache-2.0 test-green tree.

Known gaps - planned, not hidden: a packaged installer for the desktop app; MCP server support;
scheduled tasks / cron; image attachments and LaTeX in chat (Markdown text is rendered); semantic summarisation compaction;
session dispatch to other conversations; a skills catalogue; and CIRA, an operations-assistant
harness designed but not built (design study in the planning repository). See `docs/` for design
records and the audit trail.

Known limitations, stated plainly: the engine's resource admission gates **system RAM**
(host-resident tensors + state estimate + 512 MiB reserve). It does **not** yet gate Vulkan VRAM
or the compute-graph scratch, so a model that passes RAM admission can still fail later on the
card. Cloud calls through the daemon's transport use the `CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS`
deadline (the launcher sets 600000 ms; why is recorded in `scripts/cipher-service.cmd`).

## Engineering record (MiniMax M4)

[`docs/contest/M4_ENGINEERING_RECORD.md`](docs/contest/M4_ENGINEERING_RECORD.md) records where the
hosted **MiniMax M4** model was used while building Cipher: two grounded delegation reviews, one
model-initiated question, a 9-task cloud battery that is a tool-boundary honesty smoke test (7/9,
with two honest tool refusals), and provider refusals that the meter recorded as
`NOT_A_MODEL_RESULT` (including an unperformed code review). Raw receipts and battery JSON are
in `docs/contest/evidence/`.

## Licence

[Apache License 2.0](LICENSE). The repository ships no model weights; model files you add are
governed by their own licences (check each model card). [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
records the other components called at run time (llama.cpp MIT, the separate engine, .NET and
WebView2) and the licence texts that were read for them.

## Acknowledgements

Built by Nomadic Labs with AI engineering collaborators. The model-facing concepts were shaped by
the wider local-AI ecosystem; the implementation, the authority model and its evidence discipline are
Cipher's own.
