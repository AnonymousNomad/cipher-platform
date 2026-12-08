# PLATFORM RESEARCH — ROUND 9, 2026-12-07

Scope: **installability, packaging and updates.** The G11 gate in the gap register is a clean-install
run with zero unexplained skips, and there has never been a research note for it. Cipher now ships
inside Nomad OS, so packaging is no longer a detail — it is how the platform reaches him.

**Nothing here was measured on this machine.**

---

## 0. Provenance

| label | meaning |
|---|---|
| OFFICIAL | the project's own documentation |
| SEARCH-SNIPPET | only the search result text was seen |
| SECONDARY | a vendor blog or third-party write-up |
| NOT VERIFIED | recorded as a claim, not established |

---

## 1. What a comparable local-AI desktop app actually ships

**Jan** — a free, open-source desktop app that runs models locally and exposes an OpenAI-compatible
API (SECONDARY, from a 2026 install guide that read its README, docs and release files):

> Jan is a desktop app. **It has no official Docker image and no official server mode.** We looked in
> the README, the docs and the release files, and found **installers only** (.exe, .dmg, .deb, AppImage
> and Flatpak).

| fact | value |
|---|---|
| install formats | .exe, .dmg, .deb, AppImage, Flatpak |
| download size, before models | ~560 MB Windows, ~1 GB Linux .deb, ~105 MB Mac |
| licence | Apache 2.0 |
| local API | `http://127.0.0.1:1337/v1`, OpenAI-compatible |
| Linux requirement | Debian/Ubuntu, Fedora/RHEL, Arch or openSUSE; CPU with AVX2; 8 GB RAM minimum |

**The lesson for Cipher is the shape, not the numbers.** A local-first AI app is a **desktop
installer**, not a container and not a service. It binds to loopback, it needs no inbound network, and
it ships as a package a user double-clicks.

---

## 2. The update cycle — and it is a receipt, not a feature

Three independent sources describe the same pattern.

**Ze** (SECONDARY, a project wiki) states the cycle in one sentence:

> check a version manifest, download the binary, **verify its SHA-256**, **atomically replace the
> running binary via rename (keeping a `.prev` backup)**, and optionally restart.

**Tembo self-hosted** (SECONDARY, vendor docs) adds the transport rule:

> Updates are **pull-based**. Your instance checks for new releases by calling the release endpoint
> over outbound HTTPS, authenticated with your license key, then downloads the packaged release.
> **The vendor never connects inbound to your environment to push updates.**

> Because the stack is NixOS-based, updates apply atomically and **roll back automatically if they fail**.

**Fedora Atomic Desktops** (OFFICIAL, Fedora documentation) shows what rollback costs:

> `rpm-ostree` **only keeps one rollback**.

**What this means for Cipher.** The SHA-256 verification step is the important one, because the
platform already treats a hash as evidence: Q8's dossier substrate is hash-chained, and Q2 makes the
model artifact's SHA-256 part of the prefix cache key. An update that verifies a digest before it
replaces anything is not a convenience feature — it is the platform's own evidence rule applied to
delivery. And pull-based is the only transport consistent with the local-first claim.

---

## 3. The clean-install gate — a real worked example

The G11 gate says **clean-install run with zero unexplained skips**. One project publishes exactly
that harness (SECONDARY, from its own `docs/acceptance.md`):

> The debug-only smoke harness **redirects the entire user environment to a temporary directory** and
> forces the encrypted file secret backend.

Windows has an equivalent CLI/MCP harness. For Linux, the clean-install acceptance runs **from a clean
committed worktree in a QEMU VM**, and:

> generates validated headless and desktop **evidence JSON for the exact artifact hashes**, and
> combines VM reboot/service results with the physical X11 tray and single-instance report.

macOS acceptance is split around a real reboot.

**What this means for Cipher.** Three things are worth copying:

1. **Redirect the whole user environment to a temporary directory.** A clean-install test that
   touches the real home directory is not a clean-install test, and on this machine it would collide
   with the running engine and the app's own state.
2. **Key the evidence to the artifact hash.** "It installed" is not evidence; "this exact artifact
   hash installed and produced this result" is. That is the same standard as Q8's dossier rule that a
   name and version match with a different digest is a different input.
3. **Combine a VM run with a physical run.** The VM proves the package is self-contained; the
   physical run proves it works on real hardware. Neither alone is the gate.

---

## 4. What this changes for Cipher

1. **Cipher is a desktop package inside Nomad OS, not a container and not a service.** It binds to
   loopback and needs no inbound network. (Jan, SECONDARY.)
2. **The update cycle is: manifest → download → verify SHA-256 → atomic replace with a `.prev`
   backup → optional restart.** Pull-based only; nothing connects inbound. (Ze and Tembo, SECONDARY.)
3. **Rollback capacity is a design decision, not a default.** One rollback is what rpm-ostree keeps;
   decide deliberately how many Cipher keeps, because the dossier's supersession chain assumes more
   than one.
4. **The clean-install gate redirects the user environment to a temporary directory and keys its
   evidence to the artifact hash.** (RunOnMine acceptance docs, SECONDARY.)
5. **A skipped step must be reported, never silently passed.** That is the platform's existing rule
   that absence is never a zero, applied to installation.

---

## 5. Still open after this round

- **Which packaging format Nomad OS uses.** Cipher is a package inside it, and the format follows from
  the OS image, which is the Nomad OS lane's decision, not this one.
- **The download size.** Jan ships ~560 MB on Windows before models. Cipher's size is unknown and it
  matters on a disk that was at 97% in the approved face readings.
- **Whether the update channel is authenticated.** Tembo authenticates its release endpoint with a
  licence key. Cipher has no equivalent, and an unauthenticated pull is a supply-chain surface.
- **Nothing here was measured on this machine.**

---

## 6. Sources

| # | source | label |
|---|---|---|
| 1 | [Fedora Atomic Desktops — updates and rollbacks](https://docs.stg.fedoraproject.org/en-US/atomic-desktops/updates-upgrades-rollbacks/) | OFFICIAL |
| 2 | [Jan in 2026 — private offline chat with a local API](https://diylabhub.com/installing-and-securing-jan-the-offline-chatgpt-alternative-on-ubuntu-20-04-with-docker/) | SECONDARY |
| 3 | [Tembo self-hosted overview](https://docs.tembo.io/features/self-hosted/overview) — pull-based updates, atomic rollback | SECONDARY |
| 4 | [Ze self-update](https://github.com/ze-software/ze/wiki/self-update) — manifest, SHA-256, atomic rename with .prev | SECONDARY |
| 5 | [RunOnMine acceptance documentation](https://github.com/ademisler/RunOnMine/blob/main/docs/acceptance.md) — clean-install harness | SECONDARY |

**Local research this round builds on:** q08-harness-sync-gaps.md (the dossier substrate, hash-chained
revisions, and the rule that a digest mismatch is a different input), q11-harness-improvement.md (the
gap register and its G11 installability gate), round 2 (the egress allowlist and the local-first claim).
