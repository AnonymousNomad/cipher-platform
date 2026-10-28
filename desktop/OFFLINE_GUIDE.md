# Cipher — Offline First-Run, Recovery and Uninstall Guide

This guide is shipped with the private Cipher desktop package. It requires no
network access. Do not include private letters, credentials, memories or
evidence in screenshots or support messages.

## 1. Install without the internet

1. Extract the package to a normal folder.
2. Run `Install-Cipher.cmd`.
3. Launch **Cipher** from the Start menu.

The application, backend source and Node runtime are bundled. Model weights and
optional runtimes are not bundled; Cipher reports a missing dependency instead
of downloading one. Installation is per-user under
`%LOCALAPPDATA%\Programs\Cipher`; the default data directory is
`%LOCALAPPDATA%\CipherHome`. An existing `CipherHome` is preserved.

## 2. Authorized first run

1. Cipher asks for consent before reading the workstation.
2. Discovery is read-only. You choose the project roots.
3. Cipher builds an Evolving Collaborator Assessment from work evidence only:
   projects, Git state, tools, and accepted test receipts. It does not infer
   personality, health, family, financial or other personal traits.
4. Cipher recommends model routes and project actions from what it actually
   found. It does not download a model, purchase access, or treat an installed
   CLI or environment-variable name as proof of API access.
5. The private letter is gated by both a completed assessment and explicit
   operator approval. Its current release status is
   `PENDING_OPERATOR_APPROVAL`, so it must not appear even after a successful
   assessment. When approved by the operator it can be reopened from the
   **Letter** surface; never screenshot, publish, or send it.

## 3. If first run is incomplete

Cipher must not report false success. Check **What is still missing** in the
first-run briefing:

- **No projects found:** add an authorized project root and rerun discovery.
  The assessment cannot be completed from no evidence, and the letter stays
  queued.
- **No readable Git repositories:** fix Git access or add a repository root.
  The assessment may remain incomplete.
- **No model route:** Cipher still performs deterministic discovery, project
  review, memory and tool actions. Obtain an approved local model/runtime or
  configure an approved provider separately. Review license terms before any
  commercial or DoD-related use.
- **Model route detected but not selected:** open **Model**, review the license,
  resource fit and hash state, then select explicitly. Selection does not
  install anything and applies at the next restart.
- **External tools/keys detected:** they are candidates only. Presence is not
  access; no adapter or network test exists until separately approved.

## 4. Model and license safety

- The model profile reports detected files, license evidence, resource fit and
  whether hashes are pinned or explicitly recomputed.
- A configured fallback is not a tested fallback until it is exercised.
- LFM Open License and Qwen Research License routes carry commercial-use
  restrictions. The profile surfaces them; it is not legal advice and does not
  grant rights.
- To ignore a saved model selection at launch, set
  `CIPHER_IGNORE_MODEL_PROFILE=1` in the backend environment.

## 5. Cipher's Ears

- Microphone access is push-to-talk only, through an explicitly selected local
  capture device. Recording is visible; a second press cancels.
- Speech is transcribed locally by whisper.cpp (or a local ffmpeg whisper
  filter). Audio is deleted after transcription. There is no cloud STT path.
- Continuous conversation is not implemented. Cipher refuses rather than
  pretending to listen in the background.

## 6. Cyber SOP Harness boundary

The harness is a separately owned MIT project. Cipher's adapter is
**inspection-only**: it reads source inventory, license and revision, and
locally recorded test evidence. It does not execute a SOP, dispatch a tool,
contact a target, or read harness runtime secrets. External-target execution is
disabled and cannot be enabled by a prompt or approval. No cybersecurity
certification or DoD readiness is claimed.

## 7. Recovery

- **Window hidden:** use the Cipher tray icon and choose **Open Cipher**.
- **Backend offline:** inspect `%LOCALAPPDATA%\Cipher\settings.json` and
  `CipherHome\state\cipher-service.err.log`. Restart Cipher from the tray.
- **Model not ready:** inspect `CipherHome\state\llama-server.log`; choose
  **Restart model** in the tray. Cipher refuses mismatched model/runtime pins
  instead of silently substituting one.
- **UI blank / WebView2 issue:** install the Microsoft Edge WebView2 Evergreen
  Runtime, then relaunch. The package does not download it.
- **Bad upgrade:** reinstall the previous package over this one. Settings and
  `CipherHome` are preserved.
- **Identity mismatch:** Cipher refuses to attach to a backend serving a
  different `CipherHome`. Stop that backend or correct the settings; do not
  merge identities.

## 8. Uninstall

Use **Settings > Apps > Installed apps > Cipher > Uninstall**, or:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Cipher\Install-Cipher.ps1" -Uninstall
```

This removes the application, shortcut and per-user registration and preserves
`CipherHome` and local settings. Deleting identity, memory and evidence is a
separate explicit action:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Cipher\Install-Cipher.ps1" -Uninstall -DeleteUserData
```

The interactive prompt requires typing `DELETE`; automation may add `-Force`.
Path checks still refuse a directory that does not look like `CipherHome`.
