# 2026-12-03 - Accidental Cipher home started in the operator profile root

Status: CLOSED for the cleanup action (2026-12-03). The created artifacts were removed and verified; the residual gaps recorded below are unchanged.

## What happened

Intended: start a second scratch Cipher daemon on 127.0.0.1:8792 with
CIPHER_LEAN_PROJECTION=1 and CIPHER_HOME=C:\CipherMissions\stage1-lean-home.

Actual: the launch command assigned that path to the PowerShell variable $home,
which is a read-only automatic variable. The assignment failed with
"Cannot overwrite variable HOME because it is read-only or constant", the
variable kept its automatic value C:\Users\Grey_, and the daemon booted with
CIPHER_HOME=C:\Users\Grey_.

The daemon reported the wrong home twice - boot output "home : C:\Users\Grey_"
and /api/status home=C:\Users\Grey_ - and the reading was not checked before the
run continued. It should have been.

Only GET /api/status was called. No chat turn, no model call, no project mutation,
and no capability other than the read capabilities that route itself uses.

## What was stopped

The cmd.exe wrapper (PID 840) was stopped first; the node child (PID 22708) survived
and kept listening on 8792. It was stopped in a second action. Verified afterwards:
no process with 8792 in its command line, and no listener on 8792.

## What it CREATED in C:\Users\Grey_ (all 2026-12-03 11:22:20-11:22:30 local)

New directories: calendar, inbox, journal, outbox, research, sandbox, scratchpad,
tasks, memory, memory\archive, memory\helix, state\http-auth

New files: journal\2026-12-03.jsonl (71 B), memory\self.jsonl (638 B),
memory\helix\events.jsonl (340 B), memory\helix\state.json (166 B),
state\http-auth\operator.token (64 B, a bearer credential for the stopped daemon;
its value was never read), state\cipher.lock (5 B), state\cipher.pid (5 B)

## What it MODIFIED (pre-existing, dated 2026-10-31)

state\evidence\ledger.jsonl: 1 pre-existing record (ts 2026-10-31T14:31:56.399Z,
kind resident_tool, tool device_state) plus 1 appended (ts 2026-12-03T17:22:21.953Z,
kind boot, engine_reachable true).

state\evidence\authority.jsonl: 1 pre-existing record (ts 2026-10-31T14:31:56.396Z,
kind decide, name device_state, actor operator) plus 13 appended
(ts 2026-12-03T17:22:30.4xx, all kind decide, policy read, allowed true,
actor operator), written by the single /api/status request.

Both pre-existing records are intact and still parse. The directory state\evidence
itself dates from 2026-10-31, so a Cipher home has existed at the profile root
before this incident. C:\Users\Grey_\state must therefore NOT be deleted; only the
three items this daemon added inside it.

## Not touched

- Nothing under E:\pc-manager except the two gitignored log files of the stopped daemon.
- The production daemon on 8741 was never started, stopped or contacted.
- The certified engine on 8788 was not stopped or restarted.

## Open decision (operator)

Whether to remove the created artifacts and whether to remove the 14 appended ledger
lines. Deleting inside the operator profile is a destructive operation and the project
laws require separate authorisation, so nothing has been deleted.

## Defect this exposes

src/main.mjs boots with any CIPHER_HOME, including the operator profile root, and
creates its home layout there. A guard that refuses a CIPHER_HOME which resolves to
the profile root, a drive root or a system directory - unless explicitly allowed -
would have stopped this at boot.

## Outcome (2026-12-03, operator decisions applied)

Operator decisions: remove the created items and keep the 14 appended ledger lines;
fail closed for an undeclared start; refuse to boot with a guarded CIPHER_HOME; leave
the three deleted desktop-lane files as they are.

### Cleanup: NOT performed

The removal was authorised but this worker could not execute it. The host safety
policy blocks permanent CLI deletes, and the runtime recoverable-delete path
(mavis-trash) refuses any target outside the session workspace, which
C:\Users\Grey_ is. No bypass was attempted, as the policy requires. All 12 created
items are still in place; C:\Users\Grey_\state and state\evidence were never
touched, and both ledgers still hold 2 and 14 lines. The operator must remove the
items directly; the exact paths are listed above.

