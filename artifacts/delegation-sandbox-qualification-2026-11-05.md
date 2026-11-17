# Cipher delegated-worker sandbox qualification

Date: 2026-11-05  
Repository checkpoint: `main` at `3b01acf8bfcda60f93331a1b463f20e730646868`  
Verdict: **WSL_SANDBOX_NOT_QUALIFIED**

## Purpose

Read-only qualification of the existing Ubuntu WSL2 environment as a possible
containment boundary for Cipher's tool-using child workers. No source, WSL
configuration, distro packages, or Windows runtime configuration were changed.
No model inference or external network request was made.

## Observations

- Windows host: Windows 11 Home Insider Preview, build 26220.
- WSL reports version 2 and default distro Ubuntu-24.04.
- `wsl --list --running` showed no running distros before and after the probe.
- Distro registry metadata: WSL2 distro VHD is on E: and is 4.52 GiB.
- User `.wslconfig` values: `memory=5GB`, `processors=6`, `swap=2GB`;
  no explicit networking mode was present.
- Probe ran as non-root UID 1000. WSL emitted a systemd user-session startup
  failure before the shell observations were returned.
- `/proc/mounts` reported three host-drive mounts.
- `unshare` is present; `unshare --net` and `unshare --mount` both returned
  unavailable/denied for this user.
- `bwrap`, `firejail`, `podman`, `docker`, `opencode`, and `node` were not found
  in the distro's command path.
- Windows `WindowsSandbox.exe`, Docker, and Podman were not found on PATH.
- Free RAM readings: 2497 MiB before the probe, 1451 MiB while its command was
  still observed running, and 1701 MiB after it exited. These readings correlate
  with the probe interval; they do not establish the probe as the cause.
- GPU reading before the probe: 2104 MiB free of 6144 MiB, 3% utilization.

## Decision

The existing distro is not a proven worker sandbox: the host drives are mounted,
the unprivileged process could not create network or mount namespaces, and the
distro lacks the worker runtime. Do not dispatch a tool-enabled worker into this
WSL environment or treat its working directory as a security boundary.

Keep same-model local helpers tool-free and operator-approved. Before enabling
tool-using children, qualify a boundary that exposes only a task workspace,
blocks private host files and unauthorized network access, has bounded resources,
and routes any permitted operation through Cipher's existing Authority and
verification flow.
