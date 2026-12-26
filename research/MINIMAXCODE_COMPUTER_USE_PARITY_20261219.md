# MiniMax Code Computer Use — how it is designed and invoked (research) and the Cipher parity design

**Date:** 2026-12-19 · **Owner directive:** 'research how MiniMax Code's Computer Use plugin works and how it's designed and invoked and how it works inside MiniMax Code, and we'll just model that exact same thing inside Cipher Platform.'

## 1. What MiniMax Code's Computer Use actually IS (read from the installed app, 2026-12-19)

**It is NOT a set of hand-written PowerShell scripts. It is a Rust native driver exposed as an MCP server.**

| Layer | Finding | Evidence |
|---|---|---|
| Engine | `@trycua/cua-driver` **0.47.9**, MIT, Rust-backed SDK + embedded Node host | app.asar.unpacked/node_modules/@trycua/cua-driver/package.json |
| Native | `cua_driver_sdk.dll` (Windows x64) + `cua_driver_node_runtime.node` (NAPI) | @trycua/cua-driver-win32-x64-msvc/ |
| Invocation | the driver's own index.js states: *'Agents should configure `cua-driver mcp` through their runtime's existing MCP client instead of importing a language MCP facade.'* | @trycua/cua-driver/dist/index.js |
| Host modes | `dist/index.js`, `dist/embedded.js`, `dist/electron.js`, `dist/daemon.js` - same-process, embedded, Electron host, and a temporary daemon | @trycua/cua-driver/dist/ |
| MCP server | the driver is shipped as an **MCP server**; MiniMax Code's agent reaches it through the runtime's MCP client | driver index.js + the MCP tooling the host exposes |

