---
name: playwright
description: Headless browser automation — use when Cipher must render a page in a real browser, capture a screenshot, assert on DOM content, or collect console/network errors.
---

# Playwright

**TOOL** — `playwright-core` **1.64.0-alpha-1789764292000** at `E:\nodejs\node-v26.4.0-win-x64\node_modules\@playwright\cli\node_modules\playwright-core` (verified: `node <core>\cli.js --version` → `Version 1.64.0-alpha-1789764292000`). The `@playwright/cli` wrapper **0.1.21** sits one level up at `E:\nodejs\node-v26.4.0-win-x64\node_modules\@playwright\cli\playwright-cli.js` (verified: `node <cli> --version` → `0.1.21`), with its own SOP at `E:\nodejs\node-v26.4.0-win-x64\node_modules\@playwright\cli\skills\playwright-cli\SKILL.md` and 11 reference files under `...\cli\skills\playwright-cli\references\`. **Nothing named `playwright` is on PATH** (`Get-Command playwright` → empty). The full `playwright` package (test runner) is present at `...\cli\node_modules\playwright` but is **not** the same as `playwright-core`; the test runner is not installed as a project dependency here.

**BROWSERS ARE NOT DOWNLOADED.** `C:\Users\Grey_\AppData\Local\ms-playwright\` contains only `b\`, `daemon\`, `cli-update-check.json` — no chromium, no chromium-headless-shell, no firefox, no webkit payload. `playwright-core\browsers.json` pins `chromium` revision 1246, `chromium-headless-shell` revision 1246, `firefox` 1549, `webkit` 2365 — none present.

**The usable browser is the machine's own Edge**: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, product version **155.0.4283.62** (verified). Two launch modes were run successfully against it:
- `chromium.launch({ channel: 'msedge', headless: true })` → launched, reported version `155.0.4283.62`, launch **1,209 ms**.
- `chromium.launch({ executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true })` → launched, same version; full navigate + evaluate + screenshot + console cycle measured **37.8 s cold / 17.7 s warm**.

**USE WHEN** — the claim to settle is "what does this page actually look like / actually do". Rendering, screenshotting, asserting on DOM, and capturing console + network errors require a real browser engine. Use it to verify a UI change, to prove a screenshot exists, or to check that a page has no console errors.

**DO NOT USE WHEN** — the operator wants to read the **current** Edge tab. The browser capability (`src/capabilities/browser.mjs`) reports `live_tab: false`, `reason_live_tab: 'NEEDS_CDP'` — reading a live tab needs a CDP/extension bridge that is **not** available. Use `fetchPage({url})` for static page text. Do not use Playwright to fetch a URL — use the `curl` skill or `fetchPage`; a browser is 100× the cost. Do not use it to screenshot the desktop — use `src/capabilities/ps/capture-screen.ps1`. Do not use it to download a browser: `npx playwright install` is a network download (Tier 3) and Edge already works. Do not use it to assert on a **server-side** response — assert on the HTTP response with `curl`, not on the rendered DOM. Do not use it to test on real hardware profiles or real user accounts — that is a session of the operator's, not a test fixture.

**INPUTS** — a **script file path** (`.mjs`) inside Cipher's scratchpad, a **URL** (http/https only), an **optional viewport**, and an **output path** for artifacts (screenshots, traces, JSON) inside Cipher's sandbox. Cipher must **not** accept inline code from the operator: the script is written by Cipher from a closed set of named operations, then executed.

**Useful reference material already on disk:** `E:\nodejs\node-v26.4.0-win-x64\node_modules\@playwright\cli\skills\playwright-cli\SKILL.md` is Microsoft's own Playwright CLI SOP, with 11 reference files beside it (`references/running-code.md`, `references/session-management.md`, `references/tracing.md`, `references/request-mocking.md`, `references/element-attributes.md`, `references/storage-state.md`, `references/video-recording.md`, `references/test-generation.md`, `references/playwright-tests.md`, `references/pr-attachments.md`). Read them before writing a non-trivial script — they document the `@playwright/cli` session model, which is a **different** interface from the `playwright-core` API this manual governs.

**SAFE COMMANDS / INTERFACE** — Playwright is a **Node API**, not a shell CLI. The only argv vectors are:

```
['node', 'E:\\nodejs\\node-v26.4.0-win-x64\\node.exe', '<scratchpad>\\probe.mjs']
['node', 'E:\\nodejs\\node-v26.4.0-win-x64\\node.exe', 'E:\\nodejs\\node-v26.4.0-win-x64\\node_modules\\@playwright\\cli\\playwright-cli.js', '--version']
['node', 'E:\\nodejs\\node-v26.4.0-win-x64\\node.exe', 'E:\\nodejs\\node-v26.4.0-win-x64\\node_modules\\@playwright\\cli\\node_modules\\playwright-core\\cli.js', '--version']
```

The script's only sanctioned browser surface:
```js
import { chromium } from 'file:///E:/nodejs/node-v26.4.0-win-x64/node_modules/@playwright/cli/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ channel: 'msedge', headless: true });   // OR executablePath: EDGE
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', m => logs.push(m.type() + ':' + m.text()));
page.on('pageerror', e => errors.push(String(e.message)));
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.screenshot({ path: outPng });
await browser.close();
```

Arguments Cipher MAY pass: `channel:'msedge'`, `executablePath:<edge>`, `headless:true`, `viewport`, `waitUntil`, `timeout`, `fullPage`, `path` for the screenshot.
Arguments Cipher MUST NOT pass or use: `npx playwright install` / `playwright install` (downloads browsers, network), `--browser=chromium` (defaults to the missing bundled build), `ignoreDefaultArgs` disabling `--no-sandbox` on Windows, `launchPersistentContext` pointing at the operator's **real** Edge profile (it locks the live profile and can corrupt it — use a fresh temp `userDataDir`), `page.route` mocking of `file://`, and `download`/`upload` to paths outside the sandbox.

