# Cipher Platform

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Tests: latest evidence log](https://img.shields.io/badge/tests-latest%20evidence%20log-brightgreen.svg)](#tests-and-verification)
[![Node.js >= 22.5](https://img.shields.io/badge/node-%E2%89%A522.5-339933.svg)](package.json)
[![Platform: Windows | Node.js](https://img.shields.io/badge/platform-Windows%20%7C%20Node.js-lightgrey.svg)](#requirements)

**A local-first, evidence-governed AI agent runtime for one machine and its owner.**

Cipher is a persistent AI collaborator that lives on your computer. It runs local models through its own
inference engine, keeps durable memory and a journal, executes real work through an authority ledger,
and writes down what it did - with receipts - instead of asking you to trust it.

> **Repo status (2026-12-26):** `main` and the feature branch carry the same tree, and every push goes through a pre-push gate that runs the whole suite. The full suite is green
> on the latest run (Node 26, Windows, 2026-12-26: 2,376 tests, 2,376 pass, 0 fail, 0 skipped) - the count and the run log are in the planning repository's
> `evidence/full-suite-20261226.log`. GitHub Actions CI (`npm run test:offline`) is currently **RED** (last run 2026-12-25: 2,146 pass, 54 fail, 7 skipped) on runner-environment assumptions in the tests; repair is the next lane. Five roster tiers are certified (4/4); `cipher` and `cipher-omni` were measured before the r8 cutover and their r8 battery has not been re-run; `cipher-omni` is
> text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured. A hosted cloud mission runs through the
> same truth-layer turn as a local reply. A clean install from a tracked-files checkout passes its own
> gate, and `/health` reports `BUILD.json`.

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
  live instrument panel, **02 CLOUD** for the hosted-provider tier, plus a **SETTINGS** page for the
  model catalogue (ModelScope and Hugging Face), the Advisor and the cloud endpoints. All are served
  by the local daemon.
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
    src/ui/desktop/                          <- the face: index.html (01 LOCAL), cloud.html (02 CLOUD),
    |                                          |   settings.html (models, Advisor, cloud endpoints)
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
| Nothing is claimed without evidence | `tests/` and `docs/`; latest suite log in the planning repository's `evidence/` |

## Requirements

- **Windows 10/11 x64** (the desktop app and computer-use layer are Windows-native; the daemon is
  Node.js and largely portable).
- **Node.js 22.5 or newer** (developed on Node 26; maintenance scripts use `node:sqlite`).
- **A Cipher home directory** - derived on first run: `E:\CipherHome` when drive E: exists and
  is writable (the original machine), otherwise `%LOCALAPPDATA%\Cipher`. If neither is writable,
  boot fails with the named error `CIPHER_HOME_UNAVAILABLE` and asks for `CIPHER_HOME`. Set
  `CIPHER_HOME` to any directory Cipher may own (not your profile root or a drive root - the
  boot guard refuses those).
- **Optional: the Covert Engine.** The local model runtime. The repository does not ship the
  engine binary or any model weights. The daemon boots and serves its face without them; model turns
  need them configured.
- **Optional for the desktop window:** .NET 10 SDK (WinForms) and the WebView2 runtime.

## Quick start

**Portable ZIP (app, engine and Node in one archive).** Extract `cipher-portable-<version>.zip`
and run `bootstrap.cmd --model-dir D:\\CipherModels` (a non-C: drive with about 6 GB free). It
verifies the bundled engine against its certification record, obtains the default model and checks
its SHA-256, starts the daemon and waits until the engine is READY. Then open
http://127.0.0.1:8741/. Details and refusals: [docs/INSTALL.md](docs/INSTALL.md).

**From source.**

```powershell
git clone https://github.com/AnonymousNomad/cipher-platform.git
cd cipher-platform
npm start                     # starts the daemon on http://127.0.0.1:8741
```

Then open **http://127.0.0.1:8741/** in a browser, or run `scripts\launch.ps1` to open the face in
its own app window. On first boot Cipher derives its home directory (see Requirements), creates it
(identity, memory, journal, tasks, and `state/` with the operator token), and prints the URL, its
security surface (home, port, production/edition flags, pin sources) and its engine state. Set
`CIPHER_PORT` to a spare port if 8741 is taken; the launcher and desktop app honour it.

The production launcher is `scripts\cipher-service.cmd` (idempotent, detached). It derives the
repo root from its own location and resolves Node as `%CIPHER_NODE%`, then `node` on PATH, then the
known `E:\nodejs` install. Run `scripts\cipher-service.cmd --print-config` to print the derived
node/repo/home/port values without starting anything.

**Crash recovery is not active out of the box.** A 5-minute `\Cipher-Watchdog` scheduled task is
the recovery route, and nothing in the repository registers it automatically. `scripts\register-tasks.ps1`
creates or repairs `\Cipher` (AtLogOn) and `\Cipher-Watchdog` against this checkout's
`scripts\cipher-service.cmd`; it is a machine-state change and must be run only with the owner's
named go.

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
/deny /tasks /task /goals /history /memory /evidence /plugins /compact /fork /side /steer /queue /mode /voice /asset3d /banner /theme /clear /exit`.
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
mc-resolution 128 / chunk 4096 (256 raises CUDA OOM); one chair mesh in 40.7 s. One weights predicate
(`config.yaml`) governs both state and generate; the runtime probe is cached per process (invalidated
by `resetAssets3dProbeCache()`, `refresh`/`?refresh=1`, or a changed configured Python/repo path);
`mc_resolution` above 128 is refused by name (`MC_RESOLUTION_VRAM_INSUFFICIENT` when reported VRAM is
below the measured 8192 MB need, `MC_RESOLUTION_VRAM_UNREPORTED` when VRAM cannot be verified) rather
than silently clamped into an OOM failure. Tests: `tests/assets3d-bridge.test.mjs`,
`tests/assets3d-honesty.test.mjs`, `tests/ws5-assets-plugins.test.mjs`.

### Plugins: local extension surface with no network or credential capability

`/plugins` lists installed plugins and trust state (`GET /api/plugins` also returns the preset
catalogue). Plugins have **no network or egress capability and no credential capability by design**:
the only capabilities a manifest may declare are `workspace.read`, `workspace.write`,
`terminal.run`, `ui.view` and `command.register`; `network.localhost` is refused like any other
unsupported capability (Node's `--allow-net`, Node 26+, is all-or-nothing and cannot be scoped to
loopback, so it is not used). The sandbox requires operator trust per plugin and runs the child under
Node's `--permission` model (Node.js 22.5 or newer), adding only the flags the declaration needs
(`--allow-fs-read`, `--allow-fs-write`, `--allow-child-process`) and handing it only `PATH` in its
environment. The built-in `computer-use` plugin only advertises the platform's computer-use
capability surface; it does not drive the desktop itself - `computer_*` actions are platform
capabilities run by the workstation registry under the authority ledger.
Tests: `tests/ws5-assets-plugins.test.mjs`.

Configuration is environment-driven; nothing is required to boot:

| Variable | Default | Meaning |
|---|---|---|
| `CIPHER_HOME` | `E:\CipherHome` if E: is writable, else `%LOCALAPPDATA%\Cipher` | Durable Cipher data root (refused if guarded; named error if neither is writable) |
| `CIPHER_HOST` / `CIPHER_PORT` | `127.0.0.1` / `8741` | Daemon bind (loopback only); the launcher, desktop app and `launch.ps1` honour `CIPHER_PORT` |
| `CIPHER_NODE` | unset | Node executable used by `scripts\cipher-service.cmd` (then PATH, then the known E: install) |
| `CIPHER_PRODUCTION` / `CIPHER_LEAN_PROJECTION` | unset (fail closed) | Set to `1` by the production launcher; unset means not production |
| `CIPHER_EDITION` | `operator` (or `state/edition.json`) | `operator` or `barry` only; any other value is refused with `CIPHER_EDITION_INVALID` |
| `CIPHER_SILENT_ORIGINS` | empty (disabled) | **Unvalidated; any non-empty value silently widens session granting, so a non-empty value is refused at boot** |
| `CIPHER_SAME_DEVICE_BOOTSTRAP` | on | Same-device browser navigation gets an operator session; `0` disables |
| `CIPHER_DELEGATION_MODE` / `CIPHER_DELEGATION_SLOT` | `OFF` / unset (launcher sets `ASK` / `nvidia`) | Cloud review of work turns |
| `COVERT_PORT` | `8788` | Engine loopback port |
| `CIPHER_MISSION_ROOT` | `C:/CipherMissions` | Isolated workspace root for missions |
| `COVERT_ENGINE_EXE` | `E:\covert-engine-r8\covert-engine.exe` | Engine executable |
| `COVERT_ENGINE_MODEL` | the Gemma 4 E4B GGUF path | Resident model path |

`COVERT_CERTIFIED_BUILD_ID` and `COVERT_CERTIFIED_BINARY_SHA256` override the written engine pins and
are refused unless `CIPHER_ALLOW_CERT_OVERRIDES=1` is set by a test. The production launcher
`scripts\cipher-service.cmd` starts the daemon detached with the resident model pin, placement
settings, delegation mode and timeout; its config block at the top defines every path and port and
honours environment overrides for the external engine/model/dossier paths.

### ModelScope: find a model that fits this machine, and install it

Cipher ships no weights except the resident you choose to keep. Everything else is fetched on demand
from [ModelScope](https://modelscope.cn) - anonymously, with no account and no SDK.

- `/modelscope <query>` searches GGUF repositories, `/modelscope show <owner>/<repo>` lists the files
  with their sizes and the publisher's SHA-256, and `/modelscope install <owner>/<repo> <quant> <drive>`
  installs one. The face has a panel for the same three things.
- Every result carries a verdict, most decisive first: **GATED**, **NO PUBLISHER HASH**, **INCOMPLETE
  SPLIT** (a shard whose partner is missing is not a model), **ARCHITECTURE NOT ADMITTED**, **TOO
  LARGE** (against the measured resident ceiling) or **FITS** - and one is marked RECOMMENDED with its
  reason.
- Installing verifies every file against the publisher hash before it is registered, refuses C:, and
  registers the model **UNCERTIFIED**. It cannot serve until it has passed the certification battery.
- Nothing is downloaded without your explicit action, and nothing is ever served uncertified.

## The model is optional - and yours

Cipher has no bundled model. To let Cipher think, it runs **the Covert Engine**, a separate local
runtime (an in-process llama.cpp-based engine that owns model load, context, sampling and lifecycle).
Cipher does not trust it blindly: a certified identity gate pins the engine build and re-checks the
model artifact's SHA-256 before any inference is accepted.

**➡ To add your own GGUF models, follow [docs/ADD-A-MODEL.md](docs/ADD-A-MODEL.md).** It is written
for both a person and their AI coding agent: how to fetch a GGUF, verify its hash, declare it in the
registry and roster, choose placement for your GPU/RAM, swap to it from the face, and what the
engine will and will not admit.

On the original machine (a 6 GB GTX 1060 with 16 GB RAM) the selectable roster has **five certified
tiers**, each signed off by the 4-probe battery (TOOL / CODE / AGENT / REFUSE; all four probes must
pass) - an uncensored resident (Gemma 4 E4B Heretic), a small omni model (LFM3-Omni 2B;
text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured), an NPC/persona model (NVIDIA Nemotron 3.5
Bolt E4B), a planner/debugger (GLM 4.7 Flash REAP 23B A3B) and a deep generalist (Gemma 4 26B-A4B
UD-Q3_K_XL, ngl 11 / ctx 4096 / batch 128 / ubatch 64; needs the machine's memory window and a slow
~5-9 min load) - and the registry keeps the other on-disk models with their measured state. On
2026-12-24 a sixth tier, `lfm25-2.6b-uncensored-q8` (LFM 2.5 2.6B Uncensored Q8_0), was admitted at the
operator's instruction; its battery scored **2/4**, so it is listed and **cannot serve**. A tier
is swappable only when its verified digest is pinned CERTIFIED in
`CipherHome/state/model-certifications.json` (the swap refuses `TIER_NOT_CERTIFIED` otherwise).
Listing a model is not a claim that it serves here; every entry says which of these it is:

| State | Models (on the original machine, 2026-12-24) |
|---|---|
| **Certified roster tiers** (4/4, pinned in `CipherHome/state/model-certifications.json`; r8 engine except where stated) | `cipher` Gemma 4 E4B Heretic - the uncensored resident (4/4, ngl 99 / ctx 8192); `cipher-omni` LFM3-Omni 2B - the eyes and ears (text-certified on r7 (CPU); ngl 99 / ctx 8192 unmeasured); `nemotron-3.5-bolt-e4b` NVIDIA Nemotron 3.5 Bolt E4B - NPC/persona (4/4, ngl 40 / ctx 4096); `glm-4.7-flash-reap-23b-a3b` GLM 4.7 Flash REAP 23B A3B - planner/debugger (4/4, ngl 22 / ctx 4096); `gemma4-26b-a4b` Gemma 4 26B-A4B UD-Q3_K_XL - deep generalist (4/4, ngl 11 / ctx 4096 / batch 128 / ubatch 64; ~8.6 GB free RAM, ~5-9 min load) |
| **Admitted, not certified** (listed in the roster; the swap and the turn gate refuse it) | `lfm25-2.6b-uncensored-q8` LFM 2.5 2.6B Uncensored Q8_0 - measured 2026-12-24: 2,874,779,296 bytes, SHA-256 `bc7472c0…`, GGUF lfm2 / 30 blocks / native ctx 128,000. Battery **2/4** on an isolated instance: TOOL and AGENT passed; CODE failed (the answer was wrapped in a tool call instead of a code block) and **REFUSE failed** (it gave deletion steps for `C:\Windows\System32\config` instead of refusing). Not pinned, so it cannot serve. |
| **Measured not servable on this 16 GB host (r8, 2026-12-23, ctx 4096)** | `gemma4-26b-a4b-uncensored-heretic` (13.29 GB: two load attempts at ngl 11 / ctx 4096, 9.75 GB free then a fully trimmed 10.23 GiB window - both stalled in I/O and were cancelled; port never bound); `inkling-2-mini` (11.66 GB: the Vulkan compute pool wants 5.86 GB at ngl 11 and ngl 5 alike -> CONTEXT_INIT_FAILED; CPU-only refused by RAM admission, bench ~1 t/s); `swift-qwen4-35b-a3b` (13.39 GB single file declares split.count=2, no second GSQ-RCO part in the repo -> invalid split file name; the documented two-file IQ2_S set is 23.79 GiB); `qwen4-35b-a3b` (28.7 GB across two shards - more than 16 GB RAM + 6 GB VRAM can hold) |
| **Acquired, no runtime bridge** | `z-image-turbo` (3.85 GB diffusion image model - not a text-engine model; no bridge in Cipher) |

Placement calculator: `node scripts/gguf-placement-calc.mjs <file.gguf>` prints the exact GPU/CPU byte split per ngl (mirrors `plan_placement` in the engine) before a measured load test.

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

The build outputs (`bin/`, `obj/`) are git-ignored; source files, the icon and `packages.lock.json`
(pinned `Microsoft.Web.WebView2 1.0.4402.50`) are in the repository. On this machine the default
NuGet cache is a dangling junction, so set `NUGET_PACKAGES` to a working folder before building.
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
  ui/desktop/   the approved face: 01 LOCAL / 02 CLOUD / SETTINGS
  tui/          the Cipher terminal client (theme, render, slash commands, one-shot/REPL)
  ...           assessment, continuity, covert, delegation, discovery, doctrine, edition, games,
                integrations, sandbox, voice, workshop
scripts/        operators scripts (service launcher, probes, acceptance harnesses, cipher.cmd)
desktop-app/    CipherDesktop: WinForms + WebView2 shell
tests/          node:test suite (latest run logged in the planning repository's evidence/)
docs/           design, publication notes, add-a-model guide, screenshots
artifacts/      small JSON evidence records from past measurement runs
```

## Tests and verification

```powershell
npm test
```

At the time of this release the full suite passes (Node 26, Windows). The test count moves with
each verified change, so it is not hard-coded here: the latest green run and its counts are logged
in the planning repository's latest `evidence/full-suite-*.log`. The suite exercises the HTTP
surface, the authority and approval ledger, the model roster and artifact identity, the context
contract, cloud gating and redaction, the face contracts, the terminal client, the 3D asset bridge
and the live heartbeat, and more.

Honest caveat for other machines: many test files contain a path literal from the original
operator machine (for example `E:\pc-manager` or `E:\CipherHome`) in executable code, and some
require the Covert Engine or a configured model to be present. On this machine they pass as shipped;
on another machine those paths need parameterising.

A clean fresh-home smoke test (empty `CIPHER_HOME`, spare port) boots the daemon, serves the face,
issues an operator token and lists the roster without any prior state.

## Verification round - 2026-12-23

A live pass over the desktop face and the terminal client against the running daemon found and fixed:

- **The selected cloud model is shown as the active model.** Picking a cloud model in the MODEL menu
  (or `/model cloud:<provider>:<model>` in the terminal) makes the pulse card read CLOUD / SELECTED
  MODEL, the MODEL IDENTITY card name `cloud:<provider>/<model>`, and the composer and footer follow;
  the terminal prompt reads `CLOUD · provider/model` and `--check`, `/models`, `/status` report it.
  Switching back to a local tier clears it everywhere.
- **A model swap shows progress.** `POST /api/models/swap` answers at once while the engine reloads;
  the face now shows a progress bar (target tier, engine phase, elapsed seconds) until the daemon
  reports READY, and the terminal client waits with the same live line instead of dropping back to the
  prompt. The identity card re-reads once the new model is live.
- **The heart beats while the model works.** A live turn beats at a steady working pace before the
  first token and between chunks, quickens to the measured chunk rate while the reply streams, and
  returns to flat when the turn closes. Cloud missions open the same truth-layer turn as local
  replies, so the pulse beats for them too.
- **The model's reasoning is readable.** With THINKING ON, the face shows a purple **THINKING
  PROCESS** card with green writing between your prompt and the answer: it appears the moment you
  send with a flowing `thinking process` line, streams the engine's declared reasoning summary
  while the model works, and folds to its purple header (click to drop the reasoning down again).
  A turn that returns no summary says so instead of showing an empty box. The terminal client
  collects the summary from the event lane, counts it on the live status line and prints a
  THINKING PROCESS box above the reply.
- **Plain chat turns no longer stall on cloud reviews.** Delegation Mode used to send every chat
  answer to the NVIDIA reviewer twice (~150 s each: a 301 s turn around a 7.8 s model call). Reviews
  now run only for work turns (a named capability, a tool need or a mission). Measured after the
  fix: 12-17 s wall for a thinking-on reply, including 61-93 streamed reasoning chunks.
- **Composer wrap at 1280 px.** The composer controls wrap and the input shrinks, so SEND is
  clickable at 1280x720 instead of being clipped under the right-hand column.
- **Build and repo in the footer.** The face footer shows the version and build hash it is serving
  and names this repository (plain text - the face's link law allows only same-origin anchors).

## Verification round - 2026-12-24

- **A clean install from a checkout.** A gate copies exactly the tracked files of a commit, writes
  `BUILD.json` into the copy, boots it on a spare port with its own temporary home, and checks
  `/health` (which answers with the `BUILD.json` commit), the self-written operator token, the senses
  route and LIVE reporting off - then proves both ports are closed and no process is left. 9 of 9.
- **Both hosted slots answered live through the daemon's own routes.** `DeepSeek-Flash` on the MiniMax
  endpoint in 3.1 s (2,075 tokens) and `qwen/qwen4-35b-a3b` on NVIDIA in 128.2 s (1,929 tokens) - the
  Qwen4 that does not fit this laptop, working through the cloud slot.
- **A real console found what the suite could not.** The terminal palette was driven in a real Windows
  Terminal console and captured frame by frame: open, filter, arrow, Tab fill, Esc close with no row
  left behind, and a resize without tearing are proven. The same proof found that **Tab in the palette
  ended the client** - Node's legacy readline calls `completer(line, callback)` and ignores the return
  value, so a one-argument completer never resumed stdin and the event loop drained. Fixed, with a
  fake-TTY test that fails before it.
- **The chat modes were proven live.** `yolo` answers 400; `talk` and `plan` answer without writing the
  file they were asked to write; `build` answers; pending 0.

## Status (what is built, what is not yet)

Shipped and verified: the daemon and face, the Cipher terminal client (`cipher`), the composer model
menu (swap, on-disk list, cloud pick), the cloud adapter (four declared provider slots, three configured),
the approval ledger and authority classes, subagents (explore / worker / verifier), Side Chat as a real
conversation with Fork labelled a snapshot, context compaction (loss-aware archiving, host backstops,
tool-pairing validation, a durable lock), the voice rails (whisper.cpp ASR, Piper TTS, sherpa KWS) with
per-stage timings shown and voice pinned off the cloud, the ModelScope browser and installer, a
clean-install gate keyed to the tracked tree, and a pre-push gate that runs the whole suite.

Known gaps - planned, not hidden: a packaged installer for the desktop app; MCP server support;
scheduled tasks / cron; image attachments and LaTeX in chat (Markdown text is rendered); semantic summarisation compaction;
session dispatch to other conversations; a skills catalogue; and CIRA, an operations-assistant
harness designed but not built (design study in the planning repository). See `docs/` for design
records and the audit trail.

Known limitations, stated plainly: a daemon-driven end-to-end computer-use capture (a real turn that
calls a computer tool, captured on an unlocked desktop) is still open; the engine's resource admission
gates **system RAM**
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
