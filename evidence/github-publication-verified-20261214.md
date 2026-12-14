# GitHub publication — verified public backup

Date: 2026-12-14 UTC. Status: **VERIFIED PUBLIC SNAPSHOT + PLANNING HISTORY.**

## Remote readback

Repository: https://github.com/AnonymousNomad/cipher-platform

- Visibility is **public**; repository id **1496389183**; default branch **main**.
- `main` = `54ccc2042246d9a87c157b6ca1138d334c873c50`, exactly the local one-commit,
  no-parent snapshot of tested product commit `c79b5f14ff6f1cef2031858e1677f6895bca2346`.
- `planning` initially = `5fd164171578986f3206d4beca6efcedee2459e1`, exactly the planning master
  before D99. D99 and the Monday evaluation are pushed as the next planning commit and read back by
  upstream tracking; this receipt does not invent a self-referential commit hash.
- GitHub App readback lists only `main` and `planning`. `git ls-remote --tags` returns zero tags.
- Main commit readback names the clean snapshot and explicitly excludes legacy channel-token history.

## Authentication and safety

GitHub SSH authentication succeeded as AnonymousNomad and was used for the exact Git pushes. The invalid
GitHub CLI token was not used or repaired by the agent. No credential was read, printed, exported, put in
a URL or committed. Both remotes are token-free SSH addresses.

Legacy branches and tags remain local because two deleted historical artifacts contain actual channel
tokens. No Covert Coder content, model weights, external runtimes, operator-home state or MiniMax Code
configuration was uploaded. Raw logs, invalid superseded analyses and cleanup candidates remain local.

## Local state

The product working tree is clean at `c79b5f14ff6f1cef2031858e1677f6895bca2346`. Planning raw logs
remain untracked and excluded. No product/test content changed during publication, so D95's test evidence
is unchanged. This is source backup, not a release, CI claim, licence grant, installer or goal completion.
