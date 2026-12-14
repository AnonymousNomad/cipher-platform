# Cipher Tool Bus Contract

**Status:** contract (V0 build follows) · **Owner:** `E:\pc-manager`
**Companion:** `docs/CIPHER_WORKSTATION_ARCHITECTURE.md`, `docs/CIPHER_CAPABILITY_REGISTRY.md`

The Tool Bus is the single seam through which Cipher causes effects. Every adapter speaks the
same envelope; the model reasons about *intents*, not platform quirks.

---

## 1. One envelope for every adapter

Defined in `CIPHER_WORKSTATION_ARCHITECTURE.md` §7. Restated:

```
{ ok, capability, adapter, result, authority, verification, receipt_id, error, timing_ms }
```

Adapters: `windows`, `wsl`, `browser`, `adb`, `engine`, `worker`, `core`.

The existing `invoke()` in `src/workstation/index.mjs:94` already produces
`{ok,name,result,authority}` (or `{ok:false,error,...}`). V0 **extends** this envelope
(adds `adapter`, `verification`, `receipt_id`, `timing_ms`) without breaking current callers
and tests (S2 suites must stay green).

---

## 2. Adapter contracts

### 2.1 Terminal (Windows + WSL)
```
terminal.execute({ argv: string[], cwd?: string, env?: {}, timeout_ms?: number, env_kind: "windows"|"wsl" })
→ result: { stdout, stderr, exit_code, duration_ms, truncated: boolean }
```
**Rules:**
- Commands are **argument vectors**, never interpolated shell strings (injection-safe).
- `argv[0]` is the program; the rest are literal args.
- Windows kind: spawn `argv[0]` directly (e.g. `powershell.exe -NoProfile -File x.ps1`).
- WSL kind: `wsl.exe -d Ubuntu-24.04 --exec <argv...>` (no shell interpolation).
- Bounded `timeout_ms` (default e.g. 120 000). Timeout ⇒ `error.code = "TIMEOUT"`, never a
  hanging tool call.
- Output capped (`truncated: true` when capped) — no unbounded buffering.
- WSL cold start is surfaced truthfully (`WSL_COLD_START`, `WSL_UNAVAILABLE`).

### 2.2 Filesystem
```
fs.read({ path }) → { content, bytes, sha256 }
fs.write({ path, content, mode?: "overwrite"|"append" }) → { path, bytes, sha256 }
fs.search({ root, query, mode: "name"|"content" }) → { matches[] }
fs.hash({ path }) → { sha256 }
```
All paths **contained** to approved roots (CipherHome, mounted projects). Escape ⇒
`PATH_ESCAPE`.

### 2.3 Git
```
git.status({ repo }) → { branch, head, dirty, changed[] }
git.diff({ repo, ref? }) → { diff }
git.log({ repo, n }) → { commits[] }
git.commit({ repo, message }) → { sha }        // class 1
git.push({ repo }) → { ok }                    // class 2 high authority
```

### 2.4 Process
```
process.inspect({ filter? }) → { processes[] }        // inspect only
process.start({ argv, cwd?, env_kind }) → { pid }     // class 1, owned
process.stop({ pid }) → { ok }                        // class 1, owned-only; class 2 if not owned
```

### 2.5 Build / Test
Build and test are **generic envelopes over the terminal adapter** — Cipher need not
understand compilers internally, only invoke/observe/reason/delegate/verify.
```
build.execute({ project, system, target?, timeout_ms? }) → { exit_code, stdout, stderr, artifact? }
test.execute({ project, command?, timeout_ms? }) → { exit_code, passed, failed, summary }
```
`system ∈ {cargo, npm, pnpm, tsc, python, gradle, cmake, msbuild, custom}` — resolved from the
project marker file; `custom` uses a repo-declared command.

### 2.6 Browser (governed)
```
browser.open/search/fetch/links/summarize_current  (existing caps, class 0/1)
```
**No uncontrolled automation.** Actions are explicit; a live-control adapter is hardened in V0
but never silently drives the browser.

### 2.7 ADB / Device
Existing 13 caps (`caps/adb.mjs`) — reused as-is.

### 2.8 Runtime / Models (Covert Engine)
```
engine.inspect() → { reachable, runtime_state, model, chat_ready, ... }
```
Via `src/engine/covert-client.mjs` **only**. Cipher never probes llama-server.

### 2.9 Worker broker
```
worker.delegate({ worker, packet }) → { result, patch? }   // returns DATA
worker.status({ id }) → { state }
```
A returned patch is not applied until Cipher runs it through Authority + Verification.

---

## 3. Invariants

1. **No silent fallback.** Unavailable capability ⇒ truthful error, never a hidden alternate backend.
2. **Inference ≠ permission.** A `worker.delegate` or `engine.inspect` success grants no effect rights.
3. **Every effect is Authority-gated** through `src/authority.mjs` (§ Authority Matrix).
4. **Every result is verifiable** — receipt or explicit absence of one.
5. **Argument vectors, not shell strings.**
6. **Bounded time and output.**
