# Cipher Platform — release-readiness audit, 2026-12-24

Read-only. No code was written, nothing was started, the daemon stayed down. Every finding below
cites a file or a search I ran this session; where a claim comes from my own knowledge of other
products rather than something I opened today, it says so.

## 0. Method and its limits

- **Checked:** the repository tree (`E:\pc-manager`), the notes and audit workspace
  (`E:\cipher-platform`), the live certification record, the engine runtime directory, the
  portable artifact's own manifest, and the MiniMax Code documentation I read earlier today
  (Advisor, model pairing).
- **Not checked:** anything that needs a running daemon - no live turn, no live cloud call, no
  voice run, no face capture, no full test suite (the last full run is today's gate, 2,094/2,094,
  `evidence/push-gate-20261224e.log`).
- **Not compared against live competitors:** opencode, Claude Code, Cursor and Codex CLI are
  described from my own knowledge, not from pages opened today.

## 1. Verdict

The harness is the strong part: governed turns with receipts, approvals that execute at most once
across processes, a certified-engine gate, durable memory, compaction, subagents, steer/queue, side
chat, fork, Delegation Mode in the Advisor shape, a terminal client, a two-tab face, voice rails,
computer use, a plugin sandbox, ModelScope search and install, and now a portable artifact with a
first-run bootstrap. On governance and honesty it is ahead of most tools in its class.

It is **not yet the equivalent of MiniMax Code**, and the reason is not polish. Three structural
gaps decide that: a stranger cannot add a model provider or supply a key, a model the community
installs cannot be certified, and there is no MCP, no diff review and no rewind. On top of that the
public repository has no CI, no security/contribution files, and its test badge points at evidence
that lives in a private workspace.

## 2. What is broken or blocking (each one verified)

| # | Finding | Evidence |
|---|---|---|
| B1 | **No way to add a cloud provider.** `src/cloud/providers.mjs` holds "the only cloud endpoints Cipher knows about" - four hard-coded slots. An unknown slot is refused everywhere (`UNKNOWN_PROVIDER_SLOT`, `src/cloud/state.mjs:114,129`, `src/cloud/routes.mjs:117,145`). The CLOUD tab has SLOT / CEILING / ENABLE / DISABLE / DISCOVER and **no key or base-URL field** (`src/ui/desktop/cloud.html`). | read this session |
| B2 | **Keys can only come from an environment variable set before launch.** `credentialState` reads `CIPHER_CLOUD_<ID>_KEY` from `process.env`; the module states Cipher "never stores a key of its own". A stranger who unzips the artifact has no documented way to set one: the README mentions `CIPHER_CLOUD` exactly once (a transport timeout) and `docs/INSTALL.md` does not cover cloud setup at all. | README:420; `docs/INSTALL.md` |
| B3 | **A community-installed model can never be served.** ModelScope install registers a model UNCERTIFIED; certification has no route (`certify` appears nowhere in `src/server.mjs`) and no face surface (no `certif` in `src/ui/desktop`). The only path is `scripts/certify-tier.mjs`, whose defaults are this machine's paths (`C:/Users/Grey_/AppData/Local/covert-engine/token`, `E:/CipherHome/state/http-auth/operator.token`) and which swaps the tier into the live engine. | read this session |
| B4 | **The desktop app is source-only.** `desktop-app/CipherDesktop.csproj` builds a WinForms + WebView2 shell; the portable artifact ships no `CipherDesktop.exe`, so the artifact's "app window" is a browser window via `scripts/launch.ps1`. On this machine the build also needs `NUGET_PACKAGES=E:\nuget-packages` because the user NuGet junction is dangling. | `docs/publication/05-CIPHER-INSTALL-AND-IDENTITY.md`; artifact manifest |
| B5 | **Crash recovery is not active.** `scripts/register-tasks.ps1` has never been run; `\Cipher-Watchdog` is Disabled; only the AtLogOn `\Cipher` task exists. | task list, 10:4x |
| B6 | **A certification is not bound to an engine.** `recordCertification` writes no engine field; `cipher` (2026-11-17) and `cipher-omni` (2026-11-20) predate the r8 cutover (2026-12-22). | `evidence/model-certification-record-20261224.md` |
| B7 | **LIVE has never run from a microphone.** The listener, the ffmpeg DirectShow capture and the timings exist and are tested; the wake path is proven only through a file seam. | `evidence/portable-acceptance` n/a - see `GOAL_RESUME_20261224.md` |
| B8 | **Face drift has never been measured.** No `*drift*` file and no `references/` directory exist anywhere in the repository. | glob, this session |
| B9 | **Licence gate, two items.** The engine licence is recorded as a conflict (crate manifest MIT vs an older Apache-2.0 row with "n/a - not in this repo" as its source), and the artifact ships `libomp.dll` without the `LICENSE-LLVM-OpenMP` file the upstream build installs beside it. | `evidence/engine-licence-reading-20261224.md`, `evidence/libomp-licence-reading-20261224.md` |
| B10 | **The default model points at unverified terms.** `bootstrap.cmd` downloads a Heretic build of Gemma 4 E4B from Hugging Face; its metadata says apache-2.0 while linking the Gemma 4 licence, and the terms text was never read. Cipher redistributes nothing, but a public release points every user at it. | `research/RELEASE_ASSETS_20261224.md` |
| B11 | **Public-repo hygiene.** No `.github` at all (no CI, no issue templates); no `SECURITY.md`, `CONTRIBUTING.md` or changelog; the README test badge resolves to a section that says the run log is "in the planning repository" - a private workspace. Internal files sit at the root (`AGENT_NOTES.md`, `HANDOFF-2026-11-18.md`, `opencode.jsonc`, tracked `artifacts/d108-*`, `records/`). | root listing, this session |
| B12 | **Only two screenshots.** `docs/screenshots` holds `model-menu.png` and `model-menu-open-1440x900.png`; there is no terminal-client capture and no GIF. | glob, this session |