**Four recipes Cipher actually runs** (each is a file in the scratchpad, each prints one JSON line):

1. **Render + screenshot** — launch `channel:'msedge'`, `newPage({viewport:{width:1280,height:800}})`, `goto(url,{waitUntil:'domcontentloaded',timeout:30000})`, `screenshot({path:<sandbox>/shot.png})`, emit `{ok, browser_version, url, title, screenshot_bytes}`. Use this when the claim is "the page renders".
2. **Console audit** — attach `page.on('console', m => logs.push(m.type()+':'+m.text()))` and `page.on('pageerror', e => errors.push(String(e.message)))` **before** `goto`, then emit `{ok, console:[...], page_errors:[...]}`. The listener must exist before navigation or early errors are lost.
3. **DOM assertion** — `await page.locator('<selector>').count()` and `await page.textContent('<selector>')`, then compare in Node and emit `{ok, count, text}` with the comparison result. Prefer `textContent` over `innerText` — `innerText` depends on layout and can be empty for hidden nodes.
4. **Network audit** — `page.on('requestfailed', r => failures.push(r.url()+' :: '+r.failure()?.errorText))` and `page.on('response', r => …)` before `goto`; emit the failed-URL list. A page that renders but has failed sub-resources is a real defect and this is the only way to see it.

**Local-first rule:** the target URL is normally Cipher's own server (`npm start` → `http://127.0.0.1:8741/`). Prefer the loopback address over `localhost` — on Windows `localhost` can resolve to IPv6 `::1` first and cost a connection timeout.

**OUTPUT** — the script's stdout must be **exactly one JSON document** (plus `console.log` from the page is captured, not printed). Evidence fields: `{ ok, ms, browser_version, url, title, console: [...], page_errors: [...], network_failures: [...], screenshot_path, screenshot_bytes, dom_text }`. **Trustworthy:** `browser_version` (must equal `155.0.4283.62`), `screenshot_bytes` (a non-zero PNG proves the render happened), `console`/`page_errors` entries (verbatim from the page), `title` and `dom_text` (from `evaluate`/`textContent`), `ok` only when the script's own assertions all passed. **Noise:** Playwright's banner text, the `Debugger listening on ws://…` line, `Exiting, please wait...`, and Edge's own stderr noise. A screenshot of size 0 or a missing file means the render did not happen.

**FAILURE MODES** —
- **Bundled browser missing** (the default path): stderr `browserType.launch: Executable doesn't exist at C:\Users\Grey_\AppData\Local\ms-playwright\chromium_headless_shell-1246\chrome-headless-shell-win64\chrome-headless-shell.exe` plus the box `Looks like Playwright was just installed or updated. Please run the following command to download new browsers: npx playwright install`. Exit is a thrown `Error`, not an exit code. **This is the expected failure when `channel`/`executablePath` is missing — it means the operator did NOT pick Edge, not that the machine is broken.**
- `Executable doesn't exist at …\msedge.exe` → Edge was moved or uninstalled; re-verify the path before retrying.
- `browserType.launch: Target page, context or browser has been closed` → Edge crashed at startup, often a GPU/driver conflict; retry headless with `--disable-gpu`.
- `page.goto: Timeout 30000ms exceeded` → the target never reached `domcontentloaded`; the site is slow, offline, or blocked. Distinguish from a crash: the browser object still exists.
- `net::ERR_NAME_NOT_RESOLVED` / `ERR_CONNECTION_REFUSED` → navigation failure, not a render failure.
- `Protocol error … Target.createTarget` → an Edge instance is already running under a different user-data dir; use a fresh temp dir.
- Node `ERR_MODULE_NOT_FOUND` on the playwright-core path → the global install moved; re-verify `E:\nodejs\node-v26.4.0-win-x64\node_modules\@playwright\cli\node_modules\playwright-core\index.mjs` exists.
- `page.screenshot: Target page, context or browser has been closed` → the page navigated away or the browser died between the action and the capture. Retry once; if it recurs, capture the console output — the browser is crashing, not the screenshot failing.
- `Timeout 30000ms exceeded. Call log: - navigating to "<url>"` → the URL never reached `domcontentloaded`. If the target is local, check the server is listening on the exact port first.
- A screenshot of 0 bytes, or no file at all, with exit 0 → the render produced nothing. Treat it as a failed render, not a successful capture.
- The script prints nothing but exits 0 → stdout was not captured, or the script threw before its final `console.log`. Always emit the JSON in a `finally` block so a partial failure still reports.
- `Browser closed` with no stderr → the script forgot `await browser.close()` and the process exited while Edge was still running; the orphan Edge process must be reaped (`taskkill` on the owned PID only) or the next run may fail to bind its profile.
- A run that hangs for minutes without output → an `await page.goto()` against a host that neither resolves nor refuses (a blackholed port). Always set an explicit `timeout` — the Playwright default of 30 s per action does not cover `waitForFunction` or a hung `evaluate`.

