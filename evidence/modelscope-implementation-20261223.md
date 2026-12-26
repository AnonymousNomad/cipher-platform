# ModelScope model browser and installer - implementation evidence (2026-12-23)

**Lane:** implement the LAST feature in `E:\pc-manager` per `plans/MODELSCOPE_INTEGRATION_20261223.md` and `research/MODELSCOPE_API_20261223.md`.
**Test-first:** boundary tests written and run before implementation. No git operations, no daemon start/stop, no model load, no real download, no npm dependency, no write under `E:\CipherHome`, no credential read. The full suite was not run.

## 1. What changed (file:line)

New modules:
- `E:\pc-manager\src\modelscope\client.mjs`
  - constants/traps: :28-32 (`MODELSCOPE_BASE_URL`, `MAX_PAGE_SIZE=50`, `SEARCH_RESULT_LIMIT=3000`, `REPO_FILES_TRUNCATION_LIMIT=3000`)
  - `detectTruncation` :36 (pure; count >= 3000 is incomplete)
  - `createNativeTransport` :62 (node:https/http, `agent:false`, up to 5 redirects, no credential)
  - `createModelScopeClient` :189: `search` :226 (params `search`, `filter.library=gguf`, `filter.task`, `filter.license`, `sort`, `page_number`, `page_size`; clamps 50; refuses `page*size > 3000` before a request; quota 403 -> `MODELSCOPE_QUOTA_LIMIT`), `model` :263, `files` :275 (parses `Data.Files`, flags truncation), `downloadUrl` :315 (quote_plus), `resolveUrl` :320, `linkedEtag` :326 (HEAD, `X-Linked-Etag` -> sha256), `downloadFile` :343
  - resumed download :343: reads `Content-Range` and never trusts the status code; accepts HTTP 200 with matching `Content-Range` (verified trap); a 200 without `Content-Range` restarts from 0; a stale partial larger than expected is discarded before any Range (past-EOF returns 200 + 0 bytes); `Content-Range`/`Content-Length`/size mismatches and HTML/JSON error bodies are refused.
- `E:\pc-manager\src\modelscope\compatibility.mjs` (pure, no I/O)
  - `RESIDENT_CEILING_BYTES` = 15 GiB :15; `ADMITTED_ARCHITECTURES` = gemma4, lfm3, lfm2, qwen2, qwen35, qwen4exp, deepseek2, inkling2_loop :16
  - `parseShardName` :36; `validateSplit` :48 (every 1..N present, no duplicates, one prefix; header `split.count` must equal N; header split>1 with a single file refused)
  - `evaluateCompatibility` :91: verdicts and precedence GATED -> NO PUBLISHER HASH -> INCOMPLETE SPLIT -> ARCHITECTURE NOT ADMITTED -> TOO LARGE -> FITS. `general.architecture` (header) overrides the `model_type:` tag hint; tag-only FITS is marked `provisional:true`; header-read with missing architecture is refused.
  - `groupQuants` :209 (single files, shard sets, skips `mmproj-`/`mtp-` sidecars, keeps incomplete sets), `findQuantGroup` :261, `rankCandidates` :279 (task match, licence, downloads, likes; marks one RECOMMENDED with reason).
- `E:\pc-manager\src\modelscope\install.mjs`
  - `resolveTargetDir` :35: E:/L: only, C: and all others -> `TARGET_DRIVE_FORBIDDEN`; default roots `E:\models`, `L:\models` :24; path containment check.
  - `listInstalledModels` :66 / `registerInstalledModel` :79 (atomic temp+rename index at `CIPHER_HOME/state/modelscope/installed.json`; refuses to overwrite a CERTIFIED entry)
  - `installedModelServability` :113: servable only with a matching CERTIFIED pin in `model-certifications.json`; otherwise `MODEL_UNCERTIFIED`; record always stored `UNCERTIFIED`, `servable:false`.
  - `readGgufHeader` :150: reads magic GGUF, version, KV count, `general.architecture`, `split.count`, skips scalar/string/array values (tokenizer arrays).
  - `installModel` :272: drive gate first (no client call before E:/L: accepted); public/gated check; truncated listing -> `LISTING_INCOMPLETE`; quant lookup; pre-download compatibility; free-space check (1 GiB reserve, injectable `statfs`); ranged download per file; size check; SHA-256 vs tree; `X-Linked-Etag` cross-check; mismatch/size errors delete the `.part` and name the file; header read then authoritative compatibility (architecture + split.count); only then rename parts into place and register UNCERTIFIED. Never loads or serves anything.