## 3. What a comparable product has that Cipher does not

MiniMax Code's surface is the fairest yardstick because it is the one the operator named; the
entries marked *unverified* are from my own knowledge of those products.

| Capability | Cipher today | MiniMax Code | Others (*unverified*) |
|---|---|---|---|
| Add a provider / paste a key in the app | no (B1, B2) | yes - custom providers, BYOK | opencode, Claude Code, Cursor: yes |
| MCP servers | **no** - nothing matching `mcp` in `src/` | yes | all three: yes |
| Diff review in the UI | no - git and patch exist as model tools (`src/workstation/v0/git.mjs`, `git-write.mjs`, `patch.mjs`) but nothing matching diff/patch/review in `src/ui/desktop` | yes | Cursor: yes; Claude Code: terminal diff |
| Rewind / checkpoints | **no** - `rewind` appears nowhere in the repository | not in the docs I read | Cursor: yes; Claude Code: recent versions |
| Self-update | no - nothing matching update/upgrade in `src/`; a zip user re-downloads | yes | all three: yes |
| CI on the public repo | no | n/a (closed) | typical |
| Cross-platform | Windows-only by construction - no `process.platform` / `win32` branch anywhere in `src/`, PowerShell and DirectShow throughout | Windows/macOS/Linux | all three: yes |
| Language-server diagnostics | no | not in the docs I read | Cursor: yes |
| Local model, governed, offline | **yes, and stronger than any of them** | no | opencode: partial; others: no |
| Receipts, approvals at most once, certified gate | **yes** | partial | no |

## 4. Choices that would have to change (owner decisions, not work items)

- **Keys.** "Drop your key in" means storing a key somewhere. Today the product's law is that it
  never stores one and reads it only from an environment variable. The options are (a) keep the law
  and ship a provider catalogue plus a documented one-line way to set the variable, or (b) allow a
  key to be held encrypted in the Cipher home with a paste field in the face. (b) is the competitor
  experience; (a) is the current identity.
- **Plugins have no network.** The plugin sandbox refuses `network.localhost` and any egress, so an
  MCP client cannot be a plugin as things stand. MCP means giving something network access.
- **Drift measurement** is still listed as "in scope, or drop the item".
- **The default model's terms** (B10) and the **engine licence** (B9) are his calls.

## 5. Suggested order, with rough sizes

**Release blockers (do these before posting anything):** B9 licence items (S, but needs his
decision), B10 model terms (S), B11 repo hygiene + public evidence (S-M), B12 screenshots and a
terminal GIF (S, needs the daemon up), B2 cloud setup documented (S).

**The three structural gaps (this is what "competitive" means):**
1. **Provider onboarding** (L): a provider catalogue (OpenAI, OpenRouter, Groq, Together, DeepSeek,
   Mistral, xAI, Fireworks, Cerebras, a local llama.cpp server) that a user enables by id, plus the
   key path from decision 4. Note that today a power user can already point an existing slot
   anywhere OpenAI-compatible via `CIPHER_CLOUD_<ID>_BASE_URL`; that is undocumented and mislabels
   the provider.
2. **Certification for community models** (M): a route and a face control that run the 4-probe
   battery on an installed model without operator-machine paths.
3. **Diff review + rewind** (M-L): show what the model changed before it is accepted, and let a
   turn be undone with its files.

**Then:** MCP (L, and it needs the plugin-network decision), self-update (M), CI (S), cross-platform
(M-L, probably a rewrite of the Windows-native layers), LSP (M).

**Already open, unrelated to release:** B4 desktop build, B5 crash recovery, B6 engine binding,
B7 LIVE run, B8 drift, the dead sidecar seats, the four unservable artifacts, the Qwen4 bridge and
the media stack.

## 6. What I would not claim

- That the product is "equivalent to MiniMax Code" - not until section 3's first three rows move.
- That a stranger can use cloud models today - they cannot without reading the source.
- That a stranger can use a ModelScope-installed model today - they cannot certify it.
- That the desktop app exists as a shipped binary - it does not.
