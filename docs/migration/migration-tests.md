# MIGRATION TESTS AND ROLLBACK EVIDENCE

Test command:

```bash
cd E:/pc-manager
node scripts/migration/snapshot.mjs
node scripts/migration/cipher-migration-tests.mjs
node scripts/migration/capability-matrix.mjs
```

The verification writes only under the protected snapshot directory; it does not mutate `E:/CipherHome` or any Covert worktree.

## Result

**10/10 passed** at `C:\CipherMigrations\cipher-migration-v1-20261029\verification\run-1793315984328\report.json`.

| Test | Result |
|---|---|
| Manifest schema and identity stable | PASS — `97288b21-a1d6-420a-8388-db097cba1846` |
| Every manifest file exists and SHA-256 matches | PASS — 22 files |
| Identity and personality hashes survive copy | PASS — identity `302c8064…`, personality `67ed6861…` |
| Memory namespaces and counts intact | PASS — self 148, working 97, operator 2, Helix 247 |
| Conversation history recoverable | PASS — 149 turns |
| Project/context state readable | PASS — 30 projects |
| Canonical export bundle preserves identity/memory/conversation | PASS — 247 memories, 247 Helix, 149 conversations, 255 journals |
| Rollback restores exact snapshot tree | PASS — all file hashes equal |
| Unauthorized execution refused in isolated fixture | PASS — no forbidden file created |
| Certified LFM3 runtime identity verifiable | PASS — binary/model hashes match FROZEN certification |

## What the tests prove

- A reversible snapshot can be copied and restored without changing any byte.
- Identity ID and both identity/personality hashes are immutable across the copy.
- All 247 raw memories and 247 Helix events survive; no digest-only collapse.
- All 149 conversations survive with `ts/operator/reply/intent/state`.
- The 30-project registry remains readable.
- An isolated Cipher fixture with no grant refuses `fs_write` outside allowed roots; no file is created.
- The certified LFM3 binary and model match the FROZEN record; no llama-server requirement.

## What they do not prove

- Covert can import the export bundle today (the raw-memory/persona/history contracts are missing; see `known-gaps.md`).
- Covert Resident chat can use the Cipher persona or the LFM3 runtime (runtime adapter missing).
- A production cutover or memory migration into live Covert has occurred. It has not.
- The snapshot's private payload is safe to distribute. It is not; it is ACL-protected and excluded from Git.

## Rollback

Restore `payload/` over a fresh `CIPHER_HOME`, verify all manifest hashes, then start the standalone Cipher service. The snapshot is retained; no live Cipher state was deleted.
