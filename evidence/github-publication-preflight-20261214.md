# GitHub publication preflight — Cipher Platform

Date: 2026-12-14 UTC. Status: **PREPARED locally; repository creation and push NOT yet claimed.**

## Owner authorization and project sequence

Nomad explicitly authorized repository creation, the necessary commits and pushing the Cipher work, with
administrative discretion on this project. That later direct authorization supersedes D96's earlier decision
to leave D95 uncommitted. Covert Coder is the NEXT companion IDE project after Cipher Platform finishes;
its repository and code are untouched now. Cipher program research is untouched.

## Publication shape

- Target: one **private** GitHub repository named `cipher-platform`. Nomad permitted public visibility,
  but private is the engineering default while no product licence has been chosen and evidence contains
  machine-specific paths. This is not an open-source release.
- Product `main`: no-parent snapshot `54ccc2042246d9a87c157b6ca1138d334c873c50`, exactly the tree of
  tested product commit `c79b5f14ff6f1cef2031858e1677f6895bca2346`.
- Planning `planning`: the planning repository's ordinary master history, including this preflight record.
- Original product branches and tags stay local. No Covert Coder refs or content enter this repository.

## Secret review — values never emitted

Current and all-history Git scans used path-only output; contextual reviews masked every credential-shaped
value. Two high-confidence matches are deliberate secret-rejection fixtures in
`tests/execution-trace.test.mjs` and `scripts/helix-adapter-tests.mjs`, present from their earliest
revisions. Other token/Bearer matches are redaction tests.

Two deleted historical artifacts under `artifacts/thinking-review-20261106/` contain actual
`channelToken` values. Therefore the old product branches and tags are **NOT publishable** and are not
pushed. The no-parent publication snapshot contains no `channelToken` and no historical files. Direct
`CIPHER_CLOUD_*_KEY=<value>` assignment scans found none. No actual credential value was printed, logged,
hashed or added to a receipt.

No current file exceeds 50 MB. The largest historical blob reviewed is 5,255,248 bytes. No model weights,
runtime binaries, operator-home state or MiniMax Code configuration are included.

## Licence review

- No `LICENSE` / `LICENCE` / `NOTICE` / `COPYING` file exists in the product tree. No open-source
  licence is selected by this backup. Private visibility avoids presenting it as an OSS release.
- The product declares pure Node ESM built-ins and zero npm dependencies, so there is no bundled npm
  dependency licence set to publish.
- FFmpeg is called as an external runtime, not shipped in this tree. Its actual local licence was read in
  full: **GNU GPL version 3, 29 June 2007** (675 lines), at
  `C:\CipherModels\ffmpeg\ffmpeg-9.0.2-essentials_build\LICENSE`.
- Whisper, Piper, sherpa-onnx, model weights and the Covert Engine are external artifacts and are not
  uploaded. The earlier wake-word Apache-2.0 declaration and its training-data/en.phone provenance limits
  remain unchanged (D84). No model/runtime redistribution or commercial packaging is authorized by this
  source-backup record.

## Storage and test evidence

- Post-D95 tree evidence remains **1,549 / 1,475 / 68 known fail / 6 skipped**, zero failure-set delta;
  installed assessment **20/20**, hash `ef4950151c7a1ff06bdcd449392336a4a7725b3827f7dfdacd54fa302af081ff`.
  The product commit does not change the tree's content.
- Exactly **86** named Cipher temporary directories on C: total **1,812,134,612 bytes**. They are cleanup
  candidates only and remain untouched. Raw logs and invalid superseded analyses remain local rather than
  entering the backup.

## Not claimed here

Repository creation, remote visibility, push success, CI, public licensing, storage reclamation and goal
completion are not claimed by this preflight. Those require separate readback evidence.
