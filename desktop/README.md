# Cipher Desktop for Windows

Cipher is a persistent local assistant and workstation control plane. This
package installs the native desktop shell: a WinForms host with an embedded
WebView2 window. It is a real application window, not a browser tab.

The shell talks only to the Cipher backend on loopback (`127.0.0.1:8741`) and,
through the backend, to the separately certified local model provider. It does
not expose a public listener and does not require a cloud account.

## Requirements

- Windows 10 or Windows 11, x64.
- Microsoft Edge WebView2 Evergreen Runtime (normally already installed).
- The package includes the zero-dependency Cipher backend source under
  `backend/`; a development checkout is not required.
- The certified model/runtime described in `BUILD.json` is detected or selected
  during install. Qwen3.5-4B Q4_K_M through the certified Covert Engine is the
  locked primary resident; its chat template is embedded in the model GGUF, so
  no separate template artefact is needed. The frozen LFM3-1.7B runtime stays
  hand-selectable as the recovery artefact. There is no automatic model
  fallback. Model weights are not bundled.
- No administrator rights. Installation is per-user under
  `%LOCALAPPDATA%\Programs\Cipher`; the default data directory is
  `%LOCALAPPDATA%\CipherHome`.

## Install

1. Extract the zip to a normal folder.
2. `.\Install-Cipher.ps1 -EnginePath 'E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe' -ModelPath 'E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf'`
3. Choose **Cipher** from the Start menu.

The installer writes:

| Item | Location |
|---|---|
| Application | `%LOCALAPPDATA%\Programs\Cipher` |
| Settings | `%LOCALAPPDATA%\Cipher\settings.json` (current user only) |
| WebView2 profile | `%LOCALAPPDATA%\Cipher\WebView2\<home-and-backend-key>` |
| Start menu shortcut | `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Cipher.lnk` |
| Uninstall entry | `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Cipher` |

The installer creates `%LOCALAPPDATA%\CipherHome` by default. It does **not**
create or modify an existing CipherHome unless you explicitly select it.
That directory contains Cipher's identity, memory, tasks, journal and evidence.

Advanced install options:

```powershell
.\Install-Cipher.ps1 -CipherHome 'D:\CipherHome' -Port 8741 -Provider covert
.\Install-Cipher.ps1 -Edition barry -CipherHome "$env:LOCALAPPDATA\CipherHome"
.\Install-Cipher.ps1 -DiscoveryRoots 'D:\Projects','C:\Dev'
.\Install-Cipher.ps1 -EnginePath 'E:/covert-engine-qwen35-runtime/covert-engine-lfm3.exe' -ModelPath 'E:/models/qwen3.5-4b/Qwen_Qwen3.5-4B-Q4_K_M.gguf'
.\Install-Cipher.ps1 -Autostart          # opt in to launching at sign-in
.\Install-Cipher.ps1 -NoLaunch           # install without starting the app
```

Private edition builds use `Build-Package.ps1 -Edition barry`; the edition is
written into `BUILD.json`, settings and `CipherHome\state\edition.json`, and is
not inferred from a person's name. Do not build, publish or distribute a private
edition without explicit operator approval.

The installer validates the model/runtime identity. The Qwen3.5-4B model is
about 3.0 GB; the installer checks its certified size/name and the provider
gate re-verifies its SHA-256 at startup, so installation does not re-read the
whole artifact on every upgrade. Missing dependencies are reported; they are
never silently substituted.

## First run

1. On first launch the host starts the backend if it is not already healthy,
   then waits for `/api/status` before showing the workstation UI.
2. The status bar reports the backend, model and build identity, for example
   `Backend: online | Model: Qwen3.5-4B-Q4_K_M · ready | Cipher 1.0.0+<commit>`.
3. The workstation pane shows observed state only: host, CPU/RAM, model,
   ADB availability, connected tablets, web capability, authority and mission.
   "Not connected" is a real state, not a failure to be papered over.
4. Use the quick actions or ask in the composer. Tool calls and receipts are
   shown in the transcript. Privileged actions still pass the Worker Mesh
   assignment gate, Authority and Resource Admission; the model cannot approve
   its own request.

Closing or minimizing the window hides it to the system tray by default. Use
the tray menu to reopen, restart the model, open CipherHome, or exit. Only one
instance runs; launching Cipher again brings the existing window forward.

## Data, privacy and persistence

- The backend listens on loopback only. The Covert Engine provider is also
  loopback-only and uses a local API-key file under `CipherHome\state`.
- Cipher settings persist across restarts. Chat session history is stored in
  `CipherHome\state\chat-session.jsonl`; identity and memory are in
  `CipherHome`.
- Upgrade and repair never delete `CipherHome`. The uninstaller also preserves
  it by default; removing it requires the explicit `-DeleteUserData` switch.
- No credentials, tokens, private memories or model weights are included in
  this package.

## Upgrade and repair

