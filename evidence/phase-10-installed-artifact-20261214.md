# Phase 10 — installed-artifact model turn

Date: 2026-12-14 UTC. Status: **VERIFIED for the named directory-tree artifact and external model/runtime artifacts. Phase 10 and the whole-platform goal remain open.**

## Artifact and clean install

- Manifest: **881 files / 18,892,805 bytes**, tree SHA-256
  `37990e945b50e454082380a3bddee48bb42df9d9b129182049194f3485f7cb75`.
- Installed copy: `C:\Users\Grey_\AppData\Local\Temp\cipher-phase10-install-nQYQaU`.
- Clean install passes **6/6**. Health answered in **5,735 ms**; the isolated operator token was created;
  senses returned 200; LIVE returned 200, off and qualified with no missing runtime.
- Fresh post-run manifests match the same hash for BOTH `E:\pc-manager` and the installed copy.

## Real installed browser/model turn

The acceptance runner used the installed copy as `product_root`, not `E:\pc-manager`. Its preflight
computed the installed tree hash and matched the expected artifact before starting a daemon, engine or
browser. The runner used the copied dossier store and the configured dossier binary.

- Engine ready in **165,903 ms**; browser turn wait **13,149 ms**.
- `/api/chat`: **200**, one call; answer: **“The capital of Portugal is Lisbon.”**
- One operator/model exchange; one history item survives both client reload and daemon restart.
- Usage: **2,047 prompt / 7 completion / 2,054 total tokens**. Engine TTFT **9,456.0767 ms**;
  **7.27 tokens/s**. One completed model call; 12 trace events; zero dropped events.
- Cold prompt count not attempted because the raw estimate was below the checkpoint.
- Engine pulse was already IDLE / ready at capture (settle wait **0 ms**).
- Chat evidence: **MEASURED / matches_serving_model: true**, revision
  `0ff07297c949d74185e03b5a978e00eaa92eb7d933079bf5539d70e265cb9d6d`,
  receipt authority `nomad`, artifact `f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc`.
- The agent inspected the 1440×900 PNG: expected exchange, READY/IDLE engine, LIVE off and no visible
  error. This is agent inspection, **not owner visual acceptance**.
- Engine hold: 200. Owned Edge: 0. Daemon/engine ports: closed. Engine process: gone.

The independent assessment passes **20/20**:
`phase-10-installed-assessment-20261214.json`.

## Evidence limits

- `verify-promotion` succeeds on the copied store, but reports **5 source refs / 0 archive refs**.
  The serving configuration was copied; a self-contained evidence bundle is **NOT PROVEN**.
- The model, engine, dossier binary and referenced evidence are external artifacts; they are not all
  inside the directory tree. The verified shipping shape is a hash-keyed tree, not a packaged installer.
- No product source changed in this lane. The full suite was not rerun for planning-only instrument
  changes; D91's **1,548 / 1,474 / 68 known fail / 6 skipped** baseline is unchanged by this claim.
- No live cloud turn, hosted reviewer, human wake, adaptive-egress closure or new owner acceptance is
  claimed. D92 leaves adaptive NO NETWORK CALL **NOT VERIFIED**.

## Evidence

- `phase-10-artifact-manifest-20261214.json`
- `phase-10-clean-install-20261214.json`
- `phase-10-installed-acceptance-20261214.json`
- `phase-10-installed-acceptance-20261214.png`
- `phase-10-installed-assessment-20261214.json`
- `phase-10-installed-dossier-verify-20261214.log` (raw local log)