**The tool surface the agent sees** (from the host's own tool schemas): `computer_app_list`, `computer_app_launch`, `computer_app_state`, `computer_app_activate`, `computer_window_list`, `computer_window_set_frame`, `computer_desktop_state`, `computer_display_list`, `computer_click`, `computer_drag`, `computer_scroll`, `computer_type`, `computer_key`, `computer_set_value`, `computer_select_text`, `computer_secondary_action`, `computer_verify_state`, `computer_zoom`, `computer_batch`.

**The design ideas that matter (the parts Cipher does not have):**

1. **Window-scoped targeting.** Every action names `pid` + `window_ref` (a live handle like `w1`), never bare screen coordinates. Cipher's `computer_*` verbs are all raw desktop x/y.
2. **Accessibility element tokens.** `computer_app_state` returns an AX/UIA tree whose controls carry short live refs (`e12`). The agent targets a *named control*, not a pixel. Cipher has no element tree at all.
3. **`interactive_only` for dense windows** (Electron/web) so the walk returns actionable controls with inline child text instead of a truncated tree.
4. **`computer_zoom`** to enlarge a region of a window screenshot for small icons/text, with an explicit zoomed-pixel -> screenshot-pixel conversion rule.
5. **`computer_batch`** runs up to 40 ordered GUI steps in one call (click/type/key/scroll/drag/wait) and returns a fresh observation.
6. **Background delivery by default**, with foreground escalation only after a background refusal, and the agent must announce which app takes focus. Cipher's actions always act on the foreground surface.
7. **`computer_verify_state`** with typed predicates (window.exists, element.value_equals, ...) and an `unknown`/`unsatisfied` state that is never treated as success.
8. **Fresh-state discipline:** re-observe after any navigation or layout change; tokens and refs are live, not reusable identifiers.
9. **Human takeover:** when a page needs a person (sign-in, CAPTCHA), the host stops and asks the user, rather than bypassing.

**What MiniMax Code shows the operator** (read from its own Settings surface on screen): a **Computer Use** section alongside **Plugins**, **Skills**, **MCP**, **Agents**, **Hooks**. The operator's blue arrow cursor and the in-use indicator are drawn by the host process itself, in-process with the driver.

## 2. What Cipher has today (measured)

| Capability | Cipher today | MCode | Gap |
|---|---|---|---|
| Engine | PowerShell + Win32 P/Invoke per verb | Rust native driver + NAPI SDK | **Cipher is a re-implementation of the hard part** |
| Transport to the agent | Cipher's own capability bus | **MCP server + MCP client** | **Cipher has NO MCP client at all (gap A13)** - and MCode's Computer Use rides on exactly that |
| Targeting | raw desktop x/y | window-scoped `pid`+`window_ref`, AX element tokens | **OPEN - the big one** |
| Observation | desktop_state (whole screen), window_list, app_list | `computer_app_state` AX tree + `computer_zoom` | **OPEN** |
| Batching | `computer_batch` (steps) | `computer_batch` (40 steps + fresh observation) | PARTIAL |
| Verification | `computer_verify_state` (title poll) | typed predicates, unknown state | PARTIAL |
| In-use signal | separate PowerShell overlay host + cursor host | drawn in-process by the driver | **OVERLAY WORKS but is a separate process - fragile, and it only lives 2.6 s** |
| Approval | authority classes + pending ledger + receipts | host permission model | Cipher ahead, keep |

## 3. Measured findings from tonight (not opinions)

1. **The pink edge glow and the 'Cipher is using your computer' banner DO render on the operator's screen.** Proven by eye: evidence/flash-live/frame-00-1797688049625.png shows the magenta edge band on all four edges and the banner pill at the top centre. The overlay host (`computer-overlay.ps1`) draws the four edges, the 30 px glow falloff and the banner text via `UpdateLayeredWindow`.
2. **A first pixel scan said PINK=0 and was wrong** - the scan's colour window did not match the blended glow pixels. The image is the truth; the metric was the artefact. (Owner standing rule: never present a metric gain as progress when the picture did not change.)
3. **The overlay host runs but has `mainWindowHandle = 0`** - the WinForms form is created off-screen and only shown on a fresh signal; it is a separate process from the daemon, so it can miss the operator's attention.
4. **The overlay only lives 2.6 s after each signal.** During a multi-step cloud task with several approvals, the operator can miss it entirely - which is exactly the complaint that started this lane. MCode's indicator persists while the computer is in use.
5. **The cloud seam could not drive the desktop before tonight.** The seam's tool set (SERVICE_TOOLS) had no GUI verb at all; a cloud model could review and probe but not act. Fixed: `src/harness/computer-tools.mjs` (13 tools, own argument schemas), the `capability` binding in the harness, and the product bus bound to the cloud seam. Contracts: tests/cloud-computer-tools.test.mjs (4) + tests/cloud-computer-use-seam.test.mjs (2) = 6/6.
6. **The Authority gate held while a CLOUD model drove the machine.** The cloud Qwen4 mission opened real approval records for `computer_app_launch` (with the exact Edge path), `computer_app_activate`, `computer_key` and `computer_click`; unapproved calls never reached the bus. Receipt context: `tier: cloud`, `execution: remote`, `capability_class: write-process`, `policy_reason: EXPLICIT_APPROVAL`.
7. **The cloud Qwen4 really did drive the desktop**: after approval, Edge launched (12 processes) from a CLOUD model, with the receipt naming `executed_by: cloud`.

## 4. The parity design (the thing to build)

**Principle: copy MiniMax Code's shape, keep Cipher's authority.**

1. **Adopt the same engine**: `@trycua/cua-driver` as a dependency of Cipher Platform, run as an MCP server (`cua-driver mcp`), exactly as MiniMax Code does. MIT licence. It replaces Cipher's hand-written PowerShell GUI verbs with the maintained native driver.
2. **Build Cipher's missing MCP client** (gap A13). One client serves BOTH the computer use AND every other MCP server the owner later mounts - the same way MiniMax Code's runtime works. This is the single highest-leverage build in the whole comparison.
3. **Cipher's authority stays on top.** Every MCP-exposed computer tool is registered in Cipher's tool registry with the real capability class (`observe` for reads, `write-process` for actions), so the DEFAULT_POLICY_BY_CLASS matrix, the pending ledger, the receipts and the operator's approval all keep working unchanged. The MCP server is a *capability source*, not a bypass.
4. **Keep the pink identity.** The overlay and the neon purple cursor are Cipher's own theme (MCode's are blue). Draw them the way MCode draws its own - in-process, from the host that owns the desktop - and make the in-use indicator PERSIST for the whole action sequence, not 2.6 s.
5. **Model the tool surface on MCode's**: window-scoped actions, AX element tokens, zoom, batch with fresh observation, typed verify predicates.
6. **Then the rest of the comparison**, top to bottom, gap by gap (the live-measured table in audits/CIPHER_VS_MINIMAXCODE_GAP_20261219.md is the current baseline; it is already stale on Computer Use and subagents, which are now closed).

## 5. Open decision for the owner

- **Q1 (recommended):** adopt `@trycua/cua-driver` as Cipher's Computer Use engine via an MCP server + Cipher's own MCP client. Cost: one MIT dependency, one MCP client build, and a re-bind of the 13 computer verbs to the driver's tools. Benefit: MCode parity on targeting/observation/batching, and the MCP client is needed anyway.
- **Q2:** keep Cipher's PowerShell GUI verbs and add the MCode features to them (AX tree, window scoping, element tokens). Cost: months of P/Invoke work that duplicates a maintained Rust driver.