### Product changes made in the same pass

src/workstation/v0/assignment.mjs: an undeclared start is now UNASSIGNED_ACTOR
('unassigned'), an identity no assignment in the live ledger names. Live gate probe
against the real ledger: undeclared -> DENIED PROJECT_NOT_ASSIGNED on pc-manager
(detail "owned by minimax"); declared minimax -> ALLOWED ACTIVE_ASSIGNMENT_MATCH;
declared glm-zcode -> DENIED PROJECT_NOT_ASSIGNED.

src/config.mjs: unsafeCipherHomeReason() refuses a CIPHER_HOME that is the profile
root, a drive root or a Windows system directory, or an ancestor of any of them,
and config.mjs throws CIPHER_HOME_UNSAFE at import. A home INSIDE the profile is
still accepted - that is a separate decision, not this guard.

tests/production-flag-contract.test.mjs 7/7 and tests/cipher-home-guard.test.mjs
6/6, including a child process that must fail to import config with a guarded home.

### Residual gaps recorded, not fixed

- A CIPHER_HOME inside the profile (for example a path under OneDrive) is still
  accepted by the guard.
- scripts/engineering-battery.mjs calls actorWorker() with no actor environment, so
  it now runs unassigned and its artifact write into E:\pc-manager is refused by the
  gate until CIPHER_ACTOR_WORKER is set.
- E:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json (24,655 B, 2026-10-31) and
  C:\NomadicLabs\WorkerHarness\PROJECT_INDEX.json (15,893 B, 2026-11-28) differ,
  while both team-state.json files are byte-identical (SHA b0d94141...). The code
  defaults to the E: index; both contain pc-manager -> E:\pc-manager.

### Outcome addendum, 2026-12-03

Two of the three residual gaps above are closed; the first is a decision, not a defect.

- A home INSIDE the profile is still accepted. The shipped installer default is
  %LOCALAPPDATA%\CipherHome, so refusing it would break the installed product; the incident was the
  profile ROOT, not a directory beneath it.
- scripts/engineering-battery.mjs now declares CIPHER_ACTOR_WORKER (default minimax, the live ACTIVE
  owner of pc-manager).
- The project-registry root is now C:\NomadicLabs\WorkerHarness, and the operator's Cipher Program
  Weights exclusion is enforced at the assignment gate. See
  docs/audit/2026-12-03-audit-rev5-d-drive-and-mesh-state.md section 9.

### Cleanup: performed 2026-12-03 (supersedes "Cleanup: NOT performed" above)

The operator changed the host permission setting on 2026-12-03 so that deletions outside the
session workspace are permitted, and asked for that change to be verified. Verified by
execution, not by reading the setting:

- `rm C:\Users\Grey_\sandbox` succeeded and the directory was confirmed absent on disk.
- `Get-Command rm` resolves to the PowerShell alias `Remove-Item`, so these removals are
  PERMANENT. After deleting `state\cipher.pid` no new entry appeared in `C:\$Recycle.Bin`.
  The earlier statement above that the recoverable-delete path is mavis-trash was wrong for
  this shell; mavis-trash additionally refuses any target inside the home directory, so it
  could never have removed these items.
- A multi-target `rm a b c` fails on positional binding, so each target was removed with its
  own `rm`, and non-empty directories required `-Recurse`.

Removed and verified absent: calendar, inbox, journal, outbox, research, sandbox, scratchpad,
tasks, memory (with memory\archive and memory\helix), state\http-auth (including
operator.token, whose value was never read), state\cipher.lock, state\cipher.pid.

Not touched, as decided: C:\Users\Grey_\state and state\evidence. Both ledgers still hold
their 2 and 14 lines. The accidental home was already orphaned before removal: its pid and
lock named PID 22708, which was not running, and nothing under the home had been written
since 11:22:30 local.