Run the newer `Install-Cipher.cmd` over the existing installation. The
installer stops the old host, replaces the application files, preserves your
backend/CipherHome/provider/tray settings, and recreates the shortcut and
registration. `-Repair` does the same registration repair and, when run from a
full package, re-copies the payload. A normal install does not remove
`CipherHome` or the background Cipher service.

The installer stops a backend only when the listening process is that
installation's own portable Node runtime. It will not stop the operator's
external `pc-manager` service even when both use the same home and port.

## Uninstall

Use **Settings > Apps > Installed apps > Cipher > Uninstall**, or:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Cipher\Install-Cipher.ps1" -Uninstall
```

This removes the application, Start menu shortcut, and per-user registration,
and preserves `CipherHome` and local settings. If another Cipher installation
owns the shared shortcut or HKCU entry, uninstall leaves it in place. To delete
identity and memory, make the choice explicitly:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Cipher\Install-Cipher.ps1" -Uninstall -DeleteUserData
```

The interactive prompt requires typing `DELETE`. Automation may add `-Force`,
which still enforces the path checks. The uninstaller refuses to delete a
directory that does not look like a `CipherHome` directory.

The background Cipher service and its scheduled tasks are separate from this
desktop application. Uninstalling the shell does not stop the service; remove
or stop those tasks separately only if you intend to retire the backend too.

## Model and runtime manifest

The authoritative per-build values are in `BUILD.json` inside the package and
the installation directory. At the time of this build:

- Primary: Qwen3.5-4B-Q4_K_M, Apache-2.0 local model, 8192 context.
- Provider: the certified Covert Engine build
  `covert-engine-lfm3-inprocess-b11946-qwen35-20261101`, Vulkan on the local
  GPU, 99 GPU layers, no CPU fallback.
- Chat template: embedded in the model GGUF; no separate template artefact is
  pinned and no `--template` is passed to the engine.
- Recovery: the frozen LFM3-1.7B runtime, hand-selectable only. There is no
  automatic model fallback.

The provider gate pins the executable, model, context, device arguments and
local API-key boundary. A mismatch is refused rather than silently
substituted.

### License caution

Detection is not a license grant. The model profile surfaces the license terms
for every detected route:

- Qwen3.5-4B uses the **Apache-2.0** licence, which permits redistribution with
  the licence and NOTICE.
- LFM3/LFM2.5 use the **LFM Open License v1.0**, whose commercial-use grant is
  conditional on the licensor's revenue threshold; redistribution carries
  notice/attribution conditions.
- Qwen2.5-Coder-3B uses the **Qwen Research License**, which is
  non-commercial/research-only without a separate license.

Confirm eligibility with the licensor before any commercial, R&K, or DoD use.
Cipher does not download, purchase, or relicense a model. See
`OFFLINE_GUIDE.md`.

## Rollback

- To fall back to the frozen LFM3 runtime, point the settings at it by hand:
  set `"EnginePath"` and `"ModelPath"` in
  `%LOCALAPPDATA%\Cipher\settings.json` to the LFM3 runtime and model (and
  `"TemplatePath"` to the LFM3 chat template), then restart Cipher. The host
  passes the provider to the backend; it does not bypass the certified gate.
  There is no automatic fallback.
- To restore the previous app build, reinstall the previous package over this
  one. Settings and `CipherHome` are preserved.
- The background service launcher also documents the provider switch and the
  LFM2.5 recovery pin in `scripts\cipher-service.cmd`.

## Known limitations

- The package bundles the backend source but not model weights or the
  Covert Engine runtime. On a machine where those are absent, discovery and the
  UI still work, but inference reports the missing dependency honestly.
- WebView2 Evergreen Runtime must be present. The installer does not download
  or bundle a Chromium runtime.
- The Cyber SOP Harness integration is isolated and external-target execution
  is disabled by default; see the repository readiness document.
- The KOTOR II tablet slice is separate from this installer. No gameplay is
  claimed without a connected device and an authorized physical acceptance
  run.
- The LFM3 model is served by the separately certified frozen LFM3 runtime,
  which stays hand-selectable as a recovery artefact; it is never selected
  automatically. The primary resident is Qwen3.5-4B on the certified Covert
  Engine. See `docs/CIPHER_COVERT_LFM3_RECONCILIATION_2026-10-28.md`.
- This is a per-user package, not an MSI/MSIX enterprise deployment. It does
  not install a Windows service.

## Troubleshooting

- **Backend offline:** check `%LOCALAPPDATA%\Cipher\settings.json` for
  `BackendDir` and `NodePath`; inspect `CipherHome\state\cipher-service.err.log`.
- **Model not ready:** open the tray menu and choose **Restart model**, or
  inspect `CipherHome\state\engine.log`. The supervisor restarts the
  pinned provider; it does not fall back to an unpinned model.
- **Window hidden:** click the Cipher tray icon and choose **Open Cipher**.
- **Uninstall left files:** the uninstaller may schedule removal of its own
  install directory after the process exits; re-check after a few seconds.