- `E:\pc-manager\src\modelscope\routes.mjs`
  - `MODELSCOPE_ROUTES` :15 (GET /api/modelscope/search, GET /api/modelscope/model, POST /api/modelscope/install; all `auth:'OPERATOR'`), `matchModelScopeRoute` :39, `MODELSCOPE_REFUSAL_STATUS` :45 + `modelscopeReplyFor` :77 (explicit HTTP status mapping, e.g. 400/403/404/409/422/429/502/503/507), `modelscopeRouteInternals` :86 (client/installer seam for tests), handlers :95-203. Every handler calls `requireOperator(req)`.
- `E:\pc-manager\src\ui\desktop\modelscope-panel.js` (new panel module, self-contained like `live-control.js`)
  - `verdictClass` :7, `formatBytesUi` :11, `createModelScopePanel` :20, self-boot guarded by `typeof document !== 'undefined'` :198. Search -> show quants -> explicit Install click; uses `/api/session` CSRF in `x-cipher-csrf`; reads: "registered UNCERTIFIED · servable: no — certification required".

Edits to existing files:
- `E:\pc-manager\src\server.mjs`: import :45; dispatch :1066-1078 (added after the assets3d route table, before SUBAGENTS). Uses `matchModelScopeRoute`, calls `handler({req,q})` for GET and `opBody(req)` for POST (operator + JSON body), replies through `modelscopeReplyFor`. Existing auth/CSRF middleware in `src/http-server.mjs` runs before `operatorApi` (cookie POST without `X-Cipher-CSRF` -> 403 `CSRF_REQUIRED`, guests are denied all non-chat routes), so the new routes inherit the same session and CSRF rules. File remains CRLF (verified: crlf=1822, lf_only=0).
- `E:\pc-manager\src\tui\commands.mjs`: import :16; command table :35; handler `async modelscope` :380-438 (`/modelscope <query>`, `/modelscope show <owner>/<repo>`, `/modelscope install <owner>/<repo> <quant> <E|L>`). Pure thin binding to the daemon routes; unchanged LF.
- `E:\pc-manager\src\ui\desktop\index.html`: `#modelscope-panel` card in the LOCAL right column :156-179; module script tag :227. Unchanged LF.
- `E:\pc-manager\tests\terminal-palette.test.mjs`: updated the hard-coded `/mo` prefix expectation to include `/modelscope` (new command; not a weakened check).

Not edited (per instruction): `src/ui/desktop/app.js`, `src/tui/main.mjs`, `src/tui/render.mjs`.

## 2. Tests added (all offline: no network, no daemon, no real download)

- `E:\pc-manager\tests\modelscope-client.test.mjs` (12 tests): search parsing/filters/page clamp/3000 quota/no-request, non-JSON + quota envelope, model detail, file tree + 3000-entry truncation, pure truncation detector, download/resolve URLs, `X-Linked-Etag`, resume against **HTTP 200 + Content-Range**, 200 without Content-Range restarts, stale oversized partial discarded before Range, HTML-200 refusal, Content-Range offset mismatch refusal.
- `E:\pc-manager\tests\modelscope-compatibility.test.mjs` (9 tests): allow-list + ceiling; FITS with header; header authoritative over tag hint (all 4 cases); TOO LARGE + exact-ceiling boundary; missing shard; header split.count mismatch + header expects split; NO PUBLISHER HASH; GATED variants; precedence; `groupQuants` single/split/sidecar/incomplete.
- `E:\pc-manager\tests\modelscope-install.test.mjs` (10 tests): GGUF header parser incl. array skipping + bad magic; C:/D:/Z:/empty drive refused with zero client calls; successful install verifies SHA-256 + X-Linked-Etag, parses header, registers UNCERTIFIED, `installedModelServability` -> `MODEL_UNCERTIFIED`, roster `admitTier` -> `UNKNOWN_TIER`, no certification pin written; tree SHA mismatch removes partial + names file + no registration; X-Linked-Etag mismatch refusal + partial deleted; incomplete split refused before any download; header split.count mismatch deletes staged parts; unadmitted architecture refused after header read; truncated listing refused; certified-entry protection + forged CERTIFIED cannot serve.
- `E:\pc-manager\tests\modelscope-routes-panel.test.mjs` (7 tests): route table method-exact + OPERATOR; all three handlers reject unauthenticated with 403 `OPERATOR_REQUIRED`; search handler verdicts + recommendation; model handler quants + verdict lines; install handler validation + single delegation with UNCERTIFIED/servable false; TUI `/modelscope` search/show/install/usage over the routes; panel module exports + index.html markup/script contract.

## 3. Fail-before / pass-after

Command (run from `E:\pc-manager`, Node v26.4.0):
`node --test --import ./tests/isolation.mjs tests/modelscope-client.test.mjs tests/modelscope-compatibility.test.mjs tests/modelscope-install.test.mjs tests/modelscope-routes-panel.test.mjs`

