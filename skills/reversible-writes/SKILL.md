---
name: reversible-writes
description: Make every agent write undoable, proven by restore-to-previous-content byte equality after a deliberately failed edit. Use when adding any write path, checkpoint, snapshot or compaction.
---

# Reversible writes

Covers gap **G3** (reversibility, severity critical). Phase 5.

## What to do

1. Checkpoint before every write. The checkpoint is content, not a diff.
2. Restore must be **byte-equal** to the previous content. "Close enough" is not a restore.
3. Prove it with a deliberately failed edit: make the edit fail, restore, and compare bytes.
4. Keep checkpoints where the disk has room. C: has about 3.16 GB free; E: has about 85 GB.
5. Record the checkpoint in the receipt so a restore can be audited.

## Why

Cline has checkpoints and Aider is git-native. We have none, so an agent write could not be undone.
The register's acceptance is restore-to-previous-content byte equality after a deliberately failed
edit.

## What not to do

- Do not rely on git as the checkpoint. The workspace may not be a repository, and a commit is a
  different kind of act from a checkpoint.
- Do not treat "the file was deleted" as a restore.
- Do not checkpoint after the write. The order is the whole point.
- Do not let checkpoints grow without bound on a tight disk.

## Issues

- Checkpoints consume space, and the operator's C: drive is tight.
- A checkpoint of a binary file needs the same byte-equality guarantee as text.

## Dependencies

`agent-write-path`. Feeds `resumable-sessions`.

## Threat matrix

| threat | consequence | mitigation |
|---|---|---|
| a checkpoint is taken after the write | the previous content is gone | order is enforced, not documented |
| restore is "approximately" right | silent corruption that looks repaired | byte equality, compared and recorded |
| checkpoints fill C: | the operator's working disk is blocked | keep checkpoints on E:, and bound them |
| a restore is never tested | the mechanism is assumed to work | a deliberately failed edit, every time |