**Evidence discipline.** A Playwright run is evidence about the page, not about the machine. Never publish "the UI works" from a run that only proves `browser_version` — the version says which browser was used, not that anything rendered.

**Cost budget.** A launch-only probe is ~1.2 s; a full navigate + evaluate + screenshot + console cycle measured **37.8 s cold and 17.7 s warm** on this box. Budget 60 s for a single-probe script and keep the script count low — a "batch five checks into one browser session" rule is worth more than any micro-optimisation, because the browser launch and Edge's first-run profile setup dominate.

**DIAGNOSIS** — separate *engine* from *page*. A `launch` throw is an engine problem; a `goto` timeout is a page/network problem; a `pageerror` is the page's own JavaScript failing. Separate *missing browser* from *broken browser*: the exact `Executable doesn't exist at …ms-playwright\…` path means the bundled build is absent (expected) — an `msedge.exe` path in the same message means Edge itself is gone. Separate *render failure* from *assertion failure*: `ok:false` with a valid `screenshot_path` and `screenshot_bytes > 0` means the page rendered and the assertion failed (a real product bug); `ok:false` with `screenshot_path: null` means nothing rendered. Separate *console noise* from *console errors*: only `type === 'error'` and `pageerror` entries are defects; `log`/`info`/`warning` are the page talking to itself.

**DO NOT confuse this with the `browser` capability.** `src/capabilities/browser.mjs` can open, search, fetch and read pages **without** a browser (plain HTTP), and reports `live_tab:false, reason_live_tab:'NEEDS_CDP'`. Playwright is the tool that answers "does it *render*", not "what does the page *say*". For text, `fetchPage({url})` is cheaper and gives the same answer.

**VERIFICATION** — exit code 0 is **not** proof. Assert: (1) the JSON parsed and `browser_version` is present; (2) `screenshot_bytes > 0` and the PNG file exists on disk with a fresh mtime; (3) `page_errors` is empty **and** `console` contains no `error` entries when the claim is "no errors"; (4) `dom_text` actually contains the string the assertion was about — not merely that a selector resolved. A screenshot file is proof the render happened; a `dom_text` match is proof of behaviour; neither implies the other.

**ROLLBACK** — a Playwright run mutates nothing outside its sandbox: screenshots and traces are files Cipher wrote and can delete. Browser state is contained by a fresh temp `userDataDir` per run, so the operator's real Edge profile is never touched. **Cannot be rolled back:** if a script was pointed at the operator's live Edge profile (`launchPersistentContext` with a real `userDataDir`), Edge's open tabs, history and cookies in that profile are mutated by the run and are not restored by Playwright — this is why it is forbidden. A `playwright install` that was executed has already written into `ms-playwright\` and there is no uninstall; that is why it is Tier 3 and not run by default.

**AUTHORITY** —
- **TIER 0 OBSERVE** — `--version` probes; a **read-only** render of a local or already-public page that writes only into Cipher's scratchpad (navigate, screenshot, read DOM, read console). No state is changed outside the sandbox.
- **TIER 1 ADVISE** — proposing assertions, proposing which page to render, proposing a viewport, reporting "this page has these console errors". Cipher recommends; the operator decides.
- **TIER 2 REVERSIBLE CONTROL** — writing the screenshot/trace/JSON artifacts into Cipher's sandbox (delete = rollback); running a local page served by Cipher's own `npm start`; a script that only reads. Requires a grant.
- **TIER 3 PRIVILEGED/HIGH IMPACT** — navigating to a site that requires the operator's **live session** (persisted cookies, a logged-in profile), `npx playwright install` (network download of ~400 MB of browsers), `launchPersistentContext` on the real Edge profile, `download`/`upload` of files, `page.route` interception of authenticated traffic. Explicit approval every time, with the exact URL and profile path shown.
- **TIER 4 FORBIDDEN BY DEFAULT** — `playwright install` as a *silent prerequisite* (the registry treats a missing browser as MISSING, never a silent download), attaching to the operator's real browser profile, injecting scripts into pages the operator did not ask about, exfiltrating cookies/tokens/localStorage, and running Playwright to defeat a site's access controls. Blocked at the capability layer, not merely hidden from the operator.
