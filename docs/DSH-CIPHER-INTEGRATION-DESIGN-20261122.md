# DSH ↔ CIPHER INTEGRATION DESIGN — "one system, two surfaces"
**Date:** 2026-11-22 · **Author:** glm-zcode · **Basis:** full read-only DSH research (2026-11-22, evidence-backed) · **Status:** DESIGN — operator review before implementation. UI *visual* design belongs to the DeepSeek lane per standing law; this doc owns the integration architecture.

## 0. The operator's frame (2026-11-22)
Cipher = local sovereign stuff (local models, the crew, the mesh). DSH = the big cloud models (DeepSeek under AMD token plan) that can't run locally. **Two apps, one system** — Cipher can hand work to DSH, DSH can reach back into Cipher. Merged codebase rejected deliberately: separation keeps each surface simple.

## 1. THE DURABLE-LAYER LAW (load-bearing, learned the hard way)
Everything ours lives in `C:\Users\Grey_\.dsh` — profile bundles, `cordis.patch.yml` (user patch layer: id-overrides, `insert:`, `inject`, `disabled`), `plugins/`, providers, sessions, credentials. **This layer survives app updates.** `E:\DEEPSEEK HARNESS\resources\app.asar` does NOT — electron-updater replaces it, and `desktop-runtime.json` pins versions. **The asar is never patched again** (the 2026-11-22 mixed-state saga is closed permanently by this law). BP's #13580 asar patch is explicitly temporary; durable fix = upstream 0.2.3+ (has the fix lineage) or a profile-level workaround.

## 2. HANDOFF — Cipher dispatches work to DSH (DS-41 lane)
Research found the ready-made pipe (verified from upstream docs + asar CLI surface):
- **Mode A (build target, v1): one-shot subprocess** — `dsh --profile headless --json --permission-mode <preset> --session-id <sticky> "<directive + context packet>"`. NDJSON events on stdout, answer on stdout, diagnostics on stderr. Mirrors the opencode-cli adapter 1:1 → **sticky-per-worker law preserved** via `--session-id`; context packet auto-attach unchanged; landing pings unchanged; audit unchanged. Worker identity: **DS-41** (DeepSeek via `amd-token-plan2` provider — already configured in `cordis.patch.yml` `llm-pi-ai` entry; keys resolve via `.dsh/.credentials.yaml` refs, never in patches).
- **Mode B (v2): persistent `dsh --profile sdk`** stdio JSON-RPC server — for long-lived lanes where per-dispatch cold-start matters. Same permission/audit envelope around it.
- Launcher profile addition (`launchers.json`): `dsh-headless` executable = `E:/DEEPSEEK HARNESS/resources/runtime/bin` shim (`dsh.cmd` → Electron-as-Node), argTemplate `["--profile","headless","--json","{prompt}"]` + sticky `--session-id` injection.
- **Read-only research phase until BP's repair lands and the operator confirms DSH is stable.**

## 3. BRIDGE — DSH reaches Cipher
Two paths; both are config-first because **DSH natively consumes MCP** (stdio + streamable-http, `dsh-mcp-manager`, per-entry timeouts; OAuth lands in 0.2.3):
- **Path 1 (recommended first): Cipher-as-MCP.** The Cipher MCP stdio server (5 tools, REVIEW-CONFIRMED, live-verified) mounts as a `dsh-mcp-manager` config entry in `cordis.patch.yml`: `- id: mcp, config: {servers: {cipher: {transport: 'stdio', command: node, args: [cipher-mcp.mjs], enabled: true}}}`. **Zero new code.** DSH workers gain cipher_ask/cipher_status/cipher_memory inside their native tool surface. This SUPERSEDES the parked dsh-cipher-bridge plugin (parked at `crew-mesh/dsh-bridge/parked-dsh-cipher-bridge`, kept as reference for the verified plugin contract).
- **Path 2 (later): suite plugin.** Revive/rebuild `dsh-nomadic-collaboration-suite` using the verified contract (`apply(ctx)` + `ctx.tools.register`) when we want deeper integration than tools: `ctx.events`, `ctx.commands`, `ctx.theme`, `ctx.layout`, `ctx.configForms` are all first-class services (research §2) — the plugin can own UX, not just tools.

## 4. OUR OWN UI — "make the DSH app ours"
Research-mapped options (evidence: thin Electron shell over loopback cordis server, `--host 127.0.0.1 --port 0`; `dsh web` serves the browser UI, default port 3080, token/cookie peer auth):
| Path | What | Risk | Recommendation |
|---|---|---|---|
| **Reskin** | `ctx.theme` service + UI bundle overlays (`ui-chat`, `ui-settings` ids in cordis.patch.yml) | LOW — survives updates, rebase-safe | **DO FIRST.** Nomadic identity (persona, theme, naming) on the stock shell |
| **Own shell** | New Electron/browser app (reuse the Cipher Desktop shell pattern) pointed at the same loopback DSH server with peer auth | MEDIUM — auth-fenced; upstream UI evolves fast | **Phase 2** after reskin proves the workflow; spec the auth + window shell, DeepSeek lane designs the UI |
| **Fork** | Full fork of dsh-desktop | HIGH — loses the fast release train | **NO** (matches operator's instinct: simpler to keep Cipher/DSH split) |

Sequencing law: reskin → own shell → never fork. Every step stays inside `.dsh` + our own new app code; nothing touches the asar.

## 5. VERSION STRATEGY
- Now: 0.2.2-rc.5 (BP-patched) — hold until 0.2.3 stable ships the #13580 fix upstream.
- At upgrade: re-verify plugins (bundle `engines` gates → `dsh plugin allow-version` exemptions if needed), re-probe MCP mount + handoff adapter, update `desktop-runtime.json` expectations (research §7).
- Upstream velocity is high (0.2.3-alpha.1/.2 within days: plugin market git sources, MCP OAuth, Timeline, SQLite sessions opt-in) — our layer is designed rebase-safe (§1).

## 6. ACCEPTANCE GATES (for whichever piece is built first)
1. Handoff adapter: dispatch → DS-41 answers in sticky DSH session → landing ping → context packet attached → audit line (same receipts as the big-pickle probe).
2. MCP mount: DSH session lists cipher tools; a live `cipher_ask` round-trip from inside DSH.
3. Reskin: theme/persona visible in the desktop app; survives `--from-default-profile` diff review; zero asar changes.
4. Own shell: pairs with the DSH server with NO pairing ritual (zero-pairing law); `OPEN THE DSH APP` honesty state like chat-live.
5. Every step: pc-manager suite green + RC manifest regenerated.

## 7. OPEN ITEMS FOR THE OPERATOR (vetoable recommendations, not blockers)
- DS-41 naming/persona for the DSH worker lane (topology law already designates DS-41 = DeepSeek via amd-token-plan2 — recommend reusing exactly that).
- Which UI lane order: reskin first (recommended) vs own shell first.
- Timing: nothing builds until BP's DSH repair is confirmed stable (operator word).
