# CLI agent access, asset generation and cloud credit efficiency — operator requirements (2026-12-26)

Operator's intent (verbatim direction, kept whole):
- The Cipher Platform terminal client / CLI must be runnable BY A MODEL working in another session
  (e.g. a MiniMax Code session building a video game). That model should be able to run the Cipher
  CLI and use it for assets: image generation and 3D generation.
- The 3D environment slot must be linked to the 3D generation model, and image generation must be
  set up and easy to understand and use by another model.
- When the work is done there should be a "rule book" (in Settings or a doc) telling another model
  how to use Cipher.
- CREDIT EFFICIENCY: tokens must go as far in Cipher Platform as they do in DeepSeek Harness and
  MiniMax Code. The likely cause is prompt cache hit rate. Cipher's cloud models must work as
  powerfully and improve throughput the way local models do, so the operator can rely on Cipher for
  cloud-model work. This is why he has not switched daily use to Cipher yet.

## R1 — Model-operable CLI and a rule book

What exists today (verified in code this turn, not all live-tested):
- Package bin: cipher-tui -> src/tui/main.mjs. README documents: interactive TUI, `cipher /status`,
  `cipher -p "message"`, `cipher -p "message" --json`, `cipher --check`, `--no-color`.
- Slash commands in src/tui/commands.mjs include `/asset3d` (readiness; `/asset3d generate <image>
  [--bake] [--res N]` posts /api/assets3d/generate), `/model` (local tier or cloud model), `/advisor`.
- Image generation is a workstation capability only: src/capabilities/image-generate.mjs (local
  stable-diffusion.cpp sd-cli / Z-Image stack; configured by CipherHome/state/image-runtime.json;
  output under CipherHome/images; pauses+resumes the resident under the card lease) registered as
  `image_status` (class 0) and `image_generate` (class 1) in src/workstation/index.mjs:771-772.
  NO TUI slash command and NO dedicated route for it were found (grep src/tui/commands.mjs).

Gaps to close:
1. Machine-readable manifest: e.g. `cipher --help --json` / `cipher guide --json` listing every
   non-interactive command, arguments, output JSON shape, exit codes, asset output paths and
   prerequisites (daemon up, runtime configured) so another agent can discover the surface without
   reading source.
2. Non-interactive asset commands (JSON output, stable exit codes):
   - image: e.g. `cipher /image "prompt" [--size 1024] [--steps 8] [--seed N] --json` wrapping
     image_generate (through the operator approval path or a dedicated operator route).
   - 3D: `cipher /asset3d generate <image> --json` already exists as a slash command — confirm it
     works through `-p "/asset3d ..." --json` and returns machine-parseable output.
3. Rule book: a short agent-facing guide (Settings → RULES/HELP section and/or docs file +
   AGENTS-style snippet) covering: daemon reachability (`cipher --check`), image generation, 3D
   generation, where outputs land, expected latency and the resident pause/resume on the 6 GB card,
   how failures are named, and which slot maps to which generator. Readable by a model with zero
   prior context.
4. Acceptance: from a fresh MiniMax Code session, a model reads only the rule book / manifest and
   produces an image and a 3D asset through the Cipher CLI, parsing JSON and exit codes; a refused
   runtime returns a named error, never a fabricated file.

## R2 — Slots tied to the generators

- 3D STUDIO slot ↔ /api/assets3d/* + TripoSR (src/assets3d/routes.mjs; C4.5 blocker: runtime probe
  and generator weights still pending — Lux3D runtime is on disk, TripoSR probe never run).
- Image generation ↔ CAPTURES or its own slot entry; results are files under CipherHome/images (and
  captures under CipherHome/captures).
- GAMES slot = launcher of built/building games (per the approved slots list: SCHEDULED done,
  GAMES / 3D STUDIO / CAPTURES to build). Each slot shows honest readiness (state route) and opens
  its own page, no new top tabs.

## R3 — Cloud credit efficiency and cache-hit parity

What exists today (verified in code this turn):
- src/cloud/meter.mjs already reads provider cache telemetry: `usage.prompt_tokens_details.cached_tokens`
  (or source.cached_tokens), accumulates `cached`, and computes `cached_state`
  (NOT_REPORTED / MEASURED / PARTIAL) at meter.mjs:70-88, carried in tokens.{cached,cached_state}
  (meter.mjs:96). It is NOT surfaced in any UI/receipt line (grep found the symbol only in meter.mjs).
- Prompt assembly is NOT prefix-stable (research/CIPHER_PROMPT_ASSEMBLY_MAP_20261225.md;
  plans/HARNESS_CARRY_THE_LOAD_20261225.md §H3 and §7): per-turn changing facts sit in message 0,
  so provider prefix/KV cache cannot hit across turns on cloud calls. DSH keeps a stable prefix and
  puts changing facts behind the prompt; MiniMax Code's long cache hits are the same property.
- `CIPHER_LEAN_PROJECTION=1` is set by cipher-service.cmd; H1 learning loop already injects its
  reminder in a trailing user-role message (prefix-friendly by construction).

Gaps to close:
1. H3 prefix-stable split: stable head (Developer's Way, personality, operating profile, tool
   protocol, static rules) stays byte-identical across turns; every per-turn changing fact
   (time, machine state, recalled notes/lessons, memory/tools deltas) goes into the trailing
   reminder message. Prove it with a test that hashes the head across two turns (identical) while
   the changing block differs.
2. Surface cache-hit telemetry: show `CACHE x% (cached/total prompt tokens)` or cached_state
   NOT_REPORTED in the turn strip / cloud honesty panel so the operator can see what the provider
   actually billed; never display 0 when nothing was reported.
3. Apply the same stable-prefix discipline to the cloud paths: /api/cloud/mission transport,
   delegation/advisor calls, goal loop and compaction re-injection; no re-injection of identical
   large blocks mid-prefix.
4. Measure throughput/credits: same conversation over 3+ turns on a cloud model through Cipher,
   with cached_tokens reported > 0 on turns 2..n where the provider supports it; record prompt
   tokens, cached tokens, completion tokens, wall ms per turn. Compare against DSH/MiniMax Code
   behaviour qualitatively (both rely on provider prefix caching).
5. Acceptance: a cache telemetry readout exists on the face; a live cloud turn sequence shows
   MEASURED cached_tokens on follow-up turns; the prefix-stability test is in the gate.

## Priority note
R3 is the reason the operator has not made Cipher his daily cloud driver; R1/R2 make Cipher useful
as an asset tool for other agent sessions. C4.5 (3D generator weights/probe) remains the release
blocker for the 3D STUDIO slot and R2's 3D half.

Existing evidence: research/CIPHER_PROMPT_ASSEMBLY_MAP_20261225.md,
research/DSH_CONTEXT_INJECTION_RESEARCH_20261225.md, plans/HARNESS_CARRY_THE_LOAD_20261225.md,
AGENT_NOTES.md checkpoints 2026-12-25/26.