- **Fail-before** (unmodified code): 4 files, 0 pass, **4 fail**; every file failed loading `src/modelscope/*` (`ERR_MODULE_NOT_FOUND`). The terminal-palette regression also failed once after the command was added (hard-coded list) and was updated.
- **Pass-after** (implemented, after two test-fixture corrections: a nesting brace and a raw-body length): **40 tests, 40 pass, 0 fail**, duration 731.8 ms.

## 4. Targeted regression (cover `src/server.mjs` importers + TUI commands)

Command:
`node --test --import ./tests/isolation.mjs tests/identity-route.test.mjs tests/covert-status-route.test.mjs tests/route-refusal-status.test.mjs tests/subagent-routes-contract.test.mjs tests/http-method-guard-contract.test.mjs tests/http-same-device-bootstrap.test.mjs tests/http-silent-origins.test.mjs tests/cloud-operator-routes.test.mjs tests/tui-mode.test.mjs tests/terminal-palette.test.mjs`

- Result: **10 files, 66 tests, 66 pass, 0 fail**, duration 8,247 ms.
- `identity-route.test.mjs` constructs `createServer()` from `src/server.mjs`, so the modified server module loads and boots.

## 5. What is NOT verified

- No live ModelScope HTTP request was made in tests or experiments: search/detail/tree/Range/resolve behaviour is exercised only against the fake transport. Real endpoint responses (redirect behaviour on LFS GET, actual `X-Linked-Etag` on a full LFS download, header size) remain UNVERIFIED as in the research file.
- The new daemon routes were not exercised through a running HTTP server with a browser/cookie CSRF pair; handler auth is tested directly (`requireOperator`), and CSRF/session enforcement comes from the existing `http-server.mjs` path shared by every `/api` route. The server.mjs dispatch block itself is covered only by module loading + regression.
- The GGUF header parser is tested on synthetic headers (architecture, split.count, string/u32/array skipping), not on a real publisher GGUF header.
- The desktop panel is tested by module import + pure helpers + markup/script presence; it was not rendered in a browser, and no visual/owner acceptance was performed.
- Free-space check uses `fs.statfsSync` in production and an injected stub in tests; no real drive-space survey was run.
- The full test suite (`npm test`) was deliberately not run. No commit was made (parent verifies and commits).

## 6. app.js wiring

**Not required.** The panel is self-contained and self-boots from its own `<script type="module" src="/desktop/modelscope-panel.js"></script>` in `index.html:227`, following the `live-control.js` pattern; its markup lives at `index.html:156-179`. `app.js`, `tui/main.mjs` and `tui/render.mjs` were not touched.

If the parent wants `app.js` to own the lifecycle instead of the module self-boot, the exact wiring is:
1. In `src/ui/desktop/app.js`: add `import { createModelScopePanel } from './modelscope-panel.js';` and, once after the existing boot calls, `const modelScopePanel = createModelScopePanel({ document, fetch: fetch.bind(globalThis) }); await modelScopePanel.boot();` (or fire-and-forget `void modelScopePanel.boot();`).
2. In `src/ui/desktop/modelscope-panel.js`: remove the trailing `if (typeof document !== 'undefined') { ... }` self-boot block (:198-202) so it is not double-bound, and remove the script tag at `index.html:227`. The controller's `boot()` is idempotent via `state.bound` for listeners, but double-booting would still fetch `/api/session` twice; step 2 keeps it clean.

## 7. Decisions and assumptions recorded

- Verdict precedence chosen as GATED -> NO PUBLISHER HASH -> INCOMPLETE SPLIT -> ARCHITECTURE NOT ADMITTED -> TOO LARGE -> FITS (structural blockers before suitment before fit), with a test that gating outranks size/architecture and no-hash outranks split.
- Search route evaluates compatibility from available metadata only (gated + `model_type` tag hint), marking results `provisional:true` where the header has not been read; the header remains authoritative at install. Size/split/hash verdicts are computed from the file tree on the model route and in the installer.
- Install records live in `CIPHER_HOME/state/modelscope/installed.json` (not in the static roster and not in `model-certifications.json`). Serving is refused both by `installedModelServability` and by the roster's `admitTier` returning `UNKNOWN_TIER`.
- ModelScope routes use their own explicit refusal-to-status map (`modelscopeReplyFor`) so verdict strings with spaces map to meaningful HTTP statuses without editing `src/route-refusals.mjs` (owned elsewhere).
- Installer defaults: roots `E:\models` and `L:\models`, 1 GiB free-space reserve, directory `<root>\<owner>-<repo>-<quant>`, files placed by basename, original paths kept in the manifest.
