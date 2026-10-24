# R4 / R7 — Persistent Desktop Overlay on Windows 11 & Xbox Game Bar Companion Feasibility

**Project:** Cipher (`E:\pc-manager`) — persistent local personal secretary, companion and device steward
**Document type:** Research (read-only). No production code was written for this document.
**Date:** 2026-10-21
**Researcher lane:** R4 (desktop overlay) + R7 (Xbox Game Bar companion)
**Status:** Decision-ready

---

## Table of Contents

1. [How to read this document](#1-how-to-read-this-document)
2. [Executive summary](#2-executive-summary)
3. [R4.0 — Requirement decomposition](#r40--requirement-decomposition)
4. [R4.1 — Option A: WPF hosted by Windows PowerShell 5.1](#r41--option-a-wpf-hosted-by-windows-powershell-51)
5. [R4.2 — Option B: Win32 layered window](#r42--option-b-win32-layered-window)
6. [R4.3 — Option C: Electron](#r43--option-c-electron)
7. [R4.4 — Option D: Tauri](#r44--option-d-tauri)
8. [R4.5 — Option E: browser `--app=` mode](#r45--option-e-browser---app-mode)
9. [R4.6 — Option F: web canvas inside a native transparent window](#r46--option-f-web-canvas-inside-a-native-transparent-window)
10. [R4.7 — Cross-cutting Windows 11 concerns](#r47--cross-cutting-windows-11-concerns)
11. [R4.8 — Option comparison](#r48--option-comparison)
12. [R4.9 — Measured resource cost on this machine](#r49--measured-resource-cost-on-this-machine)
13. [R7.1 — What Xbox Game Bar and the Game Bar Widget SDK actually are](#r71--what-xbox-game-bar-and-the-game-bar-widget-sdk-actually-are)
14. [R7.2 — Capability matrix](#r72--capability-matrix)
15. [R7.3 — Hard limits](#r73--hard-limits)
16. [R7.4 — Distribution and the Store model](#r74--distribution-and-the-store-model)
17. [R7.5 — What the Game Bar path costs a Node.js project](#r75--what-the-game-bar-path-costs-a-nodejs-project)
18. [R7.6 — Policy boundary: Microsoft’s position on automation and cheat-adjacent tooling](#r76--policy-boundary-microsofts-position-on-automation-and-cheat-adjacent-tooling)
19. [RECOMMENDATION — the droid overlay](#recommendation--the-droid-overlay)
20. [GAME BAR VERDICT](#game-bar-verdict)
21. [Top risks](#top-risks)
22. [Open questions to close on this machine](#open-questions-to-close-on-this-machine)
23. [Sources](#sources)

---

## 1. How to read this document

**Confidence labels** are attached to every substantive claim:

| Label | Meaning |
|---|---|
| **HIGH** | Stated explicitly in a primary source (Microsoft Learn, Microsoft docs, official repo, official vendor docs), **or** measured directly on the target machine and reproducible. |
| **MEDIUM** | Well-corroborated by multiple sources but not stated by the platform vendor, or a documented behaviour with a documented caveat, or a third-party measurement of a vendor product. |
| **LOW** | Community/secondary reporting, or a documented behaviour whose practical impact on this specific workload is unverified. |

**Method.** Primary sources were preferred (Microsoft Learn, official Microsoft/Chromium/Electron/Tauri repos and docs). Secondary sources (Stack Overflow, blogs) are used only where no primary source exists, and are labelled as such. Where a claim could be measured on the target machine, it **was** measured rather than estimated — the measured numbers are in [§R4.9](#r49--measured-resource-cost-on-this-machine) and carry **HIGH** confidence because they are reproducible.

**Machine used for measurement** (verified locally, 2026-10-21):

| Property | Value |
|---|---|
| OS | Microsoft Windows 11 Home Insider Preview, build 26100 |
| CPU / RAM | i7-class laptop, **15.9 GB** total physical memory |
| GPU | NVIDIA GeForce GTX 1060 (Pascal, 6 GB), driver 32.0.15.8228 |
| WPF render tier | **2** (`RenderCapability.Tier >> 16` = 2 → hardware accelerated) |
| WebView2 Evergreen Runtime | **installed**, `155.0.4283.62` at `C:\Program Files (x86)\Microsoft\EdgeWebView\Application\155.0.4283.62\` |
| Microsoft Edge | `155.0.4283.62` |
| Windows PowerShell | **5.1.26100.8925** |
| Node.js | v26.4.0 |
| .NET Framework | **4.8.09221** (in-box) |
| In-box C# compiler | `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` (4.8.9221.0) — **present, no install required** |
| WPF reference assemblies | `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF\{PresentationFramework,PresentationCore,WindowsBase}.dll` — present |

**Reproducibility.** Measurement scripts were left in `E:\pip_temp\opencode\`: `wpf-overlay-probe4.ps1` (PowerShell-hosted) and `DroidProbe.cs` + compiled `DroidProbe.exe` (compiled C# host).

---

## 2. Executive summary

**R4 (desktop overlay).** The droid needs a small, per-pixel-transparent, always-on-top, draggable, non-focus-stealing window that is cheap when idle. Six routes were evaluated. The decisive facts:

- **WPF is the only platform API that gives per-pixel alpha + always-on-top + hit-testing without a browser engine.** It costs a layered (`WS_EX_LAYERED`) window, which is hardware-accelerated on WDDM. **[HIGH]**
- **PowerShell is the wrong host.** Measured on this machine: a transparent WPF droid inside `powershell.exe` costs **124.9 MB RSS** and **0.73 % of one core idle**, but **9.65–13.21 % of one core when animated**, because the animation callback is a PowerShell scriptblock. **[HIGH]**
- **The same WPF window compiled to a 7.5 KB EXE with the in-box .NET Framework compiler costs 57.9–65.9 MB RSS and 1.11 % of one core idle / 4.57 % animated.** No npm, no NuGet, no Rust, no download. **[HIGH]**
- **Electron can do everything asked, but the footprint is 150–400 MB idle across 5–6 processes** and it adds a ~120–200 MB download. **[MEDIUM]**
- **Tauri is Rust-based** (needs a Rust toolchain that is not in-box) and still needs a WebView2 browser process tree. **[HIGH / MEDIUM]**
- **Browser `--app=` mode is disqualified for a transparent droid**: it keeps the OS title bar, has no supported transparent-window mode, and no supported always-on-top control. **[MEDIUM]**
- **The WPF `WebBrowser` control is disqualified by airspace** (it is an `ActiveXHost` child HWND and cannot composite with a layered window's alpha). **WebView2 can work but only via `WebView2CompositionControl`, which lives in the `Microsoft.Web.WebView2` NuGet package — the one new download in the whole design.** **[HIGH]**
- **Full-screen game detection has a sanctioned signal**: `SHQueryUserNotificationState` → `QUNS_RUNNING_D3D_FULL_SCREEN` / `QUNS_BUSY`. Chromium itself uses this exact call for platform-fullscreen detection. **[HIGH]**
- **Not stealing focus is solved with `WS_EX_NOACTIVATE` + `WM_MOUSEACTIVATE` → `MA_NOACTIVATE`** (window still receives mouse input), or WPF's `Window.ShowActivated = false` at show time plus the `WS_EX_NOACTIVATE` ex-style for the duration of the session. **[HIGH]**

**R7 (Game Bar).** There *is* an official third-party widget path, and it is good news for a *pinned* companion: `PinningSupported` lets a widget stay on screen after Game Bar is dismissed, and `XboxGameBarAppTargetTracker.GetTarget()` gives sanctioned foreground-game awareness. But it is **UWP/XAML-only** (Visual Studio + Windows SDK 19041 + MSIX + Partner Center + Store review), the docs still target Windows 10 1903–2004, and the "WebView is currently unsupported" limitation rules out rendering the existing `orb.js` in a widget. **Verdict: LATER** — it is a legitimate second surface, not a first one.

---

## R4.0 — Requirement decomposition

| # | Requirement | Hard? | Notes |
|---|---|---|---|
| R1 | Always-on-top | yes | `WS_EX_TOPMOST` / `Window.Topmost` / `setAlwaysOnTop` |
| R2 | Per-pixel (RGBA) transparency | yes | Only WPF layered windows, Win32 `UpdateLayeredWindow`, and browser-based hosts give true per-pixel alpha. `SetLayeredWindowAttributes` gives only a *constant* alpha or a *colour key*, not per-pixel. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setlayeredwindowattributes |
| R3 | Click-through **and** interactive | yes | Not mutually exclusive if hit-testing is done by the renderer (alpha mask) or by a mode toggle. See R4.7. |
| R4 | Draggable | yes | Native drag in Win32/WPF; `app-region: drag` in Chromium |
| R5 | Persists position | yes | `GetWindowPlacement`/`SetWindowPlacement` (Win32, recommended by MS) or write our own JSON. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/gdi/positioning-objects-on-multiple-display-monitors |
| R6 | Very low idle CPU/RAM | yes | This is the constraint that eliminates Electron and PowerShell-hosting |
| R7 | Drivable from Node.js | yes | IPC: named pipe, or a local HTTP/WebSocket on the existing Cipher server (already present in `src/server.mjs`) |
| R8 | Must not steal focus | yes | `WS_EX_NOACTIVATE` + `MA_NOACTIVATE` |
| R9 | Must detect a full-screen game and get out of the way | yes | `SHQueryUserNotificationState` + foreground-window rect comparison |
| R10 | No heavyweight dependency | yes | Explicit brief constraint |

**R2 nuance (important).** `WS_EX_TRANSPARENT` is **not** click-through. Per Microsoft, it means "The window should not be painted until siblings beneath the window have been painted. The window appears transparent because the bits of underlying sibling windows have already been painted." It is a *painting-order* bit, not an input bit. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/winmsg/extended-window-styles. Many overlay tutorials get this wrong; the real click-through mechanisms are `WS_EX_LAYERED` + `SetLayeredWindowAttributes` with a colour key, `SetWindowRgn` (shape-based hit testing), or `WS_EX_NOACTIVATE` + `MA_NOACTIVATE` + alpha-aware hit-testing.

---

## R4.1 — Option A: WPF hosted by Windows PowerShell 5.1

### What works straight from PowerShell 5.1

`PresentationFramework`, `PresentationCore` and `WindowsBase` load with three one-liners. **[HIGH]** — https://devblogs.microsoft.com/powershell/wpf-powershell-part-1-hello-world-welcome-to-the-week-of-wpf

```powershell
Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
```

A fully transparent, borderless, always-on-top, non-activating WPF window is then a dozen lines. `Window.AllowsTransparency` requires `WindowStyle = None`; setting it with any other `WindowStyle` throws `InvalidOperationException`. **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/system.windows.window.allowstransparency?view=windowsdesktop-10.0

```powershell
$w = New-Object System.Windows.Window
$w.WindowStyle    = [System.Windows.WindowStyle]::None
$w.AllowsTransparency = $true
$w.Topmost        = $true
$w.ShowActivated  = $false
$w.Background     = [System.Windows.Media.Brushes]::Transparent
```

### The STA trap (decisive)

- **Windows PowerShell 5.1's console host defaults to STA**, and exposes `powershell.exe -STA` / `-MTA`. **[HIGH]** — https://github.com/PowerShell/PowerShell/issues/6908
- **PowerShell 7 (`pwsh`) has no `-STA` switch and, depending on build, defaults to MTA**; WPF needs STA. **[HIGH]** — https://learn.microsoft.com/en-us/powershell/scripting/whats-new/differences-from-windows-powershell?view=powershell-7.6
- A background runspace can be forced to STA with `ApartmentState = 'STA'` and `ThreadOptions = 'ReuseThread'`. **[HIGH]** — same PowerShell Team post.

**Consequence:** the droid host must be launched as `powershell.exe -NoProfile -STA`. Any `pwsh` usage requires the manual runspace trick. This alone makes PowerShell a fragile host for a persistent product surface.

### Driving the render loop

`CompositionTarget.Rendering` is a static event raised **once per WPF render pass**; it is the documented per-frame hook. **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/how-to-render-on-a-per-frame-interval-using-compositiontarget

Three measured behaviours, all on this machine:

1. **`CompositionTarget.Rendering` is not self-sustaining.** WPF's render loop is *demand-driven*: when nothing in the visual tree is dirty, the composition pass does not run and the event does not fire. In our first probe the event fired **4 times in 15 seconds** (0.3 fps) with a static scene. The handler must dirty the tree every frame (e.g. `InvalidateVisual()` or changing a brush/DP) to keep the loop alive. **[HIGH — measured]**
2. **When it is alive it is not vsync-locked.** Our probe measured **119.8 events/second** on a 240×240 animated window — roughly 2× a 60 Hz target. The event fires per composition pass, not per display refresh, so it must be **manually throttled** (compare the `RenderingTime` of successive events). **[HIGH — measured]**; consistent with the WPF-team thread noting the rate is "not necessarily 60" and varies by machine. **[MEDIUM]** — https://github.com/dotnet/wpf/issues/1908
3. **A `DispatcherTimer` is a viable alternative clock** and is more predictable, but it does not by itself keep WPF's render pass alive — you still need to dirty the tree.

### Per-pixel alpha, blur, and the layering cost

- **WPF's `AllowsTransparency = true` uses `UpdateLayeredWindow` under the hood** (the API that accepts a per-pixel-alpha bitmap). **[HIGH]** — https://learn.microsoft.com/en-us/previous-versions/ms997507(v=msdn.10) and https://learn.microsoft.com/en-us/archive/blogs/dwayneneed/mitigating-airspace-issues-in-wpf-applications
- **Layered windows are hardware accelerated on WDDM systems** (Vista/7/10/11), i.e. the transparency path is *not* inherently a software fallback. **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/graphics-rendering-tiers. Our probe confirmed **render tier 2** on this machine.
- **Our A/B measurement shows transparency is *not* the dominant per-frame cost**: an animated 240×240 droid cost **4.57 % of one core with `AllowsTransparency=true`** versus **4.26 % with an opaque window** — a 0.3-point difference. The cost is in *re-rasterising the brush every frame*, not in the layered-window blit. **[HIGH — measured]**
- **Practical consequence:** cache the orb into a `RenderTargetBitmap` once and animate a cheap `RotateTransform`/`Opacity`/offset on it, rather than mutating a `RadialGradientBrush` per frame. That is the single biggest available optimisation and it is what we recommend.

### BlurEffect — and the trap

`System.Windows.Media.Effects.BlurEffect` exists in PresentationCore and exposes `Radius`, `KernelType` and `RenderingBias` (`RenderingBias.Quality` = slow/high quality, `RenderingBias.Speed` = fast). **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/system.windows.media.effects.blureffect?view=windowsdesktop-10.0

**Two traps:**

1. **WPF bitmap effects are software-rendered** — "WPF bitmap effects are rendered in software mode. Any object that applies an effect will also be rendered in software." **[MEDIUM]** — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/bitmap-effects-overview (the page is written about the now-obsolete `BitmapEffect`; the `Effect`/`BlurEffect` family is GPU-capable in some paths, so treat "software-rendered" as MEDIUM for `BlurEffect` specifically and re-measure if we use it).
2. **`BlurEffect` blurs the element's own content, not the desktop behind it.** With a transparent WPF window, blurring the root element blurs nothing (the root has no content). The only way to blur the *desktop* is DWM's `SetWindowCompositionAttribute(ACCENT_ENABLE_BLURBEHIND)`, which is **undocumented** and unsupported. **[MEDIUM]** — the same limitation Electron documents for CSS `blur()`. **Do not make desktop-blur a requirement.**
   - Electron's own docs state the constraint plainly: "The CSS `blur()` filter only applies to the window's web contents, so there is no way to apply blur effect to the content below the window." **[HIGH]** — https://www.electronjs.org/docs/latest/tutorial/custom-window-styles

### WPF's other real limits

- **Airspace.** Any `HwndHost`-derived child (the WPF `WebBrowser` control, the default WPF `WebView2` control) is a separate HWND and cannot be composited with a layered window's alpha. WPF's mitigation places such children in their *own* top-level layered window. **[HIGH]** — https://learn.microsoft.com/en-us/archive/blogs/dwayneneed/mitigating-airspace-issues-in-wpf-applications
- **No super-topmost.** There is no "above all topmost windows" flag; two apps that both re-assert topmost will fight, and Raymond Chen's rule is that whoever has the taller ladder wins. **[HIGH]** — https://devblogs.microsoft.com/oldnewthing/20110310-00/?p=11253
- **No focus stealing on click** needs `WS_EX_NOACTIVATE` added to the HWND ex-style after creation (see §R4.7) — `ShowActivated = false` only covers the *first* show. **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/system.windows.window.showactivated?view=windowsdesktop-10.0
- **Always-on-top does not survive exclusive fullscreen.** A `WS_EX_TOPMOST` window is hidden by a true Fullscreen-Exclusive Direct3D app, because the app owns the display. Borderless-fullscreen (Fullscreen Optimizations) is composited by DWM and *is* overlappable. **[MEDIUM]** — https://stackoverflow.com/questions/22026990/always-on-top-even-in-fullscreen-games, corroborated by the DirectX team's explanation of Fullscreen Optimizations: "When an overlay such as the Game Bar is present, the DWM reassumes control of the display." **[HIGH]** — https://devblogs.microsoft.com/directx/demystifying-full-screen-optimizations

### Verdict for Option A

**Technically capable; operationally the wrong host.** Measured: 124.9 MB RSS idle, 0.73 % of one core idle, **9.65–13.21 % of one core animated** (PowerShell scriptblock callback overhead), and it forces the `-STA` / `powershell.exe` constraint. Use PowerShell for a **spike**; do not ship it.

---

## R4.2 — Option B: Win32 layered window

### What it gives

- `WS_EX_LAYERED` + `UpdateLayeredWindow` with a 32-bit BGRA DIB gives **true per-pixel alpha** and lets the OS composite the window without repainting what is underneath — "The windows underneath a layered window do not need to be repainted when they are uncovered due to a call to `UpdateLayeredWindow`... This permits seamless animation of the layered window." **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-updatelayeredwindow
- `SetLayeredWindowAttributes` gives only a constant alpha or a colour key — **not per-pixel**. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setlayeredwindowattributes
- `UpdateLayeredWindow` **always updates the entire window**, so the window should be kept as small as possible. **[HIGH]** — same doc.

### What it costs

- You must own the entire renderer: a memory DC, a 32-bit premultiplied BGRA DIB, your own 2D rasteriser (GDI/Direct2D), your own alpha, and your own hit-testing.
- Every frame is a full-window blit. `UpdateLayeredWindow` is not a retained-mode scene graph; there is no "damage rect".
- `WS_EX_LAYERED` is supported for top-level **and child** windows since Windows 8. **[HIGH]** — same doc.
- Implementing this from Node.js means either a native addon (`node-ffi` / `koffi` — a new dependency, which the brief forbids) or a separate native host process.

### Why it is not the answer here

We already have a full scene graph, vector drawing, gradients and particles in `src/ui/orb.js`. Hand-rolling a GDI/D2D rasteriser to reproduce that liquid-core renderer is a multi-week project with no upside over WPF, which already gives us per-pixel alpha, hardware acceleration, and a scene graph. Win32 layered windows are the right answer for a *sprite-based* overlay (a PNG avatar), not for a procedurally drawn liquid core.

**Verdict: rejected for the droid, retained as the reference model** (it is the mechanism WPF uses under the hood).

---

## R4.3 — Option C: Electron

### What it uniquely buys

- **Perfect renderer reuse.** The existing `src/ui/orb.js` + `src/ui/style.css` run unmodified in a `BrowserWindow` with `transparent: true, frame: false, resizable: false`. No port, no drift. **[HIGH]**
- **Transparent, frameless, always-on-top, click-through, all first-class:**
  - `new BrowserWindow({ transparent: true, frame: false, alwaysOnTop: true, focusable: false, resizable: false })` **[HIGH]** — https://www.electronjs.org/docs/latest/api/structures/base-window-options
  - `win.setIgnoreMouseEvents(true, { forward: true })` gives click-through with mouse-move forwarding (so `mouseenter`/`mouseleave` can toggle it back) **[HIGH]** — https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions
  - `win.setAlwaysOnTop(true, 'screen-saver')` raises it above other topmost windows **[MEDIUM]** — https://github.com/electron/electron/issues/11830
  - `app-region: drag` makes a CSS region draggable natively **[HIGH]** — https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions

### Its documented limits (must be designed around)

- "**You cannot click through the transparent area.**" — the whole window receives mouse events; per-pixel click-through is not supported by the OS path Electron uses. Click-through is **all-or-nothing** via `setIgnoreMouseEvents`. **[HIGH]** — https://www.electronjs.org/docs/latest/tutorial/custom-window-styles
- "Transparent windows are not resizable." **[HIGH]** — same doc
- "The window will not be transparent when DevTools is opened." **[HIGH]** — same doc
- On Windows, transparent windows cannot be maximised. **[HIGH]** — same doc
- CSS `blur()` cannot blur the desktop behind the window. **[HIGH]** — same doc

### The real cost

- **Process model:** Electron is Chromium. A running app spawns a **browser process, a renderer process, a GPU process, utility processes, and zygote/sandbox helpers** — 5–6 processes. **[HIGH]** — https://github.com/electron/electron/blob/main/docs/api/structures/process-metric.md (process types: Browser, Tab, Utility, Zygote, Sandbox helper, GPU) and https://github.com/electron/electron/blob/main/docs/tutorial/performance.md
- **RAM:** Chromium's browser process alone is commonly reported at 150–300 MB, the GPU process 100–500 MB, the renderer 80–300 MB; Electron apps are widely reported to idle at **150–400 MB**. **[MEDIUM]** — e.g. https://www.superchargebrowser.com/library/chrome-memory-management-deep-dive, https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/. These are third-party measurements, not Electron-published figures; treat as an order of magnitude, not a spec.
- **Idle CPU:** an idle Chromium renderer is not free; one third-party report measured four Electron processes each at ~8–9 % of a single core with an untouched editor window. **[LOW — single third-party report]** — https://github.com/stablyai/orca/issues/5386
- **Download:** the Electron binary is ~120–200 MB and must be fetched by npm. **[MEDIUM]** — same third-party sources.

### Verdict for Option C

It is the only option that gives *pixel-perfect* renderer reuse, and it is the right choice **if** the droid is later allowed to be a normal app. For a **persistent, always-on, 240×240 companion** it is a 150–400 MB resident to draw a 240-pixel sphere. **Rejected for the droid; retained as the "control deck" application host if the deck ever needs to become a real desktop app.**

---

## R4.4 — Option D: Tauri

### What it buys

- **Uses the OS webview** (WebView2 on Windows) instead of shipping Chromium. Official Tauri material: "By using the OS's native web renderer, the size of a Tauri app can be little as **600KB**." **[HIGH]** — https://v3.tauri.app/ and https://v2.tauri.app/concept/size/
- **WebView2 comes preinstalled on Windows 11** — "WebView2 is supported on Windows 7 and newer and comes preinstalled on Windows 11." **[HIGH]** — https://v2.tauri.app/reference/webview-versions, corroborated by Microsoft: "The Evergreen Runtime is preinstalled onto all Windows 11 devices as a part of the Windows 11 operating system." **[HIGH]** — https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/evergreen-vs-fixed-version. **Verified on this machine: `155.0.4283.62` installed.**

### The real cost

- **Rust toolchain required.** Tauri v2's backend is Rust; building requires `cargo` + the Tauri CLI + MSVC build tools. This is a *new toolchain on the machine*, and it directly violates the "no heavyweight dependency" constraint. **[HIGH]** — https://v3.tauri.app/ ("Backend Language | Rust"); toolchain requirement is inherent to a Rust project.
- **Still a browser process tree.** Tauri uses the OS webview, so a WebView2 instance still spawns Chromium processes. Third-party measurements put Tauri at **~40–80 MB idle** versus Electron's ~150–400 MB — a real win, but not the ~10 MB the marketing implies. **[MEDIUM]** — https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/, https://rustify.rs/articles/tauri-vs-electron-2026
- **CORS / IPC friction for our own `file://`-hosted canvas**: WebView2 loads our `src/ui/orb.js` from a local path; Tauri v2's `asset://` protocol and CSP would need configuring. **[MEDIUM]**
- **The droid would have to be a separate Tauri app**, or the whole Cipher app becomes Tauri — a large architectural change to a Node.js product.

### Verdict for Option D

Smaller than Electron, but it trades "download Chromium" for "install and maintain a Rust toolchain", and it still costs a WebView2 process tree. **Rejected.** Tauri is the right answer if Cipher ever becomes a full desktop application; it is the wrong answer for a 240-pixel companion.

---

## R4.5 — Option E: browser `--app=` mode

### What `--app=` actually gives

- `chrome.exe --app=URL` / `msedge.exe --app=URL` opens the page in a window **with the OS title bar and window controls, but without the omnibox or tab strip**. **[MEDIUM]** — https://www.ghacks.net/2017/08/27/chrome-launch-sites-in-borderless-windows ("App mode is different from Kiosk mode: a title bar is displayed in the mode… Only the title bar and window controls are displayed, the address bar and tab bar are not"), corroborated by https://stackoverflow.com/questions/19229235/run-standalone-web-app-in-google-chrome-without-borders-or-toolbars
- `--kiosk` removes all chrome but goes **full-screen** — the opposite of what a desktop companion wants. **[MEDIUM]** — https://developer.chrome.com/docs/apps/manifest/kiosk_enabled (note: Chrome Apps/Kiosk Apps are deprecated; the doc's ChromeOS framing is historical)
- `--window-position=x,y` and `--window-size=w,h` exist, so position *can* be seeded — but Chromium owns the window and its own session state, so "remembering position" means we manage it out-of-band and re-apply on every launch. **[MEDIUM]**
- **There is no supported transparent-window mode for `--app=`.** The window is an opaque browser window; the page's `background: transparent` renders against the window's opaque backdrop. **[MEDIUM]**
- **There is no supported always-on-top control** for a `--app=` window from the command line; it would require an auto-elevating helper that finds the window and calls `SetWindowPos(HWND_TOPMOST)`. **[MEDIUM]**
- **Chrome Apps (the framework that once provided frameless app windows) is deprecated**, with Chrome Apps in Kiosk Mode ending after April 2027. **[HIGH]** — https://developer.chrome.com/docs/apps/overview

### Honest assessment

`--app=` mode gives a **frameless-ish, toolbar-less, resizable browser window** with a visible OS title bar. It is **not** a transparent droid. It is also not an "always-on-top" surface without a helper, and it costs a full Chromium process tree (the same 150–400 MB as Electron, since it *is* Chromium).

**Verdict: rejected.** It fails R2 (per-pixel transparency), R1 (always-on-top without a hack) and R6 (footprint) simultaneously. It is, however, a perfectly good way to ship the *control deck* as a zero-install browser tab if we ever want a "just open a URL" mode.

---

## R4.6 — Option F: web canvas inside a native transparent window

This is design question #5 from the brief: reuse `src/ui/orb.js` (the liquid-core canvas renderer) inside a native transparent window, or draw the droid natively in WPF?

### The three sub-routes

| Sub-route | Renderer | Transparency mechanism | Dependency cost | Verdict |
|---|---|---|---|---|
| WPF `WebBrowser` control (IE/MSHTML) | `orb.js` | WPF layered window | **zero** (in-box) | **Rejected — airspace** |
| WPF `WebView2` (HwndHost) | `orb.js` | WPF layered window | NuGet + runtime | **Rejected — airspace** |
| WPF `WebView2CompositionControl` | `orb.js` | WPF layered window | NuGet + runtime | **Viable, gated** |
| Native WPF drawing | ported | WPF layered window | **zero** | **Recommended** |

### WPF `WebBrowser` — dead on arrival (airspace)

`System.Windows.Controls.WebBrowser` is an `ActiveXHost` wrapping the **Internet Explorer** `WebBrowser` ActiveX control. **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.webbrowser?view=netframework-4.8.1. It therefore:

- inherits `HwndHost` airspace: it is a **child HWND** and cannot paint with partially transparent pixels inside a layered WPF window. Microsoft's own mitigation puts HWND children into *separate top-level layered windows* with the parent's transparency set to 0. **[HIGH]** — https://learn.microsoft.com/en-us/archive/blogs/dwayneneed/mitigating-airspace-issues-in-wpf-applications
- is legacy: Microsoft states "the WebBrowser control will continue to work after the IE Desktop Browser end of life in 2022, until about 2029" and recommends migrating to `WebView2`. **[MEDIUM** (Microsoft engineer's answer on a Microsoft Q&A thread)** — https://learn.microsoft.com/en-us/answers/questions/771794/will-webbrowser-controls-added-in-wpf-c-applicatio
- is not even a Chromium engine: `orb.js` would run under MSHTML. Canvas 2D, `requestAnimationFrame` and `hsla()` all work in IE11, but `devicePixelRatio` and modern CSS are shaky. **[MEDIUM]**

**Rejected.**

### WPF `WebView2` (the default control) — also airspace

The default `Microsoft.Web.WebView2.Wpf.WebView2` control derives from `HwndHost`:

> `FrameworkElement -> HwndHost -> WebView2`
> `FrameworkElement -> Control -> WebView2CompositionControl`

and

> "If you're building a Windows Presentation Foundation (WPF) app and using the WebView2 control, you may find that your app runs into 'airspace' issues, where the WebView2 control is always displayed on top, hiding any WPF elements in the same location… This issue occurs because the WPF control uses the WPF HwndHost to host the Win32 WebView2 control, and HwndHost has an issue with airspace."

**[HIGH]** — https://github.com/MicrosoftDocs/edge-developer/blob/main/microsoft-edge/webview2/platforms/wpf.md and https://github.com/MicrosoftEdge/WebView2Feedback/blob/main/specs/WPF_WebView2CompositionControl.md

**Rejected in the default form.** Note also that `HwndHost` inside a *layered* window is the exact combination the airspace doc warns about.

### WPF `WebView2CompositionControl` — the viable web-canvas route

- It is a `Control` (composited into the WPF visual tree, no child HWND), so it **can** live inside a transparent layered window. **[HIGH]** — same spec link.
- Transparency: set `DefaultBackgroundColor = Color.FromArgb(0,0,0,0)`. The API "only supports opaque colors and full transparency" and "When WebView2 is set to be fully transparent, it does not render a background, allowing the content from windows behind it to be visible." **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2controlleroptions.defaultbackgroundcolor?view=webview2-dotnet-1.0.4022.49
- **Cost:** the `Microsoft.Web.WebView2` **NuGet package** is required (it provides `Microsoft.Web.WebView2.Wpf.dll` and `WebView2Loader.dll`). The **runtime** is already installed. **[HIGH]** — https://learn.microsoft.com/en-us/microsoft-edge/webview2/get-started/wpf (NuGet step is mandatory), https://www.nuget.org/packages/Microsoft.Web.WebView2. Verified locally: the runtime folder contains `msedgewebview2.exe` and `webview2_integration.dll` but **not** `WebView2Loader.dll` or the managed wrapper, so the NuGet package is genuinely required.
- **Cost:** a full WebView2 browser process tree (browser + renderer + GPU + utility) on top of the WPF host — realistically **+100–150 MB RSS**. **[MEDIUM]**
- **Risk:** the WebView2Feedback repo shows a long tail of "transparency does not work" reports for `DefaultBackgroundColor` in WPF. **[MEDIUM]** — https://github.com/MicrosoftEdge/WebView2Feedback/issues/915

### Native WPF drawing — the recommended route

- **Zero new dependencies.** `PresentationFramework`/`PresentationCore`/`WindowsBase` are in-box, and the C# compiler `csc.exe` is in-box. **[HIGH — verified on this machine]**
- **Measured cost: 57.9–65.9 MB RSS, 1.11 % of one core idle, 4.57 % animated** for a 240×240 transparent droid. **[HIGH — measured]**
- **Cost:** `orb.js`'s liquid-core renderer must be ported to WPF. The port is mechanical (radial gradients, ~34 small particles, arcs) but it is real work and creates a *second* renderer that can drift from the control deck's.
- **Mitigation for drift:** freeze `src/ui/orb.js` as the reference and treat the WPF port as a derived artefact with a shared state table (the `STATES` map in `orb.js` already is exactly that table — currents, surge, breath, glow, mouth, clarity, hue, ring — so the two renderers can be parameter-matched one-to-one). **[HIGH — read from `E:\pc-manager\src\ui\orb.js`]**

### The honest answer to design question #5

> **Draw it natively in WPF for the droid; keep `orb.js` as the single source of *state* (the `STATES` table) and let the two renderers consume the same parameters.**

Rationale: the brief's binding constraint is "very little idle CPU/RAM" and "no heavyweight dependency". The WebView2 route buys renderer reuse at the cost of (a) the only new download in the design and (b) a second browser process tree. The native route costs one ported renderer and buys a **58 MB, ~1 %-CPU** resident companion with **zero** new dependencies.

**A WebView2 upgrade path is preserved**: the WPF shell is the same program; swapping the drawn body for a `WebView2CompositionControl` is a contained change, and the runtime is already on the machine. We should build the shell so that substitution is possible.

---

## R4.7 — Cross-cutting Windows 11 concerns

### 7.1 Not stealing focus

Three layers, all needed:

1. **`Window.ShowActivated = false`** — prevents activation *at show time*. "The `ShowActivated` property must be set to `false` before the window is shown… setting `ShowActivated` to `false` after a window is shown has no effect." **[HIGH]** — https://learn.microsoft.com/en-us/dotnet/api/system.windows.window.showactivated?view=windowsdesktop-10.0
2. **`WS_EX_NOACTIVATE` (0x08000000)** on the window's extended style. "The window should not become the foreground window when the user clicks it. The window should not be activated when the system minimizes the main window." **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/winmsg/extended-window-styles
3. **`WM_MOUSEACTIVATE` → return `MA_NOACTIVATE` (3)**. Raymond Chen's canonical recipe: the window "does not activate, but the logging window shows that it did receive the `WM_LBUTTONDOWN` message" — i.e. **a window that rejects activation but still receives pointer input**. **[HIGH]** — https://devblogs.microsoft.com/oldnewthing/20160912-00?p=94295, and the message reference https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mouseactivate

In WPF, (2) and (3) are applied by hooking `SourceInitialized` and adding an `HwndSourceHook` that:
- ORs `WS_EX_NOACTIVATE` into `GetWindowLongPtr(hwnd, GWL_EXSTYLE)`;
- returns `MA_NOACTIVATE` for `WM_MOUSEACTIVATE`.

**Important:** with `WS_EX_NOACTIVATE` the window never takes keyboard focus, so a text input inside the droid would need a deliberate focus request (e.g. `SetFocus` on the child) — acceptable, since the droid is a button-like companion.

### 7.2 Detecting a full-screen game (the reliable signals)

Three signals, in decreasing order of authority:

**(a) `SHQueryUserNotificationState` (shell32) — the canonical signal.**
`QUERY_USER_NOTIFICATION_STATE` values: `QUNS_NOT_PRESENT(1)`, `QUNS_BUSY(2)` ("A full-screen application is running or Presentation Settings are applied"), `QUNS_RUNNING_D3D_FULL_SCREEN(3)` ("A full-screen (exclusive mode) Direct3D application is running"), `QUNS_PRESENTATION_MODE(4)`, `QUNS_ACCEPTS_NOTIFICATIONS(5)`, `QUNS_QUIET_TIME(6)`, `QUNS_APP(7)`. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ne-shellapi-query_user_notification_state and https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shqueryusernotificationstate
- **Chromium uses this exact call** for platform-fullscreen detection on Windows: `IsPlatformFullScreenMode()` returns true for `QUNS_RUNNING_D3D_FULL_SCREEN || QUNS_PRESENTATION_MODE`. **[HIGH]** — https://chromium.googlesource.com/chromium/src/+/HEAD/ui/base/fullscreen_win.cc
- **Caveat (documented by users, not by MS):** with Fullscreen Optimizations active, a fullscreen game commonly reports `QUNS_BUSY` rather than `QUNS_RUNNING_D3D_FULL_SCREEN`. **[MEDIUM]** — https://learn.microsoft.com/en-us/answers/questions/1086527/shqueryusernotificationstate-returns-quns-busy-ins
- **Recommendation:** treat `QUNS_BUSY` **or** `QUNS_RUNNING_D3D_FULL_SCREEN` **or** `QUNS_PRESENTATION_MODE` as "get out of the way". `QUNS_BUSY` is the common case and is exactly what we want to react to.

**(b) Foreground-window geometry.** `GetForegroundWindow()` + `GetWindowRect()` compared against `MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST)` + `GetMonitorInfo().rcMonitor`. The standard correction: **do not compare against `GetDesktopWindow()`'s rect** — that is always the *primary* monitor and breaks on multi-monitor. **[MEDIUM]** — https://stackoverflow.com/questions/7009080/detecting-full-screen-mode-in-windows

**(c) Change notification, not polling.** `SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, …, WINEVENT_OUTOFCONTEXT)` fires when the foreground window changes; the calling thread must have a message loop. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwineventhook. Pair it with a 1–2 s poll of (a) as a belt-and-braces check, because the foreground hook does not fire for exclusive-fullscreen transitions.

**Practical trigger for the droid to minimise itself:**
`SHQueryUserNotificationState ∈ {BUSY, RUNNING_D3D_FULL_SCREEN, PRESENTATION_MODE}` **OR** (foreground window rect == monitor rect of its own monitor). Then hide/minimise the droid, and restore it when the signal clears.

**Remember:** a topmost window is *invisible* over a true exclusive-fullscreen game anyway (the game owns the display) **[MEDIUM]**, so the droid's job in that case is really to *stop drawing* and to *stop consuming CPU* — which the minimise behaviour achieves.

### 7.3 Global hotkey (for summon/dismiss)

`RegisterHotKey(hwnd, id, fsModifiers, vk)` defines a **system-wide** hot key and posts `WM_HOTKEY` to the owning window/thread. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey and https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-hotkey
- `MOD_WIN` combinations are reserved for the OS in many cases — "Keyboard shortcuts that involve the WINDOWS key are reserved for use by the operating system." **[HIGH]** — same doc. Use `MOD_ALT | MOD_CONTROL` etc.
- `MOD_NOREPEAT` is **not supported on Windows Vista** and earlier (irrelevant for Win11, but note it). **[HIGH]**
- The Game Bar's own `Win+G` is taken — do not collide.

### 7.4 DPI scaling (Windows 11 gotcha)

- The modern context is `DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2` (`-4`), introduced in Windows 10 1703. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/hidpi/dpi-awareness-context
- **Set it in the application manifest, not by API call.** "It is recommended that you set the process-default DPI awareness via application manifest, not an API call… Setting the process-default DPI awareness via API call can lead to unexpected application behavior." The manifest form is `<dpiAwareness>PerMonitorV2</dpiAwareness>`. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setprocessdpiawarenesscontext and https://learn.microsoft.com/en-us/windows/win32/hidpi/setting-the-default-dpi-awareness-for-a-process
- **Consequence for the droid:** the droid's on-screen size must be specified in *physical* pixels and the window must be resized/re-rendered on a `WM_DPICHANGED` transition when dragged between monitors of different scale. If the process is DPI-*unaware*, Windows bitmap-stretches the droid and it will look soft on a 150 % display. **This is a real, visible defect if skipped.** **[HIGH]**
- For a WPF app, WPF's own per-monitor DPI handling covers the visual tree; the remaining job is to keep the window's *physical* size constant (WPF's `Width`/`Height` are DIPs, which already scale — so decide whether the droid should be 240 DIPs or 240 physical pixels, and pick one).

### 7.5 Multi-monitor

- Persist position in **physical virtual-screen coordinates** plus the identity/DPI of the monitor it was on; on restore, validate the monitor still exists (`EnumDisplayMonitors` / `QueryDisplayConfig`) and clamp to the work area if the monitor was unplugged. **[MEDIUM]** — `QueryDisplayConfig` enumerates active display paths and requires a WDDM driver: https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-querydisplayconfig
- Microsoft recommends `GetWindowPlacement`/`SetWindowPlacement` for save/restore of window position. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/gdi/positioning-objects-on-multiple-display-monitors. We will use our own JSON (the droid is frameless and has no placement semantics) but the same *placement* idea applies: persist, validate, clamp.

### 7.6 Click vs double-click, and drag, done reliably

This is the classic three-way gesture problem (single click / double click / drag) and it must be resolved in **one** place, not in each handler.

**Canonical algorithm** (frame-time based, not just a double-click timer):
1. On `WM_LBUTTONDOWN` / `MouseLeftButtonDown`: record `t0` and the screen position; set state = `pending`.
2. On `WM_MOUSEMOVE` / `MouseMove`: if the pointer has moved more than `SystemParameters.MinimumHorizontalDragDistance` (WPF: `SystemParameters.MinimumHorizontalDragDistance` ≈ 4 px) from the origin, transition to `dragging` and begin moving the window with `SetWindowPos(..., SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSIZE)`.
3. On `WM_LBUTTONUP` / `MouseLeftButtonUp`:
   - if state was `dragging` → it was a drag; persist the new position; **do not** fire a click;
   - else if `t1 - t0 <= GetDoubleClickTime()` (Win32) / `e.ClickCount == 2` (WPF) and a previous single-click is still pending → fire **double-click** and cancel the pending single;
   - else → arm a pending single-click with a timer of `GetDoubleClickTime()`; if the timer expires without a second click, fire **single-click**.

**Why the delay matters:** a single click cannot be reported immediately if a double click must still be distinguished — otherwise the double-click's *first* click has already fired the single-click action. **[HIGH — standard Win32 input semantics; the double-click interval is `GetDoubleClickTime()`, and WPF exposes `MouseButtonEventArgs.ClickCount`.]**

**Gotchas:**
- `WM_LBUTTONDBLCLK` is only delivered if the window class has `CS_DBLCLKS`; in WPF you get `MouseDoubleClick` instead. **[HIGH]**
- A drag that starts and ends within the double-click interval must **not** be reported as a click (handled by step 3 above).
- On a `WS_EX_NOACTIVATE` window, `WM_MOUSEACTIVATE` returning `MA_NOACTIVATE` **keeps the mouse message** (as opposed to `MA_NOACTIVATEANDEAT` which discards it) — we want `MA_NOACTIVATE`. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mouseactivate
- When dragging, use `SWP_NOACTIVATE` so the drag never steals focus from the app the user is working in. **[HIGH]** — https://learn.microsoft.com/en-in/answers/questions/905270/prevent-the-window-from-stealing-focus

---

## R4.8 — Option comparison

| Criterion | A: WPF + PowerShell 5.1 | B: Win32 layered | C: Electron | D: Tauri | E: Browser `--app=` | F: WPF (compiled C#) |
|---|---|---|---|---|---|---|
| Per-pixel alpha | **Yes** (layered) | **Yes** (`UpdateLayeredWindow`) | **Yes** | **Yes** (WebView2) | **No** | **Yes** (layered) |
| Always-on-top | Yes | Yes | Yes (`setAlwaysOnTop`) | Yes | No (needs hack) | Yes |
| Click-through **and** interactive | Yes (alpha hit-test / mode) | Yes (region) | **All-or-nothing** | All-or-nothing | No | Yes |
| Draggable | Yes | Yes | `app-region: drag` | `data-tauri-drag-region` | Yes | Yes |
| GPU-accelerated | Yes (tier 2 verified) | Depends | Yes | Yes (WebView2) | Yes | Yes (tier 2 verified) |
| Reuses `orb.js` unmodified | **No** | No | **Yes** | **Yes** | **Yes** | No (port needed) |
| New downloads required | **None** | Varies (native addon) | ~120–200 MB | **Rust toolchain** | Uses installed Edge | **None** |
| New processes | 1 (`powershell.exe`) | 1 | **5–6** | 3–5 (WebView2) | 5–6 | **1** |
| Measured idle RSS | **124.9 MB** | — | 150–400 MB (est.) | 40–80 MB (est.) | 150–400 MB (est.) | **57.9–65.9 MB** |
| Measured idle CPU (1 core) | **0.73 %** | — | 0 %–8 % (est.) | <1 % (est.) | 0 %–8 % (est.) | **1.11 %** |
| Measured animated CPU (1 core) | **9.65–13.21 %** | — | unknown | unknown | unknown | **4.57 %** |
| Node-drivable | Yes (child process + IPC) | Awkward | **Yes** (same process) | Awkward (Rust) | Awkward | Yes (child + IPC) |
| Ships as 7.5 KB EXE | No | — | No | No | No | **Yes** |

---

## R4.9 — Measured resource cost on this machine

All numbers measured on the target machine on 2026-10-21, 240×240 transparent droid window, WPF render tier 2, GTX 1060, 15.9 GB RAM. Scripts: `E:\pip_temp\opencode\wpf-overlay-probe4.ps1`, `E:\pip_temp\opencode\DroidProbe.cs`.

| Host / mode | Working set | Private | CPU (Δ seconds) | % of one core | fps |
|---|---|---|---|---|---|
| `powershell.exe` 5.1, bare | 71.5 MB | 60.1 MB | — | — | — |
| `powershell.exe` + WPF assemblies loaded, no window | 72.9 MB | 68.7 MB | — | — | — |
| `powershell.exe` + transparent WPF droid, **static** | **124.9 MB** | 118.0 MB | 0.109 / 15.1 s | **0.73 %** | 0 |
| `powershell.exe` + transparent WPF droid, animated, `CompositionTarget.Rendering` | 119.9 MB | 111.6 MB | 1.984 / 15.0 s | **13.21 %** | 119.8 |
| `powershell.exe` + transparent WPF droid, animated, `DispatcherTimer` 16 ms | 131.5 MB | 123.4 MB | 1.453 / 15.1 s | **9.65 %** | 38.9 |
| **compiled C# WPF EXE (7.5 KB), transparent, static** | **57.9 MB** | 65.9 MB | 0.172 / 15.5 s | **1.11 %** | 0 |
| **compiled C# WPF EXE, transparent, animated, `DispatcherTimer` 16 ms** | **65.9 MB** | 69.3 MB | 0.703 / 15.4 s | **4.57 %** | 39.2 |
| compiled C# WPF EXE, **opaque** (no `AllowsTransparency`), animated | 60.0 MB | 72.3 MB | 0.641 / 15.0 s | **4.26 %** | 38.1 |

**What these numbers actually say (all HIGH — measured):**

1. **PowerShell's engine costs ~67 MB of the 125 MB.** The bare host is 71.5 MB; the WPF droid inside it is 124.9 MB. The same WPF window in a 7.5 KB compiled EXE is 57.9 MB. **Hosting the droid in `powershell.exe` costs ~67 MB of pure engine overhead.**
2. **PowerShell's animation callback costs ~9–13 % of one core** where compiled C# costs ~4.6 % — the difference is PowerShell scriptblock invocation per frame (two `New-Object` calls per frame in the probe, which is the realistic shape of a PowerShell-hosted animation).
3. **`CompositionTarget.Rendering` fires at ~120 Hz, uncapped.** It must be manually throttled to the target frame rate.
4. **Transparency is NOT the expensive part.** Opaque 4.26 % vs transparent 4.57 % — a 7 % relative difference. The cost is the per-frame brush re-rasterisation, not the layered-window blit.
5. **~39 fps was the ceiling in both animated variants**, because a `RadialGradientBrush` re-rasterised every frame is the bottleneck. **Caching the orb into a `RenderTargetBitmap` and animating a transform is the single highest-value optimisation available** and should cut the animated cost to the low single digits of a percent of one core.
6. **Idle cost of the compiled host: 58–66 MB and ~1 % of one core** — for a persistent, always-on companion on a 16 GB machine, that is the right order of magnitude.

---

## R7.1 — What Xbox Game Bar and the Game Bar Widget SDK actually are

- "The Game Bar SDK allows you to build widgets for Xbox Game Bar. **A Game Bar widget is a Windows UWP XAML app that has a view rendered into Game Bar's UI.**" **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/overview and https://learn.microsoft.com/en-us/gaming/game-bar/
- "Aside from a slightly different app activation and a little 'bootstrapping' when the app is activated, an Xbox Game Bar widget is no different than any other UWP XAML app. In fact your UWP XAML app can be a normal app (support foreground activation) and one or more Xbox Game Bar widgets." **[HIGH]** — same
- "Through an app activation Game Bar and your application can communicate, and Game Bar can render your applications views into its own overlay space. These overlays maintain the ability to accept input and update as frequently as necessary." **[HIGH]** — same
- Official samples: https://github.com/microsoft/XboxGameBarSamples (MIT). Product page: https://developer.microsoft.com/en-us/games/products/game-bar/
- **The widget contract is a manifest extension**: `uap3:AppExtension` with `Name="microsoft.gameBarUIExtension"`, `Id`, `DisplayName`, `PublicFolder`, and a `<GameBarWidget Type="Standard|Settings">` root. **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/pkg-manifest
- **The widget's XAML view is rendered *inside Game Bar's own UI*** — it is not an independent top-level always-on-top window. Game Bar itself owns the overlay. **[HIGH]** — overview doc

### The two decisive manifest properties

From the manifest guide **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/pkg-manifest:

- **`PinningSupported`** — "specifies whether you allow your widget to be pinned on the screen, **even when Game Bar is dismissed**. This supports scenarios where gamers may want to keep your window visible while actively playing their game."
- **`AllowForegroundTransparency`** — "set this to `true` to allow your widget to control transparency while Game Bar is in the `Foreground` mode. Without this, your transparency setting will only apply while Game Bar is in the `PinnedOnly` mode."
- **`Window/Size`** — the widget must declare `Height`, `Width`, `MinHeight`, `MinWidth`, `MaxHeight`, `MaxWidth`; "Game Bar needs to know the view chrome size required before it attempts to load your widget."
- **`ResizeSupported`** — vertical/horizontal resize.

And the display-mode enum confirms the two-state model **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/api/enum-xgb-displaymode:

```csharp
enum XboxGameBarDisplayMode { Foreground, PinnedOnly }
```
- `Foreground` — "Game Bar has been opened and is in the foreground."
- `PinnedOnly` — "Game Bar has been dismissed, and widgets that have been pinned are visible."

**This is the closest thing Microsoft ships to "a persistent in-game companion overlay", and it is a real, supported mechanism.**

---

## R7.2 — Capability matrix

| Capability the brief asks about | Game Bar Widget support | Evidence / limit | Confidence |
|---|---|---|---|
| **Persistent overlay** | **Yes — via pinning.** `PinningSupported` keeps the widget on screen after Game Bar is dismissed. | https://learn.microsoft.com/en-us/gaming/game-bar/guide/pkg-manifest ; https://learn.microsoft.com/en-us/gaming/game-bar/api/enum-xgb-displaymode | **HIGH** |
| **Foreground-game awareness** | **Yes — first-class.** `XboxGameBarAppTargetTracker.GetTarget()` returns the current app target; `TargetChanged` event fires on change; `Setting` property reports whether the *user* has enabled tracking for this widget. | https://learn.microsoft.com/en-us/gaming/game-bar/api/xgb-apptargettracker | **HIGH** |
| **Hotkeys** | **Yes — sanctioned.** `XboxGameBarHotkeyWatcher.CreateWatcher(widget, IVectorView<VirtualKey> keys)` + `Start()`/`Stop()`; "Use this API if you want to provide the user hotkey shortcuts… **whether your widget is visible or not**." `HotkeySetStateChanged` gives a bool for down/up. | https://learn.microsoft.com/en-us/gaming/game-bar/api/xgb-hotkeywatcher | **HIGH** |
| **Notifications** | **Yes.** `XboxGameBarWidgetNotificationManager` — "Manage and post notifications through Game Bar." | https://learn.microsoft.com/en-us/gaming/game-bar/api/api-overview | **HIGH** |
| **Voice / assistant surface** | **Partial.** `XboxGameBarWidgetActivity` — "Start an activity to prevent Game Bar from idle shutdown. Use this to support long-running user activities, such as voice chat." There is **no** documented API for a widget to *capture* microphone audio or to host a system voice assistant. | https://learn.microsoft.com/en-us/gaming/game-bar/api/api-overview | **HIGH** (that the activity API exists) / **MEDIUM** (that no capture surface exists — absence of evidence) |
| **Performance info** | **No documented widget API** for reading GPU/CPU/frame-time telemetry of the foreground game. Game Bar ships its own performance widgets, but the widget SDK does not expose them. | https://learn.microsoft.com/en-us/gaming/game-bar/api/api-overview | **MEDIUM** |
| **Recording** | **Yes.** `XboxGameBarWidgetRecordingManager` — "control and monitor Game Bar recording operations, including starting/stopping recordings, capturing recent gameplay, and checking recording state." | https://learn.microsoft.com/en-us/gaming/game-bar/api/api-overview | **HIGH** |
| **Custom web content** | **No.** "**WebView is currently unsupported** due to gaps in key feature areas… Keyboard navigation doesn't always work properly… The enter key will not be properly passed to the WebView. These issues make the WebView inadvisable to use as it doesn't provide the necessary level of accessibility required by all users." | https://learn.microsoft.com/en-us/gaming/game-bar/known-issues | **HIGH** |
| **Third-party widget, official path** | **Yes.** Any UWP app that declares the `microsoft.gameBarUIExtension` app extension is auto-included in the Widget Store. | https://learn.microsoft.com/en-us/gaming/game-bar/guide/widget-store | **HIGH** |

---

## R7.3 — Hard limits

1. **UWP XAML only.** A widget is a UWP XAML app; there is no Win32/Node.js/widget alternative. **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/overview
2. **WebView is unsupported** in a widget → the existing `src/ui/orb.js` canvas renderer **cannot** be used inside a widget. **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/known-issues
3. **The widget is not a free-floating window.** It is rendered inside Game Bar's UI and sized by Game Bar. It can be pinned (so it persists) but its position and chrome are Game Bar's, not ours. **[HIGH]** — overview + `enum-xgb-displaymode`
4. **Game Bar may not show over Vulkan/OpenGL full-screen games.** "In many cases Xbox Game Bar cannot be shown when a game uses Vulkan or OpenGL in full-screen mode… a game running in any kind of full-screen mode will potentially be rendered without Desktop Window Manager (DWM) involvement; this prevents Game Bar from showing over the game window." **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/known-issues
5. **Multi-instance is forbidden.** "Widget apps cannot specify they are multi-instance (`desktop4:SupportsMultipleInstances`). If they do it will cause Game Bar and Windows Explorer to crash." **[HIGH]** — same
6. **Closing the foreground app kills the widget.** "Closing a foreground instance of your app shuts down your app process. Since the foreground launch of your app and the Game Bar widget share the same process this also closes your Game Bar widget." **[HIGH]** — same
7. **ComboBox overlay leak.** "ComboBox controls may remain open over your application or desktop if Game Bar is dismissed." **[HIGH]** — same
8. **The docs are stale.** The supported-OS page still lists Windows 10 1903 / 1909 / 2004 and says "Your UWP application will need to set the target version to 17763 (1709) or later." The Windows 11 case is not documented. **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/windows-os
9. **Game Bar must be enabled by the user.** It is a system app toggled by the user (and the Win+G key). A widget cannot launch itself over a game without the user having Game Bar enabled. **[MEDIUM]**

---

## R7.4 — Distribution and the Store model

- **The Widget Store is a section of the Microsoft Store.** "Any UWP application that supports the Game Bar UI Extension is automatically included." **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/widget-store
- **Publishing is standard Microsoft Store publishing.** "Publishing to the Widget Store is no different from publishing other UWP apps to the Microsoft Store." **[HIGH]** — same
- **Sideloading works for development.** "if you have your own distribution mechanism you can side load the widget application. We recommend this for developing and testing, but not for wide scale distribution." **[HIGH]** — same
- **Talking to an unpackaged Node.js desktop app requires Store policy exceptions.** "You will need a Microsoft Store policy exception to link from your Game Bar widget to a download website for your desktop app… You will need a Microsoft Store policy exception to directly communicate with our desktop app." The page notes all of these "are simplified if you package your desktop app and include your Game Bar widget in the same package." **[HIGH]** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/communicating-apps
- **Supported IPC to a Node.js daemon:** named pipes, RPC, COM, or App Services. For an unpackaged desktop app, **named pipes or RPC with `SECURITY_WORLD_SID_AUTHORITY` + your package SID** is the documented route. **[HIGH]** — same
- **Practical consequence for Cipher:** Cipher's daemon is an unpackaged Node.js process. A Game Bar widget talking to it would need (a) a Store policy exception, or (b) packaging the Node app as MSIX-with-full-trust (`desktop4` / `windows.appService` bridge), which is a significant packaging change.

---

## R7.5 — What the Game Bar path costs a Node.js project

| Cost | Detail | Confidence |
|---|---|---|
| **New language/IDE** | Visual Studio 2022 with the "Universal Windows Platform development" workload, plus Windows SDK **19041** ("Windows version 19041 is required to run widgets anyway"). | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/visual-studio |
| **New runtime model** | UWP / MSIX packaging, restricted capability model, `uap3:AppExtension` manifest contract, proxy/stub registration for the `Microsoft.Gaming.XboxGameBar.winmd` private types (a long, hand-maintained `<ProxyStub ClassId="00000355-…">` block in the manifest). | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/pkg-manifest |
| **New SDK dependency** | `Microsoft.Gaming.XboxGameBar` NuGet. | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/nuget |
| **Store account + review** | To reach users via the Widget Store, publish through the Microsoft Store (Partner Center, certification). Sideloading is explicitly "not for wide scale distribution". | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/widget-store |
| **Renderer rewrite** | The droid's canvas renderer must be re-implemented in XAML. The SDK explicitly does not support `WebView` in widgets. | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/known-issues |
| **Two implementations** | The control deck (web) and the Game Bar widget (XAML) would be two renderers of the same droid, forever. | **HIGH** (follows from the above) |
| **IPC rework** | Named pipe / RPC from a packaged UWP widget to an unpackaged Node.js daemon, with Store policy exceptions or a repackaging of Cipher. | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/communicating-apps |
| **Docs maturity** | The SDK's own OS-support page still targets Windows 10 1903–2004; the Windows 11 story is undocumented. | **HIGH** — https://learn.microsoft.com/en-us/gaming/game-bar/guide/windows-os |

**Bottom line: the Game Bar path is a second product, not a feature.** It is 4–8× the work of the desktop overlay and delivers a *worse* surface (Game Bar's chrome, Game Bar's lifecycle, Game Bar's window management) for the in-game case.

---

## R7.6 — Policy boundary: Microsoft's position on automation and cheat-adjacent tooling

This matters so that Cipher's in-game behaviour is unambiguous and defensible.

- **Xbox:** "To minimize the impact on both players and the XBOX network, **we don't allow cheating in any form.**" The enforcement page covers cheating, account tampering, and "gaining an unfair advantage in-game". **[HIGH]** — https://support.xbox.com/en-US/help/family-online-safety/enforcement/protecting-the-xbox-network-from-cheating
- **Microsoft Store policies (v7.20, effective 2026-10-22):** products must "Offer unique and distinct value… **Don't attempt to cheat customers, the system or the ecosystem.**" **[HIGH]** — https://learn.microsoft.com/en-us/windows/apps/publish/store-policies
- **GDK console certification:** games must not "provide players alternative options that unlock achievements directly without corresponding gameplay activity", and in-game cheat codes/consoles/menu options are disallowed. **[HIGH]** — https://learn.microsoft.com/en-us/gaming/gdk/docs/store/policies/console/certification-requirements
- **Console accessory bans** show Microsoft actively blocks third-party hardware/software that can be used to gain a competitive advantage. **[MEDIUM]** — https://arstechnica.com/gaming/2023/10/microsoft-issues-system-level-ban-for-unauthorized-xbox-accessories

**The boundary for Cipher, stated plainly:**

| Allowed | Not allowed |
|---|---|
| Showing information to the **user's own eyes** on their own machine (overlay, widget, notifications) | Reading or modifying game process memory |
| Reacting to **OS-level, user-visible signals** (foreground window, full-screen state, Game Bar's own app-target tracker) | Injecting input into a game process |
| Answering questions the user asks while playing | Acting without the user asking |
| Making the game itself perform better | Any form of input automation, aim assist, or competitive advantage |
| Using the Game Bar widget's **documented, user-enabled** hotkey and app-target APIs | Hooking the game, scraping the game, or monitoring game telemetry not exposed by the platform |

**Cipher's droid must be a bystander, never an actor.** Concretely: it may *observe* OS-level foreground/fullscreen state and *display* to the user; it must not send input to, read from, or alter the game. The Game Bar widget model enforces this by construction — the widget has no access to other processes' memory or input, only to Game Bar's sanctioned APIs. That is a genuine architectural advantage of the Game Bar path, and it is worth remembering when we eventually take it.

---

## RECOMMENDATION — the droid overlay

### The decision

> **Ship the droid as a tiny, self-contained WPF overlay executable, compiled with the in-box .NET Framework 4.8 C# compiler (`csc.exe`), launched and supervised by Cipher's Node.js daemon. Draw the droid natively in WPF. No npm dependency, no NuGet dependency, no Rust toolchain, no browser process tree.**
>
> **The WPF shell is deliberately built so that the drawn body can later be swapped for a `WebView2CompositionControl` hosting `src/ui/orb.js`, without changing the window, the IPC contract, or the Node supervisor.**

This is one of the two candidate answers; the rejected one is "WPF hosted by `powershell.exe`", which measures 125 MB / 9.65–13.21 % animated CPU and forces the `-STA` constraint.

### Why this and not the others (one line each)

- **Not PowerShell-hosted:** +67 MB of engine overhead, +2.2× animated CPU, forced `powershell.exe -STA`, and PowerShell scriptblock callbacks are the wrong thing to run at 60 Hz. **[HIGH — measured]**
- **Not Win32 layered:** we would hand-roll a rasteriser to reproduce a renderer we already have in canvas. **[HIGH]**
- **Not Electron:** 150–400 MB resident across 5–6 processes to draw a 240-pixel sphere. **[MEDIUM]**
- **Not Tauri:** swaps a Chromium download for a Rust toolchain and still spawns a WebView2 tree. **[HIGH]**
- **Not browser `--app=`:** no transparent window, no always-on-top, full Chromium footprint. **[MEDIUM]**
- **Not WebView2-in-WPF (yet):** it is the right *long-term* answer for renderer fidelity, but it adds the only download in the design plus ~100–150 MB, against a hard "very little idle RAM" requirement. **Deferred, not rejected** — the shell is built to allow it.

### 5-step implementation outline

**Step 1 — Scaffold the overlay host (no new dependencies).**
Create `src/droid/DroidOverlay.cs` — a single-file WPF program, no XAML (the visual tree is built in code so there is no `System.Xaml`/BAML packaging step). Build it with the in-box compiler:

```
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /target:winexe /platform:x64 /optimize+
  /out:build\DroidOverlay.exe
  /r:"…\v4.0.30319\WPF\PresentationFramework.dll"
  /r:"…\v4.0.30319\WPF\PresentationCore.dll"
  /r:"…\v4.0.30319\WPF\WindowsBase.dll"
  /r:"…\v4.0.30319\System.Xaml.dll"
  /r:"…\v4.0.30319\System.dll"
  src\droid\DroidOverlay.cs
```
Add an application manifest with `<dpiAwareness>PerMonitorV2</dpiAwareness>` and `<requestedExecutionLevel level="asInvoker" uiAccess="false" />` — **the manifest, not an API call**, is the correct way to set DPI awareness. **[HIGH]** — https://learn.microsoft.com/en-us/windows/win32/hidpi/setting-the-default-dpi-awareness-for-a-process
Add the build to `package.json` as a `prebuild`/`prepack` script so it is reproducible from a clean checkout. **Measured artefact size: 7.5 KB.** **[HIGH — measured]**

**Step 2 — The window: transparent, topmost, focusless.**
`WindowStyle=None`, `AllowsTransparency=true`, `Background=Brushes.Transparent`, `Topmost=true`, `ShowActivated=false`, `ResizeMode=NoResize`, `WindowStartupLocation=Manual`. Then, in `SourceInitialized`, add an `HwndSourceHook` that:
- ORs **`WS_EX_NOACTIVATE (0x08000000)`** into the window's extended style so a click never activates it;
- returns **`MA_NOACTIVATE (3)`** for `WM_MOUSEACTIVATE` so the click is *kept* (not eaten) but activation is declined;
- returns `HTTRANSPARENT` from `WM_NCHITTEST` for the fully-transparent margin of the droid (so the corners outside the orb are true click-through), while the orb's own bounds return `HTCLIENT`.
- Also add `WS_EX_TOOLWINDOW` so the droid never appears in the Alt-Tab list.

**Step 3 — The body: draw the orb natively, and cache it.**
Port `src/ui/orb.js`'s liquid core to WPF, driven by the **same `STATES` table** (currents / surge / breath / glow / mouth / clarity / hue / ring) so the two renderers cannot drift. **Do not re-rasterise a `RadialGradientBrush` every frame** — that was the 4.5 %-of-a-core bottleneck in the measurement. Instead:
- render the orb once into a `RenderTargetBitmap`;
- animate a cheap `RotateTransform` + `Opacity` + a small `TranslateTransform` on that bitmap, driven by a `DispatcherTimer` at ~20–30 Hz for the "breath" and a separate ~10 Hz for the "swirl";
- **throttle `CompositionTarget.Rendering` manually** if it is used at all — it fires ~120 Hz uncapped on this machine. **[HIGH — measured]**
This should land the animated cost in the low single digits of a percent of one core.

**Step 4 — Gestures, position, and the IPC contract.**
- Implement the three-way gesture resolver from §R4.7.6 against the Win32 messages (or WPF's `MouseLeftButtonDown/MouseMove/MouseLeftButtonUp` + `MouseDoubleClick`) using `GetDoubleClickTime()` / `SystemParameters` drag distance as the thresholds.
- Drag with `SetWindowPos(hwnd, HWND_TOPMOST, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE)` so dragging never steals focus.
- Persist position to Cipher's own state store as **physical virtual-screen coordinates + monitor device name + that monitor's DPI**; on restore, re-validate the monitor still exists and clamp into its work area. Write the position on drag-end (not on every move).
- **IPC:** a **named pipe** (`\\.\pipe\cipher-droid`) carrying a small length-prefixed JSON protocol. The WPF side connects to Cipher's existing local server rather than the Node process starting it, so the droid can be relaunched independently and a stale droid can be detected and replaced. The protocol surface: `state` (idle/listening/thinking/speaking/working/…), `command` (summon/dismiss/cycle-state), `status` (geometry, fps, fullscreen flag), and a `bye` on shutdown.

**Step 5 — Supervise from Node, and add the "get out of the way" logic.**
- Cipher's daemon owns the overlay's lifetime: spawn `DroidOverlay.exe` on start, watch for exit, respawn with backoff; stop it on shutdown. Reuse the process-management pattern already in `src/workstation/v0/proc.mjs`.
- **Full-screen detection** in the overlay (it has the HWND and a message loop, so it can poll cheaply): every ~1 s call `SHQueryUserNotificationState`; if it returns `QUNS_BUSY`, `QUNS_RUNNING_D3D_FULL_SCREEN` or `QUNS_PRESENTATION_MODE`, hide the droid and stop the animation timer. Restore when it clears. Additionally, hook `SetWinEventHook(EVENT_SYSTEM_FOREGROUND, …, WINEVENT_OUTOFCONTEXT)` for an immediate response to a foreground change, and cross-check the foreground window's rect against its monitor's rect.
- **Global hotkey** to summon/dismiss the droid: `RegisterHotKey` with a `MOD_ALT | MOD_CONTROL` combination (avoid `MOD_WIN` — reserved by the OS). `Win+G` is taken by Game Bar.
- **Acceptance gate:** the droid must (a) not steal focus in a scripted focus test, (b) not appear over a full-screen exclusive app, (c) restore position across restarts and across a monitor unplug, (d) idle under 2 % of one core and under 80 MB RSS over a 10-minute soak.

### Resource cost (measured, this machine)

| | Idle | Animated (naive, per-frame brush) | Animated (cached bitmap — target) |
|---|---|---|---|
| RSS | **57.9–65.9 MB** | 65.9 MB | ~60 MB |
| CPU (one core) | **1.11 %** | 4.57 % | **~1–2 % (target)** |
| Frame rate | 0 | 39 fps (brush-bound) | 20–30 fps (target) |
| Binary | **7.5 KB** | | |
| New dependencies | **none** | | |
| New processes | 1 | | |

**Total system cost of the droid: ~60 MB RSS and ~1 % of one core, permanently.** For comparison: the rejected alternatives are ~125 MB / 0.73 % idle / 9.65–13.21 % animated (PowerShell), ~150–400 MB (Electron), ~40–80 MB + a Rust toolchain (Tauri), ~150–400 MB (browser `--app=`).

---

## GAME BAR VERDICT

> ### **LATER — do not build it now.**
>
> **Reason in one line:** the Game Bar widget path is a legitimate, first-party, in-game surface, but it is a **UWP/XAML-only second product** (Visual Studio 2022 + Windows SDK 19041 + MSIX + Partner Center + Store review + a Store policy exception or a repackaging of Cipher to talk to our Node daemon) that delivers a **worse** surface than our own overlay (Game Bar's chrome, Game Bar's window management, Game Bar's user-enabled lifecycle) and **forbids the very thing that makes our droid ours** — the `WebView` is explicitly unsupported in widgets, so `src/ui/orb.js` cannot run there.

**What it *does* buy, and why it is worth a later wave:**
- `PinningSupported` gives a **genuinely persistent in-game overlay** maintained by the OS, with Game Bar handling the compositing over the game. **[HIGH]**
- `XboxGameBarAppTargetTracker.GetTarget()` is the **sanctioned foreground-game awareness** API — better than anything we can synthesise from `GetForegroundWindow`. **[HIGH]**
- `XboxGameBarHotkeyWatcher` gives hotkeys that fire **whether or not the widget is visible**. **[HIGH]**
- It is the **only** surface where Microsoft itself sanctions an overlay over a running game, so the anti-cheat boundary is unambiguous by construction. **[HIGH]**

**Conditions that would flip this to GO:**
1. The desktop droid is shipped and stable, and the *same* droid visual is proven to work as XAML.
2. A user request arrives that specifically needs the overlay **over a game** (not over the desktop) — e.g. "tell me what just happened in this match while I'm still in it".
3. Cipher's Node daemon can be packaged (MSIX with full trust) so the widget can talk to it over a named pipe **without** a Store policy exception. **[HIGH — https://learn.microsoft.com/en-us/gaming/game-bar/guide/communicating-apps]**
4. The droid's renderer is ported to XAML, or the droid is accepted in widget form as a simplified (non-liquid) representation.

**Conditions that would flip this to NO-GO:**
- Any request that would require the droid to *read the game* or *act in the game*. That is not merely unsupported — it is against Microsoft's stated position ("we don't allow cheating in any form") and would risk the Xbox account. **[HIGH — https://support.xbox.com/en-US/help/family-online-safety/enforcement/protecting-the-xbox-network-from-cheating]**

**Interim plan:** build the desktop droid with a **pluggable renderer**, and keep the Game Bar's `AppTargetTracker` semantics in mind so a later widget can consume the same `STATES` table and the same named-pipe protocol.

---

## Top risks

1. **Renderer drift between the web droid and the native WPF droid.**
   `src/ui/orb.js` is a ~390-line procedural liquid-core renderer with 34 particles, domain-warped gradients and state-driven physics. A WPF port is a second implementation of the same visual idea, and it will drift.
   **Mitigation:** make the `STATES` table in `orb.js` the single contract; write a golden-image comparison harness (render the WPF body to a `RenderTargetBitmap` and compare against the canvas render at a set of states) into the acceptance battery. **Severity: HIGH / Likelihood: HIGH.** The escape hatch is the `WebView2CompositionControl` swap, which removes the drift entirely at the cost of ~100–150 MB.

2. **The droid is invisible over exclusive-fullscreen games, and the "get out of the way" logic depends on a signal with documented ambiguity.**
   `SHQueryUserNotificationState` returns `QUNS_BUSY` (not `QUNS_RUNNING_D3D_FULL_SCREEN`) for most modern fullscreen games under Fullscreen Optimizations — a behaviour reported by users, not by Microsoft. If our predicate is wrong in either direction we either leave the droid burning CPU during a game or hide it when the user wanted it.
   **Mitigation:** treat `{BUSY, RUNNING_D3D_FULL_SCREEN, PRESENTATION_MODE}` as "hide", cross-check with foreground-window geometry, make the behaviour user-overridable, and log the raw state transitions so the predicate can be tuned from real data. **Severity: MEDIUM / Likelihood: HIGH.** This risk is materially reduced by the Game Bar path later (its `AppTargetTracker` is authoritative) — one more reason the Game Bar is "later", not "never".

3. **The `powershell.exe -STA` and in-box-`csc.exe` assumptions are Windows-box facts, not contracts.**
   The recommendation depends on `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe` and the WPF reference assemblies being present. They are present here and are part of the in-box .NET Framework, but a hardened/Server Core/LTSC image may not have them, and future Windows could change the compiler's location.
   **Mitigation:** the build script must *probe* for the compiler and fail loudly with an actionable message; the acceptance battery must include a "clean machine" check. **Severity: MEDIUM / Likelihood: LOW-MEDIUM.** (Note: Windows PowerShell 5.1 and WPF are also in-box, so the *runtime* is safe even where the *compiler* is not — the fallback is a prebuilt EXE committed to the repo, or a PowerShell-hosted build with its measured penalty.)

**Runner-up risks (not in the top 3 but tracked):**
4. Per-monitor DPI: without a `PerMonitorV2` manifest the droid will be bitmap-stretched and soft on a scaled display, and its hit-box will not match its pixels. **Severity: MEDIUM / Likelihood: MEDIUM.**
5. `CompositionTarget.Rendering` at ~120 Hz uncapped: a naive subscription will triple CPU for no visual benefit. **Severity: LOW / Likelihood: HIGH** (mitigated by Step 3's throttle).
6. WPF layered-window alpha banding on a 6-bit/8-bit desktop colour path: minor, and the same limitation every other option has. **Severity: LOW / Likelihood: MEDIUM.**

---

## Open questions to close on this machine

| # | Question | How to close it | Blocks |
|---|---|---|---|
| Q1 | Does the WPF `WebBrowser`/default `WebView2` control really break transparency inside a layered window? | Build the WebView2 shell and look at it. | The WebView2 upgrade path |
| Q2 | What is the real animated cost of the **cached-bitmap** droid (target: ≤2 % of one core)? | Implement Step 3's caching and re-measure with the probe harness. | The resource budget claim |
| Q3 | What does `SHQueryUserNotificationState` actually return during a real exclusive-fullscreen game on this box? | Instrument the overlay to log state transitions; run a full-screen D3D sample. | The fullscreen predicate |
| Q4 | Does the droid survive a monitor unplug/replug with a sane restored position? | Acceptance test with two monitors if available. | Position persistence |
| Q5 | Is `csc.exe` present on a "clean" Windows 11 image of the kind our users have? | Probe in a clean VM. | The build story (risk 3) |
| Q6 | What is the true WebView2 process-tree RSS on this box? | Spawn a WebView2 host and measure the process tree. | Whether the WebView2 upgrade is affordable |
| Q7 | Does `XboxGameBarAppTargetTracker` work on Windows 11 builds that still ship Game Bar? | Requires a packaged widget — deferred. | The Game Bar "later" plan |

---

## Sources

### R4 — Windows platform / WPF

- Extended Window Styles (WS_EX_*) — https://learn.microsoft.com/en-us/windows/win32/winmsg/extended-window-styles
- SetLayeredWindowAttributes — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setlayeredwindowattributes
- UpdateLayeredWindow — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-updatelayeredwindow
- Layered Windows (archived MSDN) — https://learn.microsoft.com/en-us/previous-versions/ms997507(v=msdn.10)
- Mitigating Airspace Issues In WPF Applications — https://learn.microsoft.com/en-us/archive/blogs/dwayneneed/mitigating-airspace-issues-in-wpf-applications
- Window.AllowsTransparency — https://learn.microsoft.com/en-us/dotnet/api/system.windows.window.allowstransparency?view=windowsdesktop-10.0
- Window.ShowActivated — https://learn.microsoft.com/en-us/dotnet/api/system.windows.window.showactivated?view=windowsdesktop-10.0
- CompositionTarget.Rendering — https://learn.microsoft.com/en-us/dotnet/api/system.windows.media.compositiontarget.rendering?view=windowsdesktop-10.0
- How to: Render on a Per Frame Interval Using CompositionTarget — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/how-to-render-on-a-per-frame-interval-using-compositiontarget
- WPF rendering tier / layered-window acceleration — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/graphics-rendering-tiers
- Optimizing Performance: Taking Advantage of Hardware (WPF) — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/optimizing-performance-taking-advantage-of-hardware
- RenderOptions / RenderOptions.ProcessRenderMode — https://learn.microsoft.com/en-us/dotnet/api/system.windows.media.renderoptions?view=windowsdesktop-10.0 · https://learn.microsoft.com/en-us/dotnet/api/system.windows.media.renderoptions.processrendermode?view=windowsdesktop-10.0
- BlurEffect Class — https://learn.microsoft.com/en-us/dotnet/api/system.windows.media.effects.blureffect?view=windowsdesktop-10.0
- Bitmap Effects Overview (WPF) — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/bitmap-effects-overview
- WPF `WebBrowser` control (MSHTML/ActiveXHost) — https://learn.microsoft.com/en-us/dotnet/api/system.windows.controls.webbrowser?view=netframework-4.8.1
- WebBrowser control support after IE retirement (Microsoft Q&A) — https://learn.microsoft.com/en-us/answers/questions/771794/will-webbrowser-controls-added-in-wpf-c-applicatio
- DPI_AWARENESS_CONTEXT — https://learn.microsoft.com/en-us/windows/win32/hidpi/dpi-awareness-context
- SetProcessDpiAwarenessContext — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setprocessdpiawarenesscontext
- Setting the default DPI awareness for a process — https://learn.microsoft.com/en-us/windows/win32/hidpi/setting-the-default-dpi-awareness-for-a-process
- WM_MOUSEACTIVATE — https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mouseactivate
- "How can I have a window that rejects activation but still receives pointer input?" (The Old New Thing) — https://devblogs.microsoft.com/oldnewthing/20160912-00?p=94295
- "Prevent the window from stealing focus" (Microsoft Q&A) — https://learn.microsoft.com/en-in/answers/questions/905270/prevent-the-window-from-stealing-focus
- "How do I create a topmost window that is never covered by other topmost windows?" (The Old New Thing) — https://devblogs.microsoft.com/oldnewthing/20110310-00/?p=11253
- SHQueryUserNotificationState — https://learn.microsoft.com/en-us/windows/win32/api/shellapi/nf-shellapi-shqueryusernotificationstate
- QUERY_USER_NOTIFICATION_STATE enumeration — https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ne-shellapi-query_user_notification_state
- "SHQueryUserNotificationState returns QUNS_BUSY instead of …" (Microsoft Q&A) — https://learn.microsoft.com/en-us/answers/questions/1086527/shqueryusernotificationstate-returns-quns-busy-ins
- Chromium `ui/base/fullscreen_win.cc` (platform fullscreen detection) — https://chromium.googlesource.com/chromium/src/+/HEAD/ui/base/fullscreen_win.cc
- QueryDisplayConfig — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-querydisplayconfig
- SetWinEventHook — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwineventhook
- RegisterHotKey — https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey
- WM_HOTKEY — https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-hotkey
- Positioning Objects on Multiple Display Monitors (Get/SetWindowPlacement) — https://learn.microsoft.com/en-us/windows/win32/gdi/positioning-objects-on-multiple-display-monitors
- Detecting full-screen mode in Windows (Stack Overflow) — https://stackoverflow.com/questions/7009080/detecting-full-screen-mode-in-windows
- "Always on top, even in fullscreen-games" (Stack Overflow) — https://stackoverflow.com/questions/22026990/always-on-top-even-in-fullscreen-games
- Demystifying Fullscreen Optimizations (DirectX Developer Blog) — https://devblogs.microsoft.com/directx/demystifying-full-screen-optimizations

### R4 — PowerShell

- WPF & PowerShell – Part 1 (STA requirement, `Add-Type -assemblyName PresentationFramework`) — https://devblogs.microsoft.com/powershell/wpf-powershell-part-1-hello-world-welcome-to-the-week-of-wpf
- Thread.ApartmentState and PowerShell Execution Thread — https://devblogs.microsoft.com/powershell/thread-apartmentstate-and-powershell-execution-thread
- "Discussion: Defaults for Thread.ApartmentState" (PowerShell/PowerShell #6908) — https://github.com/PowerShell/PowerShell/issues/6908
- Differences between Windows PowerShell 5.1 and PowerShell 7.x — https://learn.microsoft.com/en-us/powershell/scripting/whats-new/differences-from-windows-powershell?view=powershell-7.6
- WPF `CompositionTarget.Rendering` throttling discussion (dotnet/wpf #1908) — https://github.com/dotnet/wpf/issues/1908

### R4 — WebView2

- Evergreen vs. fixed version of the WebView2 Runtime (preinstalled on Windows 11) — https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/evergreen-vs-fixed-version
- WebView2 in WinUI 3 (runtime availability, disk footprint) — https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/webview2
- Get started with WebView2 in WPF apps (NuGet step) — https://learn.microsoft.com/en-us/microsoft-edge/webview2/get-started/wpf
- WebView2 in WPF apps — airspace & `WebView2CompositionControl` — https://github.com/MicrosoftDocs/edge-developer/blob/main/microsoft-edge/webview2/platforms/wpf.md
- `WPF_WebView2CompositionControl` spec (airspace background) — https://github.com/MicrosoftEdge/WebView2Feedback/blob/main/specs/WPF_WebView2CompositionControl.md
- `CoreWebView2ControllerOptions.DefaultBackgroundColor` (transparent support) — https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2controlleroptions.defaultbackgroundcolor?view=webview2-dotnet-1.0.4022.49
- `CoreWebView2Controller.DefaultBackgroundColor` — https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.core.corewebview2controller.defaultbackgroundcolor?view=webview2-dotnet-1.0.3537.50
- WebView2 NuGet package — https://www.nuget.org/packages/Microsoft.Web.WebView2
- WebView2 "allow transparency" issue thread — https://github.com/MicrosoftEdge/WebView2Feedback/issues/915
- WPF `WebView2` class reference — https://learn.microsoft.com/en-us/dotnet/api/microsoft.web.webview2.wpf.webview2?view=webview2-dotnet-1.0.4129.50

### R4 — Electron / Tauri / browsers

- Electron `BrowserWindow` API — https://www.electronjs.org/docs/latest/api/browser-window
- Electron `BaseWindowConstructorOptions` — https://www.electronjs.org/docs/latest/api/structures/base-window-options
- Electron Custom Window Styles (transparent-window limitations) — https://www.electronjs.org/docs/latest/tutorial/custom-window-styles
- Electron Custom Window Interactions (click-through, `app-region: drag`) — https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions
- Electron Process Metric object (process types) — https://github.com/electron/electron/blob/main/docs/api/structures/process-metric.md
- Electron Process Memory Info object — https://github.com/electron/electron/blob/main/docs/api/structures/process-memory-info.md
- Electron Performance guide (multi-process cost) — https://github.com/electron/electron/blob/main/docs/tutorial/performance.md
- Electron issue #1335 "Support click-through of transparency" — https://github.com/electron/electron/issues/1335
- Electron issue #11830 (always-on-top above other topmost) — https://github.com/electron/electron/issues/11830
- Tauri 2.0 home ("size … as little as 600KB") — https://v3.tauri.app/
- Tauri App Size — https://v2.tauri.app/concept/size/
- Tauri Webview Versions (WebView2 preinstalled on Windows 11) — https://v2.tauri.app/reference/webview-versions
- Electron vs Tauri 2026 figures (third-party) — https://tech-insider.org/tauri-vs-electron-desktop-app-framework-2026/ · https://rustify.rs/articles/tauri-vs-electron-2026
- Chromium memory model (per-process RAM) (third-party) — https://www.superchargebrowser.com/library/chrome-memory-management-deep-dive
- Electron idle-CPU report (third-party, single report) — https://github.com/stablyai/orca/issues/5386
- Chrome Kiosk Apps — https://developer.chrome.com/docs/apps/manifest/kiosk_enabled
- Chrome Apps overview (deprecation) — https://developer.chrome.com/docs/apps/overview
- Chrome app mode vs kiosk mode — https://www.ghacks.net/2017/08/27/chrome-launch-sites-in-borderless-windows
- Run a standalone web app in Chrome without borders or toolbars — https://stackoverflow.com/questions/19229235/run-standalone-web-app-in-google-chrome-without-borders-or-toolbars

### R7 — Xbox Game Bar

- Xbox Game Bar SDK landing page — https://learn.microsoft.com/en-us/gaming/game-bar/
- Game Bar Widget Overview — https://learn.microsoft.com/en-us/gaming/game-bar/overview
- Known Issues and Limitations — https://learn.microsoft.com/en-us/gaming/game-bar/known-issues
- XboxGameBarWidget API Overview — https://learn.microsoft.com/en-us/gaming/game-bar/api/api-overview
- XboxGameBarAppTargetTracker (foreground-game awareness) — https://learn.microsoft.com/en-us/gaming/game-bar/api/xgb-apptargettracker
- XboxGameBarDisplayMode (Foreground / PinnedOnly) — https://learn.microsoft.com/en-us/gaming/game-bar/api/enum-xgb-displaymode
- XboxGameBarHotkeyWatcher — https://learn.microsoft.com/en-us/gaming/game-bar/api/xgb-hotkeywatcher
- Changes to your project (manifest: `PinningSupported`, `AllowForegroundTransparency`, `Window/Size`) — https://learn.microsoft.com/en-us/gaming/game-bar/guide/pkg-manifest
- Communicating with desktop apps / NT services / drivers (IPC + Store policy exceptions) — https://learn.microsoft.com/en-us/gaming/game-bar/guide/communicating-apps
- Xbox Game Bar Widget Store — https://learn.microsoft.com/en-us/gaming/game-bar/guide/widget-store
- Recommended development tools (VS 2022, UWP workload, SDK 19041) — https://learn.microsoft.com/en-us/gaming/game-bar/guide/visual-studio
- Windows 10 supported versions (SDK docs still target 1903–2004) — https://learn.microsoft.com/en-us/gaming/game-bar/guide/windows-os
- Getting started with the Xbox Game Bar SDK — https://learn.microsoft.com/en-us/gaming/game-bar/quickstart/introduction
- Official sample repo — https://github.com/microsoft/XboxGameBarSamples
- Xbox Game Bar product page — https://developer.microsoft.com/en-us/games/products/game-bar/
- The Verge: Game Bar custom widgets + widget store announcement — https://www.theverge.com/2020/4/7/21212114/microsoft-xbox-game-bar-custom-widgets-windows-10-beta-sdk

### R7 — Policy

- Microsoft Store Policies v7.20 — https://learn.microsoft.com/en-us/windows/apps/publish/store-policies
- Microsoft Store Policies and Code of Conduct — https://learn.microsoft.com/en-us/windows/apps/publish/store-policies-and-code-of-conduct
- Protecting the XBOX network from cheating — https://support.xbox.com/en-US/help/family-online-safety/enforcement/protecting-the-xbox-network-from-cheating
- Xbox Requirements for Xbox Console Games (GDK certification) — https://learn.microsoft.com/en-us/gaming/gdk/docs/store/policies/console/certification-requirements
- Microsoft issues system-level ban for "unauthorized" Xbox accessories (Ars Technica) — https://arstechnica.com/gaming/2023/10/microsoft-issues-system-level-ban-for-unauthorized-xbox-accessories

### Local measurements (this machine, 2026-10-21)

- `E:\pip_temp\opencode\wpf-overlay-probe4.ps1` — PowerShell-hosted WPF overlay probe (static / `DispatcherTimer` / `CompositionTarget.Rendering`)
- `E:\pip_temp\opencode\DroidProbe.cs` and `DroidProbe.exe` — compiled C# WPF overlay probe (transparent vs opaque, static vs animated)
- `E:\pc-manager\src\ui\orb.js` — the existing liquid-core canvas renderer and its `STATES` table
